import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {install} from './mncast-install.mjs';
import {files, recoveries} from './mncast-files.mjs';

const read = f => readFileSync(new URL('./firmware/mncast-b76/'+f.name,import.meta.url));
const get = async url => new Response(readFileSync(url));
const digest = data => createHash("md5").update(data).digest("hex");
function board(mode, mb=4) {
  const b = Buffer.alloc(mb*1024*1024,255);
  if(mode==='legacy') b[0x1000]=0xe9;
  if(mode==='current'|| mode==='old') {
    for(const f of files) read(f).copy(b,f.address);
    b.fill(60,0x9000,0xd000);
    if(mode==='old') { b[0x10000]=0; b[0xc0000]=0; }
  }
  let prior = mode==='old';
  return {chip:{CHIP_NAME:'ESP32'},IS_STUB:true, detectFlashSize:async()=>mb+'MB', readReg:async()=>0,
    b, writes:[], async eraseFlash(){this.writes.push(-1);b.fill(255)},
    async flashMd5sum(a,n){
      if(prior && a===65536 && n===recoveries[1].size) return recoveries[1].md5;
      return digest(b.subarray(a,a+n));
    },
    async writeFlash({fileArray,eraseAll,reportProgress}){
      assert(!eraseAll);
      const [{data,address:a}]=fileArray;
      if(a===65536)prior=false;
      assert(a>=0xd000 || a+data.length<=0x9000);
      b.fill(255,a,a+4096*Math.ceil(data.length/4096));
      b.set(data,a); this.writes.push(a); reportProgress(0,data.length,data.length);
    }};
}
const run=(l,erase=false,download=get)=>install(l,erase,()=>{},download);
for (const mb of [4,8]) test(mb+" MB factory B76, empty NVS, correct flash offsets",async()=>{
  const l=board(undefined,mb);await run(l);
  assert.deepEqual(l.writes.sort((a,b)=>a-b),[4096,32768,53248,65536,786432]);
  assert(l.b.subarray(0x9000,0xd000).every(x=>x===255));
  assert.equal(l.b.readUInt32LE(0xd000),1);
});
test("8 MB upgrade preserves settings and the upper 4 MB", async()=>{
  const l=board('old',8);
  l.b.fill(0x5a,0x400000);
  assert.match(await run(l),/Saved settings verified/);
  assert.deepEqual(l.writes.sort((a,b)=>a-b),[65536,786432]);
  assert(l.b.subarray(0x9000,0xd000).every(x=>x===60));
  assert(l.b.subarray(0x400000).every(x=>x===0x5a));
});
test("8 MB legacy layout requires explicit erase and verifies both halves", async()=>{
  const l=board('legacy',8);
  l.b[0x7fffff]=0;
  await assert.rejects(run(l),/Unknown layout/);
  assert.deepEqual(l.writes,[]);
  await run(l,true);
  assert.equal(l.writes[0],-1);
  assert.equal(l.b[0x7fffff],255);
  const partial=board('legacy',8);
  partial.eraseFlash=async()=>{partial.b.fill(255);partial.b[0x400000]=0};
  await assert.rejects(run(partial,true),/Erase verification failed/);
  assert.deepEqual(partial.writes,[]);
});
test("unsupported and unknown capacities stop before any erase or write",async()=>{
  for (const size of ['2MB','16MB',undefined,null,'8Mb']) {
    const l=board();
    l.detectFlashSize=async()=>size;
    await assert.rejects(run(l,true),/4 MB or 8 MB/);
    assert.deepEqual(l.writes,[]);
  }
});
test("recognized private Recovery upgrade preserves all settings", async()=>{
  const l=board("old");await run(l);assert.deepEqual(l.writes.sort((a,b)=>a-b),[65536,786432]);
  assert(l.b.subarray(0x9000,0xd000).every(x=>x===60));
});
for (const previous of ["b67","b68","b69","b70","b72","b73","b74","b75"]) test(`Upgrade from ${previous} to B76 writes only the player and preserves the entire settings partition`, async()=>{
  const l = board();
  for (const f of files) {
    readFileSync(new URL(`./firmware/mncast-${previous}/${f.name}`,import.meta.url)).copy(l.b,f.address);
  }
  l.b.fill(60,0x9000,0xd000);
  const prefix = Buffer.from(l.b.subarray(0,0xc0000));
  await run(l);
  assert.deepEqual(l.writes,[0xc0000]);
  assert.deepEqual(l.b.subarray(0,0xc0000),prefix);
  const player=files.find(f=>f.address===0xc0000);
  assert.deepEqual(l.b.subarray(player.address,player.address+player.size),read(player));
});
test("8 MB B75 to B76 keeps the entire settings area and the upper 4 MB", async()=>{
  const l=board(undefined,8);
  for (const f of files) {
    readFileSync(new URL(`./firmware/mncast-b75/${f.name}`,import.meta.url)).copy(l.b,f.address);
  }
  l.b.fill(0x33,0x9000,0xd000);
  l.b.fill(0x5a,0x400000);
  const original=Buffer.from(l.b.subarray(0,0xc0000));
  assert.match(await run(l),/B76 verified\. Saved settings verified/);
  assert.deepEqual(l.writes,[0xc0000]);
  assert.deepEqual(l.b.subarray(0,0xc0000),original);
  assert(l.b.subarray(0x400000).every(x=>x===0x5a));
});
test("same public firmware, no redundant writes",async()=>{
  const l=board("current");await run(l);assert.deepEqual(l.writes,[]);
});
test("legacy layout requires explicit erase",async()=>{
  const l=board("legacy");await assert.rejects(run(l),/Unknown layout/);
  assert.deepEqual(l.writes,[]);await run(l,true);assert.equal(l.writes[0],-1);
});
test("reject other models, protected chips and corrupt downloads before erase",async()=>{
  for(const patch of [{chip:{CHIP_NAME:'ESP32-S3'}},{secureDownloadMode:true},{readReg:async()=>0x10},{readReg:async()=>0x100000},{IS_STUB:false}]){
    const l=Object.assign(board(),patch);await assert.rejects(run(l,true));assert.deepEqual(l.writes,[]);
  }
  const l=board('current');l.b[65536]=0;await assert.rejects(run(l,true),/Unrecognized Recovery/);assert.deepEqual(l.writes,[]);
  const m=board('legacy');await assert.rejects(run(m,true,async u=>u.pathname.endsWith('wrover.bin')?new Response('bad'):get(u)),/Invalid download/);
  assert.deepEqual(m.writes,[]);
});
test("check NVS independently after programming",async()=>{
  const l=board("old");const write=l.writeFlash.bind(l);
  l.writeFlash=async arg=>{await write(arg);l.b[0x9000]=0};
  await assert.rejects(run(l),/Settings verification failed/);
});
