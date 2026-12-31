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
      // A stub write erases all touched 4 KiB sectors, including the last partial one.
      this.flash.fill(0xff,address,address+Math.ceil(data.length/4096)*4096);
      this.flash.set(data, address);
      reportProgress(0, data.length, data.length);
    }
  }
  run(erase=false, edition) { return install(this, erase, () => {}, edition); }
}

for (const edition of ["beta22", "r35"]) {
const firmware = part(edition === "beta22" ? "squeezelite-beta22" : "firmware");
for (const layout of ["Radio Stable", "r35", "r35 with only second superblock"]) {
  test(edition + " preserve custom presets and NVS on " + layout, async () => {
    const r = new Radio();
    old.copy(r.flash);
    if (layout !== "Radio Stable") part("partitions").copy(r.flash,0x8000);
    if (layout.includes("second")) r.flash.fill(0xff, data, data+4096);
    r.flash.write("custom station", data+0xc0000);
    r.flash.write("NVS marker", 0x9000);
    const before = Buffer.from(r.flash);
    assert.match(await r.run(false, edition), edition === "beta22" ? /Muse Radio unified firmware verified/ : /r35 verified/);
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

const bFS = 0x210000, bApp = 0x300000;
function previous(layout) {
  const r = new Radio();
  old.copy(r.flash);
  if (layout !== "stable") {
    part("bootloader").copy(r.flash);
    part("partitions").copy(r.flash,0x8000);
    part(layout === "r35" ? "firmware" : "squeezelite-beta22").copy(r.flash,app);
  }
  r.flash.write("station list",data+0xc0000);
  r.flash.write("private NVS",0x9000);
  r.readFlash = (start,len) => {
    assert.equal(start,data);
    assert.equal(len,size);
    return Buffer.from(r.flash.subarray(start,start+len));
  };
  return r;
}
function verifyB(r) {
  for (const [pos,file] of [[0,"bootloader"],[0x8000,"partitions-b"],[0xe000,"boot_app0"],
    [0x10000,"rescue-b66"],[bApp,"squeezelite-b66"]]) {
    const expected = part(file);
    assert.ok(expected.equals(r.flash.subarray(pos,pos+expected.length)),file);
  }
}
test("B66 Recovery pins the exact player offered over USB", () => {
  const player = part("squeezelite-b66");
  assert.ok(player.includes("2.0-squeezelite-b66\0"));
  assert.ok(player.length <= 0x500000);
  const digest = createHash("sha256").update(player).digest();
  assert.ok(part("rescue-b66").includes(digest));
});
for (const layout of ["stable","r35","beta22"]) {
  test("B66 migrates " + layout + " and preserves NVS and LittleFS on reinstall",async()=>{
    const r=previous(layout);
    const before=Buffer.from(r.flash);
    await r.run(false,"b66");
    assert.deepEqual(r.writes,[0x10000,bFS,...(layout==="stable"?[0]:[]),0xe000,0x8000,bApp,0xe000]);
    verifyB(r);
    r.readFlash=()=>assert.fail("no migration on B");
    r.writes=[];
    await r.run(false,"b66");
    assert.deepEqual(r.writes,[0x10000,0xe000,bApp,0xe000]);
    verifyB(r);
    assert.ok(r.flash.subarray(bFS,bFS+size).equals(before.subarray(data,data+size)));
    assert.ok(r.flash.subarray(0x9000,0xe000).equals(before.subarray(0x9000,0xe000)));
    assert.equal(r.erased,0);
    for(const legacy of ["r35","beta22"])
      await assert.rejects(r.run(false,legacy),/Recovery B/);
  });
}
test("B66 blank and explicit erase install defaults",async()=>{
  for (const erase of [false,true]) {
    const r=erase?previous("stable"):new Radio();
    await r.run(erase,"b66");
    verifyB(r);
    assert.equal(r.erased,Number(erase));
    assert.ok(part("littlefs-r35").equals(r.flash.subarray(bFS,bFS+size)));
    assert.equal(r.flash[0x9000],255);
  }
});
test("B66 stops on damaged copy while original presets remain intact",async()=>{
  const r=previous("r35"), original=Buffer.from(r.flash.subarray(data,data+size));
  const read=r.readFlash;
  r.readFlash=(...args)=>{const copy=read(...args);copy[120]^=1;return copy;};
  await assert.rejects(r.run(false,"b66"),/Verification failed/);
  assert.deepEqual(r.writes,[0x10000,bFS]);
  assert.ok(original.equals(r.flash.subarray(data,data+size)));
});
test("B66 after interrupted player write leaves Recovery selected and can retry",async()=>{
  const r=previous("beta22");
  r.writeFlash=function(options){
    Radio.prototype.writeFlash.call(this,options);
    if (options.fileArray[0].address===bApp) this.flash[bApp]^=1;
  };
  await assert.rejects(r.run(false,"b66"),/Verification failed/);
  assert.ok(r.flash.subarray(0xe000,0x10000).every(b=>b===255));
  delete r.writeFlash;
  await r.run(false,"b66");
  verifyB(r);
  assert.equal(r.flash.toString("utf8",bFS+0xc0000,bFS+0xc0000+12),"station list");
});
test("B66 rejects bad recovery download before erase, short reads and unknown storage",async()=>{
  const r=previous("stable"), saved=globalThis.fetch;
  try {
    globalThis.fetch=url=>url.pathname.endsWith("rescue-b66.bin")?new Response("bad"):saved(url);
    await assert.rejects(r.run(true,"b66"),/verification failed/);
  } finally {globalThis.fetch=saved;}
  r.readFlash=()=>new Uint8Array(8);
  await assert.rejects(r.run(false,"b66"),/Incomplete/);
  r.flash[0x8001]^=1;
  await assert.rejects(r.run(false,"b66"),/Unrecognized/);
  assert.equal(r.erased,0);
  assert.deepEqual(r.writes,[]);
});

test("B66 accepts the LittleFS 2.0 header and checks the actual block count",async()=>{
  for (const blocks of [224,225]) {
    const r=previous("r35");
    for (const offset of [data,data+4096]) {
      r.flash.writeUInt32LE(0x20000,offset+20);
      r.flash.writeUInt32LE(blocks,offset+28);
    }
    if (blocks===224) {
      await r.run(false,"b66");
      verifyB(r);
      assert.equal(r.flash.readUInt32LE(bFS+20),0x20000);
    } else {
      await assert.rejects(r.run(false,"b66"),/unrecognized data/);
      assert.equal(r.writes.length,0);
    }
  }
});

for (const from of ["b34", "b35", "b36", "b36-usb2", "b37", "b38", "b39", "b40", "b41", "b42", "b43", "b44", "b45", "b47", "b48", "b49", "b50", "b51", "b52", "b53", "b54", "b55", "b56", "b57", "b58", "b59", "b60", "b62", "b63", "b64", "b65"]) test(from + " to B66 preserves both settings stores and verifies Recovery",async()=>{
  const r=previous("r35");
  await r.run(false,"b66");
  part("rescue-"+from).copy(r.flash,0x10000);
  part("squeezelite-"+from).copy(r.flash,bApp);
  const old=Buffer.from(r.flash);
  r.writes=[];
  r.readFlash=()=>assert.fail("no migration on B");
  await r.run(false,"b66");
  verifyB(r);
  assert.deepEqual(r.writes,[0x10000,0xe000,bApp,0xe000]);
  for (const [offset,len] of [[0x9000,0x5000],[bFS,size]])
    assert.ok(old.subarray(offset,offset+len).equals(r.flash.subarray(offset,offset+len)));
  assert.equal(r.erased,0);
});
