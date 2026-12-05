(() => {
  const pending = new Map();
  let next = 0;
  const origin = "http://radio.invalid";
  const {path:mountedPath, channel} = window.serialSettingsContext;

  // The S31 settings page uses a cookie to remember the NVS panel visibility.
  const cookies = new Map();
  Object.defineProperty(document, "cookie", {
    get: () => [...cookies.values()].join("; "),
    set(value) {
      const field = String(value).split(";", 1)[0];
      const name = field.split("=", 1)[0].trim();
      if (name) cookies.set(name, field);
    },
  });

  function notify(message) { parent.postMessage({...message, channel}, "*"); }

  function local(url) {
    const target = new URL(url, origin + mountedPath);
    if (target.origin !== origin || !target.pathname.startsWith("/")) throw new Error("This page is available through the device's network interface.");
    target.searchParams.delete("_");
    return target.pathname + target.search;
  }

  window.addEventListener("message", event => {
    if (event.source !== parent || event.data?.type !== "serial-settings-response" || event.data.channel !== channel) return;
    const task = pending.get(event.data.id);
    if (!task) return;
    pending.delete(event.data.id);
    if (event.data.error) task.reject(new Error(event.data.error));
    else task.resolve(event.data.value);
  });

  function request(method, url, body, contentType) {
    const path = local(url);
    const id = ++next;
    return new Promise((resolve, reject) => {
      pending.set(id, {resolve, reject});
      notify({type:"serial-settings-request", id, path, method, body: body == null ? "" : String(body), contentType});
    });
  }

  window.fetch = async (input, options = {}) => {
    if (options.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const bodyType = options.body instanceof URLSearchParams ? "application/x-www-form-urlencoded" : "application/json";
    const {status, contentType, body} = await request(options.method || "GET", typeof input === "string" ? input : input.url,
      options.body, new Headers(options.headers).get("content-type") || bodyType);
    return new Response([204,205,304].includes(status) ? null : body, {status, headers: {"content-type":contentType}});
  };

  class SerialXHR extends EventTarget {
    readyState = 0;
    status = 0;
    statusText = "";
    responseText = "";
    response = "";
    responseType = "";
    withCredentials = false;
    requestHeaders = new Headers();
    responseHeaders = new Headers();
    upload = new EventTarget();

    open(method, url, async = true) {
      if (!async) throw new Error("Synchronous requests are unavailable over serial");
      this.method = method;
      this.url = url;
      this.readyState = 1;
      this.emit("readystatechange");
    }
    setRequestHeader(name, value) { this.requestHeaders.set(name, value); }
    getResponseHeader(name) { return this.responseHeaders.get(name); }
    getAllResponseHeaders() { return Array.from(this.responseHeaders, ([k,v]) => `${k}: ${v}\r\n`).join(""); }
    overrideMimeType() {}
    emit(type) {
      const event = new Event(type);
      this.dispatchEvent(event);
      this[`on${type}`]?.(event);
    }
    complete(type) {
      this.readyState = 4;
      this.emit("readystatechange");
      this.emit(type);
      this.emit("loadend");
    }
    async send(body) {
      try {
        const reply = await request(this.method, this.url, body, this.requestHeaders.get("content-type") || "application/json");
        if (this.aborted) return;
        this.status = reply.status;
        this.statusText = reply.status >= 200 && reply.status < 300 ? "OK" : "Request failed";
        this.responseHeaders.set("content-type", reply.contentType);
        this.responseText = reply.body;
        if (this.responseType === "json") {
          try { this.response = JSON.parse(reply.body); } catch { this.response = null; }
        } else this.response = reply.body;
        this.complete("load");
      } catch {
        if (!this.aborted) this.complete("error");
      }
    }
    abort() { this.aborted = true; this.complete("abort"); }
  }
  window.XMLHttpRequest = SerialXHR;

  document.addEventListener("click", event => {
    if (event.defaultPrevented) return;
    const link = event.target.closest("a[href]");
    const href = link?.getAttribute("href");
    if (!href || !href.startsWith("/") || href.startsWith("//")) return;
    event.preventDefault();
    notify({type:"serial-settings-page", path:local(href === "/" && mountedPath.startsWith("/setup") ? "/setup" : href)});
  });

  document.addEventListener("submit", async event => {
    if (event.defaultPrevented) return;
    const form = event.target;
    const path = form.getAttribute("action");
    if (!path) return;
    event.preventDefault();
    const post = (form.method || "GET").toUpperCase() === "POST";
    const fields = new URLSearchParams(new FormData(form, event.submitter || undefined));
    if (!post) {
      notify({type:"serial-settings-page", path:local(`${path}?${fields}`)});
      return;
    }
    try {
      const reply = await request("POST", path, fields, "application/x-www-form-urlencoded");
      if (reply.contentType.includes("text/html")) {
        notify({type:"serial-settings-form-response", value:reply, path:mountedPath});
      }
    } catch (error) {
      notify({type:"serial-settings-error", error:error.message});
    }
  });
})();
