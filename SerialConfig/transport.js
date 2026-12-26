const encoder = new TextEncoder();
const decoder = new TextDecoder();
const marker = encoder.encode("IMPROV");
export const methods = ["GET", "POST", "DELETE"];

export function frame(op, id, data = new Uint8Array()) {
  if (data.length > 250) throw new RangeError("Serial fragment too large");
  const bytes = new Uint8Array(data.length + 16);
  bytes.set(marker, 1);
  bytes.set([1, 3, data.length + 5, 0x80, data.length + 3, op.charCodeAt(0), id & 255, id >> 8], 7);
  bytes.set(data, 15);
  // The leading newline separates frames from a console prompt.
  bytes[0] = 10;
  bytes[bytes.length - 1] = bytes.subarray(1, -1).reduce((a, b) => a + b, 0) & 255;
  return bytes;
}

function combine(pieces) {
  const bytes = new Uint8Array(pieces.reduce((n, piece) => n + piece.length, 0));
  let offset = 0;
  for (const piece of pieces) {
    bytes.set(piece, offset);
    offset += piece.length;
  }
  return bytes;
}

export class Frames {
  bytes = new Uint8Array();

  feed(data, receive) {
    this.bytes = combine([this.bytes, data]);
    while (this.bytes.length >= marker.length) {
      const start = this.bytes.findIndex((byte, position) => byte === marker[0] &&
        marker.every((part, i) => part === this.bytes[position + i]));
      if (start < 0) {
        this.bytes = this.bytes.slice(-5);
        return;
      }
      if (start) this.bytes = this.bytes.subarray(start);
      if (this.bytes.length < 9) return;
      if (this.bytes[6] !== 1 || this.bytes[7] !== 0x84 || this.bytes[8] < 3) {
        this.bytes = this.bytes.subarray(1);
        continue;
      }
      const end = 10 + this.bytes[8];
      if (this.bytes.length < end) return;
      const sum = this.bytes.subarray(0, end - 1).reduce((a, b) => a + b, 0) & 255;
      if (sum === this.bytes[end - 1]) {
        receive(this.bytes[9] | this.bytes[10] << 8, this.bytes[11], this.bytes.slice(12, end - 1));
        this.bytes = this.bytes.subarray(end);
      } else {
        this.bytes = this.bytes.subarray(1);
      }
    }
  }
}

function findBytes(data, pattern, from = 0) {
  for (let i = from; i <= data.length - pattern.length; i++) {
    if (pattern.every((byte, j) => data[i + j] === byte)) return i;
  }
  return -1;
}

export async function decodeHttp(bytes) {
  const lineEnd = [13, 10];
  const split = findBytes(bytes, [13, 10, 13, 10]);
  if (split < 0 || split > 16384) throw new Error("Invalid response from the device settings server");
  const [first, ...lines] = decoder.decode(bytes.subarray(0, split)).split("\r\n");
  const status = Number(first.match(/^HTTP\/1\.[01] (\d{3})/)?.[1]);
  if (status < 200 || status > 599 || !status) throw new Error("Invalid HTTP status from the radio");
  const headers = {};
  for (const line of lines) {
    const colon = line.indexOf(":");
    if (colon > 0) headers[line.slice(0, colon).toLowerCase()] = line.slice(colon + 1).trim();
  }
  let body = bytes.subarray(split + 4);
  if (/chunked/i.test(headers["transfer-encoding"] || "")) {
    const chunks = [];
    let at = 0;
    while (true) {
      const eol = findBytes(body, lineEnd, at);
      const sizeText = eol >= 0 ? decoder.decode(body.subarray(at, eol)).split(";")[0] : "";
      if (!/^[\da-f]+$/i.test(sizeText)) throw new Error("Corrupt chunked response");
      const length = Number.parseInt(sizeText, 16);
      if (!length) break;
      at = eol + 2;
      if (at + length + 2 > body.length || body[at + length] !== 13 || body[at + length + 1] !== 10) {
        throw new Error("Incomplete settings response");
      }
      chunks.push(body.subarray(at, at + length));
      at += length + 2;
    }
    body = combine(chunks);
  } else if (headers["content-length"] && Number(headers["content-length"]) !== body.length) {
    throw new Error("Incomplete settings response");
  }
  if (headers["content-encoding"] === "gzip") {
    const decoded = new Blob([body]).stream().pipeThrough(new DecompressionStream("gzip"));
    body = new Uint8Array(await new Response(decoded).arrayBuffer());
  }
  return {status, contentType: headers["content-type"] || "text/plain", location: headers.location, body: decoder.decode(body)};
}

export class SerialSettings {
  current;
  sequence = 0;
  queue = Promise.resolve();

  async open(port, nativeUsb = true) {
    this.port = port;
    await port.open({baudRate: 115200, bufferSize: 16384});
    this.reader = port.readable.getReader();
    this.writer = port.writable.getWriter();
    this.reading = this.read();
    await port.setSignals({dataTerminalReady: nativeUsb, requestToSend: false});
  }

  async read() {
    const parser = new Frames();
    try {
      while (true) {
        const {done, value} = await this.reader.read();
        if (done) break;
        parser.feed(value, (id, kind, data) => {
          const current = this.current;
          if (current?.id !== id) return;
          if (kind === 1) {
            current.size += data.length;
            if (current.size > 768 * 1024) current.fail(new Error("Settings response too large"));
            else {
              current.parts.push(data);
              current.arm();
            }
          } else if (kind === 3) current.fail(new Error(decoder.decode(data)));
          else if (kind === current.expected) current.resolve(kind === 2 ? combine(current.parts) : data);
          else current.fail(new Error("Unexpected reply from the device"));
        });
      }
    } catch (error) {
      this.current?.fail(error);
    } finally {
      this.current?.fail(new Error("USB connection closed"));
      this.reader.releaseLock();
    }
  }

  async close() {
    const port = this.port;
    this.port = undefined;
    this.current?.fail(new Error("USB connection closed"));
    if (this.reader) {
      await this.reader.cancel().catch(() => {});
      await this.reading;
      this.reader = undefined;
    }
    if (this.writer) { this.writer.releaseLock(); this.writer = undefined; }
    if (port) await port.close().catch(() => {});
  }

  nextId() { return this.sequence = (this.sequence % 65535) + 1; }

  exchange(op, id, data, expected, timeout = 7000) {
    if (!this.writer || !this.port) return Promise.reject(new Error("Connect the radio over USB first"));
    return new Promise((resolve, reject) => {
      let timer;
      const finish = (value, failed) => {
        clearTimeout(timer);
        if (this.current !== request) return;
        this.current = undefined;
        if (failed) reject(value);
        else resolve(value);
      };
      const request = {id, expected, parts: [], size: 0,
        resolve: value => finish(value, false), fail: error => finish(error, true),
        arm: () => { clearTimeout(timer); timer = setTimeout(() => finish(new Error("The radio did not respond over USB"), true), timeout); }};
      this.current = request;
      request.arm();
      this.writer.write(frame(op, id, data)).catch(request.fail);
    });
  }

  async identify() {
    return decoder.decode(await this.exchange("I", this.nextId(), undefined, 4, 2250));
  }

  request(method, path, body = "", type = "application/json") {
    const job = this.queue.then(async () => {
      const verb = methods.indexOf(method);
      const route = encoder.encode(path);
      const payload = encoder.encode(body);
      if (verb < 0 || route.length > 160 || !path.startsWith("/") || payload.length > 10239) {
        throw new Error("Unsupported settings request");
      }
      const id = this.nextId();
      const start = new Uint8Array(4 + route.length);
      start.set([verb, type.startsWith("application/x-www-form-urlencoded") ? 1 : 0,
                 payload.length & 255, payload.length >> 8]);
      start.set(route, 4);
      await this.exchange("B", id, start, 0);
      for (let offset = 0; offset < payload.length; offset += 240) {
        await this.exchange("W", id, payload.subarray(offset, offset + 240), 0);
      }
      return decodeHttp(await this.exchange("R", id, undefined, 2));
    });
    this.queue = job.catch(() => {});
    return job;
  }
}
