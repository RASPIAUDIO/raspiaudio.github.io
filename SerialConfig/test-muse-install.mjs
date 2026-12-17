// Run with Node 22+ from any directory. No serial port or network required.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { install } from "./muse-install.mjs";

const data = 0x310000, size = 0xe0000, app = 0x400000;
const stable = new URL("../MuseRadio/RadioStable/", import.meta.url);
const old = readFileSync(new URL(readdirSync(stable).find(f => f.endsWith("-full.bin")), stable));
const part = name => readFileSync(new URL("./firmware/s3/" + name + ".bin", import.meta.url));
const originalFetch = globalThis.fetch;
globalThis.fetch = async url => new Response(readFileSync(url));
test.after(() => globalThis.fetch = originalFetch);

class Radio {
  flash = Buffer.alloc(8 << 20, 255);
  chip = {CHIP_NAME:"ESP32-S3"};
  IS_STUB = true;
  writes = [];
  erased = 0;
  detectFlashSize() { return "8MB"; }
  flashMd5sum(start, length) {
    return createHash("md5").update(this.flash.subarray(start, start+length)).digest("hex");
  }
  eraseFlash() { this.erased++; this.flash.fill(255); }
  writeFlash({fileArray, eraseAll, reportProgress}) {
    assert.equal(eraseAll, false);
    for (const {address,data} of fileArray) {
      this.writes.push(address);
      this.flash.set(data, address);
      reportProgress(0, data.length, data.length);
    }
  }
  run(erase=false, edition) { return install(this, erase, () => {}, edition); }
}

for (const edition of ["beta19", "r35"]) {
const firmware = part(edition === "beta19" ? "squeezelite-beta19" : "firmware");
for (const layout of ["Radio Stable", "r35", "r35 with only second superblock"]) {
  test(edition + " preserve custom presets and NVS on " + layout, async () => {
    const r = new Radio();
    old.copy(r.flash);
    if (layout !== "Radio Stable") part("partitions").copy(r.flash,0x8000);
    if (layout.includes("second")) r.flash.fill(0xff, data, data+4096);
    r.flash.write("custom station", data+0xc0000);
    r.flash.write("NVS marker", 0x9000);
    const before = Buffer.from(r.flash);
    assert.match(await r.run(false, edition), edition === "beta19" ? /Radio Squeezelite Edition verified/ : /r35 verified/);
    assert.equal(r.erased,0);
    assert.deepEqual(r.writes,[app,0,0xe000,0x8000]);
    assert.ok(before.subarray(data,data+size).equals(r.flash.subarray(data,data+size)));
    assert.ok(before.subarray(0x9000,0xe000).equals(r.flash.subarray(0x9000,0xe000)));
    assert.ok(firmware.equals(r.flash.subarray(app,app+firmware.length)));
  });
}

for (const layout of ["blank", "empty filesystem", "explicit reset"]) {
  test(edition + " install defaults on " + layout, async () => {
    const r = new Radio();
    if(layout==="empty filesystem") part("partitions").copy(r.flash,0x8000);
    if(layout==="explicit reset") r.flash.fill(23);
    await r.run(layout==="explicit reset", edition);
    assert.ok(firmware.equals(r.flash.subarray(app,app+firmware.length)));
    assert.equal(r.erased,layout==="explicit reset" ? 1 : 0);
    assert.ok(part("littlefs-r35").equals(r.flash.subarray(data,data+size)));
    assert.equal(r.flash[0x9000],255);
    assert.equal(r.flash.at(-1),255);
  });
}

for (const issue of ["unknown table","damaged data","false blank","wrong chip","small flash","missing stub","read error","bad download"]) {
  test(edition + " stop before writing on " + issue, async () => {
    const r = new Radio();
    old.copy(r.flash);
    if (issue==="unknown table") r.flash[0x8000]=0;
    if (issue==="damaged data") r.flash.fill(0,data,data+8192);
    if (issue==="false blank") r.flash.fill(255,0,0x310000+8192);
    if (issue==="wrong chip") r.chip.CHIP_NAME="ESP32-S31";
    if (issue==="small flash") r.detectFlashSize=()=>"4MB";
    if (issue==="missing stub") r.IS_STUB=false;
    if (issue==="read error") r.flashMd5sum=()=>{throw Error("Read timeout");};
    const restore=globalThis.fetch;
    if (issue==="bad download") globalThis.fetch=async()=>new Response("bad file");
    try {
      await assert.rejects(r.run(["wrong chip","small flash","missing stub","bad download"].includes(issue), edition));
      assert.equal(r.erased,0);
      assert.deepEqual(r.writes,[]);
    } finally { globalThis.fetch=restore; }
  });
}
test(edition + " stop before changing the boot partition if application readback fails", async()=>{
  const r=new Radio();
  r.writeFlash = function(opts) { Radio.prototype.writeFlash.call(this,opts); this.flash[app]^=1; };
  await assert.rejects(r.run(false, edition),/Verification failed/);
  assert.deepEqual(r.writes,[app]);
});
}
test("reject an unknown release before erasing or writing", async () => {
  const r = new Radio();
  await assert.rejects(r.run(true, "unknown"), /Unknown Muse Radio/);
  assert.equal(r.erased, 0);
  assert.deepEqual(r.writes, []);
});
