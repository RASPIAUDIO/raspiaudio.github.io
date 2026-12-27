// Run with Node, playwright-core and installed Chrome. Mock only the serial port.
const {chromium}=require("playwright-core"), fs=require("node:fs"), assert=require("node:assert/strict"),path=require('node:path');
const html=fs.readFileSync(process.argv[2],"utf8").split('R"HTML(')[1].split(')HTML"')[0];
async function run(){
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
 const page=await browser.newPage({viewport:{width:1140,height:process.env.PREVIEW?1600:890}});
 page.setDefaultTimeout(7500);
 page.on("pageerror",err=>console.error(err.message));
 await page.route("**/*",route=>{
   const u=new URL(route.request().url()), filename=path.basename(u.pathname)||'index.html';
   if(u.hostname==="localhost"&&['index.html','transport.js','configurator.js','frame-runtime.js','muse.css'].includes(filename))
     return route.fulfill({path:path.join(__dirname,filename)});
   return route.fulfill({body:'',contentType:'text/javascript'});
 });
 await page.addInitScript(({html})=>{
  const enc=new TextEncoder(), dec=new TextDecoder();
  const status=window.deviceState={board:"muse-luxe",model:"Muse Luxe",firmware:"2.0-squeezelite-b65-wrover",network:{connected:true,ip:"192.168.1.10"},led:10,audio:{source:"radio",volume:36,station:"FIP",preset:0,profile:0,stopped:false},presets:[{name:"FIP",url:"https://example.org/fip"}],lms:{enabled:true,connected:true},update:{state:"idle",version:65}};
  Object.defineProperty(navigator,'serial',{value:{addEventListener(){},requestPort:async()=>{
    let ctrl,route,body;
    return {open:async()=>{},close:async()=>{},setSignals:async signals=>window.signals=signals,
    readable:new ReadableStream({start(c){ctrl=c}}),writable:new WritableStream({write(bytes){
      const respond=(kind,data=new Uint8Array())=>{
        const msg=new Uint8Array(13+data.length);
        msg.set(enc.encode('IMPROV'));msg.set([1,0x84,3+data.length,bytes[13],bytes[14],kind],6);
        msg.set(data,12);msg[msg.length-1]=msg.reduce((a,b)=>a+b,0)&255;ctrl.enqueue(msg);
      };
      const op=String.fromCharCode(bytes[12]), data=bytes.slice(15,-1);
      if(op==='I')return respond(4,enc.encode('esp32-wrover'));
      if(op==='B'){route=dec.decode(data.slice(4));body='';return respond(0)}
      if(op==='W'){body+=dec.decode(data);return respond(0)}
      if(op!=='R')throw Error('bad RPC');
      let content,type="application/json";
      if(route==='/'){content=html;type='text/html'}
      else if(route==='/status.json')content=JSON.stringify(status);
      else if(route==='/config.json'&&new URLSearchParams(body).has('led')){
         status.led=Number(new URLSearchParams(body).get('led'));content='{"ok":true}';
      }else if(route==='/config.json' && new URLSearchParams(body).get('action')==='update-check'){
         status.update={state:'available', latest:67, version:65, bytes:3353440};
         content='{"ok":true}';
      }else if(route==='/config.json' && new URLSearchParams(body).get('action')==='update-install'){
         window.approved=new URLSearchParams(body).get('version');
         content='{"ok":true}';
      }else if(route==='/config.json' && new URLSearchParams(body).get('action')==='bluetooth'){
         const pair=new URLSearchParams(body).get('command')==='pair';
         status.bluetooth={state:pair?'Pairing':'Off',name:'Muse Luxe-1234',connected:false};
         content='{"ok":true}';
      }else throw Error(route);
      const response=enc.encode('HTTP/1.1 200 OK\r\nContent-Type: '+type+'\r\nContent-Length: '+enc.encode(content).length+'\r\n\r\n'+content);
      for(let i=0;i<response.length;i+=215)respond(1,response.slice(i,i+215));respond(2);
    }})};
  }}});
 },{html});
 await page.goto('http://localhost/SerialConfig/index.html?device=muse-luxe');
 if(process.env.PREVIEW){
   await page.locator('#luxeInstall summary').click();
   await page.locator('#luxeInstall').screenshot({path:path.join(process.env.PREVIEW,'luxe-installer.png')});
 }
 const device=page.locator('#device');
 assert.equal(await device.inputValue(),'muse-luxe');
 assert(!await page.locator('#installer').isVisible());
 assert(!await page.locator('#museFlash').isVisible());
 await device.selectOption('mncast-s31');assert(await page.locator('#installer').isVisible());
 await device.selectOption('muse-s3');assert(await page.locator('#museFlash').isVisible());
 await device.selectOption('muse-luxe');assert(!await page.locator('#installer').isVisible());
 await page.click('#connect');
 const panel=page.frameLocator('#panel');
 await panel.locator('#led').waitFor();
 assert.equal(await page.locator('#advancedWifi').getAttribute('href'),'http://192.168.1.10/');
 if(process.env.PREVIEW){
   await panel.locator('#light summary').click();
   await page.locator('#panel').evaluate(frame=>frame.style.setProperty("height","1280px","important"));
   await panel.locator('#current').screenshot({path:path.join(process.env.PREVIEW,'now-playing.png')});
 }
 assert.deepEqual(await page.evaluate(()=>window.signals),{dataTerminalReady:false,requestToSend:false});
 for(const [key,n] of [['Home',0],['End',100]]){
   await panel.locator('#led').press(key);
   await page.waitForFunction(n=>window.deviceState.led===n,n);
   await page.waitForTimeout(140);
   assert.equal(await panel.locator('#brightness').textContent(),n?'100%':'Off');
 }
 assert.equal(await panel.locator('#vol').textContent(),'36');
 assert(!await panel.locator('#output').isVisible());
 assert(await panel.locator('#pairing').isVisible());
 await panel.locator('#checkUpdate').click();
 await panel.locator('#reviewUpdate').click();
 assert.equal(await panel.locator('#installUpdate').textContent(),'Install B67');
 await panel.locator('#cancelUpdate').click();
 assert.equal(await page.evaluate(()=>window.approved),undefined);
 await panel.locator('#reviewUpdate').click();
 await panel.locator('#installUpdate').click();
 await page.waitForFunction(()=>window.approved==='67');
 assert(!await panel.locator('#bt').isVisible());
 await page.evaluate(()=>{window.deviceState.bluetooth={state:'Off',name:'',connected:false};window.deviceState.firmware='2.0-squeezelite-b67-wrover'});
 await panel.locator('#btPair').click();
 await panel.locator('#btState').getByText(/Muse Luxe-1234/).waitFor();
 if(process.env.PREVIEW)await panel.locator('#bt').screenshot({path:path.join(process.env.PREVIEW,'luxe-bluetooth.png')});
 await panel.locator('#btClose').click();
 await panel.locator('#btPair').waitFor();
 await page.click('#disconnect');
 await page.evaluate(()=>window.deviceState.board='mangacast-wrover');await page.click('#connect');
 await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('not a Muse Luxe'));
 assert(!await page.locator('#settings').isVisible());
 console.log("PASS Chrome · WROVER profile, no cross-flash, DTR/RTS low, USB RPC, B67 review/cancel/approve, real device HTML, 0/100, wrong board rejection");
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
