import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {parts,previous} from "./luxe-assets.mjs";
import {installLuxe} from "./luxe-install.mjs";

const md5 = bytes => createHash("md5").update(bytes).digest("hex");
let broken = false;
globalThis.fetch = async url => {
  assert(url.pathname.includes("/firmware/luxe/b67/"));
  const data = await readFile(url);
  if (broken && url.pathname.endsWith("/player.bin")) data[21]^=1;
  return new Response(data);
};
function device() {
  const flash = Buffer.alloc(8*1024*1024,0xff);
  const written=[];
  return {flash,written,IS_STUB:true,chip:{CHIP_NAME:"ESP32"},
    detectFlashSize:async()=>"8MB",
    flashMd5sum:async(offset,length)=>md5(flash.subarray(offset,offset+length)),
    writeFlash:async opts=>{
      assert(!opts.eraseAll);
      for (const {address,data} of opts.fileArray) {
        assert(address>=0x1000 && address+data.length<=0x400000);
        written.push(address);
        flash.set(data,address);
        opts.reportProgress(0,data.length,data.length);
      }
    }};
}
const run=(d,fresh=false)=>installLuxe(d,fresh,()=>{});
const d=device();
await assert.rejects(run(d),/Unrecognized/);
assert.deepEqual(d.written,[]);
broken=true;
await assert.rejects(run(d,true),/verification failed/);
assert.deepEqual(d.written,[]);
broken=false;
await run(d,true);
assert.equal(d.written.at(-1),0x8000);
assert.equal(await d.flashMd5sum(parts.player.address,parts.player.size),parts.player.md5);
assert.equal(await d.flashMd5sum(parts.selector.address,parts.selector.size),parts.selector.md5);
const b65=await readFile(new URL("./firmware/luxe/b65/player.bin",import.meta.url));
d.flash.set(b65,parts.player.address);
assert.notEqual(md5(b65),parts.player.md5);
d.flash.fill(0x5a,0x9000,0xd000);
const original=d.flash.subarray(0x9000,0xd000).slice().toString("hex");
d.written.length=0;
await assert.rejects(run(d,true),/Uncheck/);
await run(d);
assert.deepEqual(d.written,[0xc0000,0xd000]);
assert.equal(await d.flashMd5sum(parts.player.address,parts.player.size),parts.player.md5);
d.written.length=0;
const sum=d.flashMd5sum;
d.flashMd5sum=async(offset,length)=>offset===0x10000 && length===previous.size && !d.written.includes(offset)
  ?previous.md5:sum(offset,length);
await run(d);
assert.deepEqual(d.written,[0x10000,0xc0000,0xd000]);
assert.equal(d.flash.subarray(0x9000,0xd000).toString("hex"),original);
d.flashMd5sum=sum;
const small=device();
small.detectFlashSize=async()=>"4MB";
await run(small,true);
assert.deepEqual(small.written,[0x1000,0x9000,0x10000,0xc0000,0xd000,0x8000]);
small.written.length=0;
small.secureDownloadMode=true;
await assert.rejects(run(small),/Muse Luxe/);
small.secureDownloadMode=false;
small.detectFlashSize=async()=>"2MB";
await assert.rejects(run(small,true),/Muse Luxe/);
assert.deepEqual(small.written,[]);
const write=d.writeFlash;
d.writeFlash=async opts=>{await write(opts);d.flash[0x9000]=0;};
await assert.rejects(run(d),/Settings verification/);
d.writeFlash=async opts=>{await write(opts);d.flash[0xc0100]^=1;};
await assert.rejects(run(d),/Readback failed/);
d.writeFlash=write;
d.flash[0x10020]^=1;
d.written.length=0;
await assert.rejects(run(d),/unknown Recovery/);
await assert.rejects(run(d,true),/unknown Recovery/);
d.chip.CHIP_NAME="ESP32-S3";
await assert.rejects(run(d,true),/Muse Luxe/);
assert.deepEqual(d.written,[]);
console.log("PASS Luxe USB · fresh, repair, B64 upgrade, NVS retained, bad file, wrong Recovery and chip rejected");
