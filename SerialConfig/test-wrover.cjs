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
  const status=window.deviceState={board:"mangacast-wrover",model:"MnCast",firmware:"2.0-squeezelite-b76-wrover",network:{canScan:true,connected:true,ip:"192.0.2.10"},led:10,bluetooth:{name:"MnCast-1234",state:"Pairing",automatic:true,connected:false,avrcp:false},optical:false,optical_active:false,audio:{source:"radio",volume:36,station:"FIP",preset:0,profile:0,stopped:false},presets:[{name:"FIP",url:"https://example.org/fip"}],lms:{enabled:true,connected:true},update:{state:"idle",version:76}};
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
      else if(route==='/config.json'&&new URLSearchParams(body).get('action')==='wifi-scan'){
         content='null';
      }
      else if(route==='/config.json'&&new URLSearchParams(body).get('action')==='wifi-results'){
         content='["Studio","Studio","Second"]';
      }
      else if(route==='/config.json'&&new URLSearchParams(body).get('action')==='bluetooth'){
         const command=new URLSearchParams(body).get('command');
         if(command==='auto-off')Object.assign(status.bluetooth,{automatic:false,state:'Off'});
         if(command==='auto-on')Object.assign(status.bluetooth,{automatic:true,state:'Pairing'});
         if(command==='pair')status.bluetooth.state='Pairing';
         if(command==='close')Object.assign(status.bluetooth,{state:'Off',connected:false,avrcp:false});
         (window.btActions??=[]).push(command);
         content='{"ok":true}';
      }
      else if(route==='/config.json'&&new URLSearchParams(body).has('led')){
         status.led=Number(new URLSearchParams(body).get('led'));content='{"ok":true}';
      }else throw Error(route);
      const response=enc.encode('HTTP/1.1 200 OK\r\nContent-Type: '+type+'\r\nContent-Length: '+enc.encode(content).length+'\r\n\r\n'+content);
      for(let i=0;i<response.length;i+=215)respond(1,response.slice(i,i+215));respond(2);
    }})};
  }}});
 },{html});
 await page.goto('http://localhost/SerialConfig/index.html?device=mangacast-wrover');
 const device=page.locator('#device');
 assert.equal(await device.inputValue(),'mangacast-wrover');
 assert(!await page.locator('#installer').isVisible());
 assert(!await page.locator('#museFlash').isVisible());
 assert(await page.locator('#mnFlash').isVisible());
 assert.match(await page.locator('#wroverHelp').innerText(),/4 MB or 8 MB/);
 assert.match(await page.locator('#mnFlash').innerText(),/Install MnCast B76/);
 const confirmation=page.waitForEvent('dialog');
 const clickInstall=page.click('#mnFlash');
 const dialog=await confirmation;
 assert.match(dialog.message(),/4 MB or 8 MB/);
 assert.match(dialog.message(),/Install B76/);
 await dialog.dismiss();
 await clickInstall;
 await page.getByText('Cancelled. Nothing written.').waitFor();
 assert(!await page.locator('#mnErase').isChecked());
 await page.check('#mnErase');
 await device.selectOption('mncast-s31');assert(await page.locator('#installer').isVisible());
 await device.selectOption('muse-s3');assert(await page.locator('#museFlash').isVisible());
 await device.selectOption('mangacast-wrover');assert(!await page.locator('#installer').isVisible());
 assert(!await page.locator('#mnErase').isChecked());
 await page.click('#connect');
 const panel=page.frameLocator('#panel');
 await panel.locator('#led').waitFor();
 await panel.locator('#nearby').selectOption('Studio',{timeout:5000});
 assert.equal(await panel.locator('#nearby option').count(),3);
 assert.equal(await panel.locator('#ssid').inputValue(),'Studio');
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
 await panel.getByText('Ready to pair').waitFor();
 assert(await panel.locator('#btAuto').isChecked());
 assert.equal(await panel.locator('#btName').innerText(),'MnCast-1234');
 if(process.env.PREVIEW) await panel.locator('#bt').screenshot({path:path.join(process.env.PREVIEW,'bluetooth.png')});
 await panel.locator('#btAuto').uncheck();
 await panel.getByText('Pair for 2 minutes').waitFor();
 await panel.locator('#btPair').click();
 await panel.locator('#btState').getByText('Pairing').waitFor();
 await panel.locator('#btClose').click();
 await panel.locator('#btPair').waitFor();
 await page.evaluate(()=>Object.assign(window.deviceState.bluetooth,{state:'Connected',connected:true,avrcp:true}));
 await panel.locator('#btState').getByText('Connected').waitFor();
 for(const action of ['prev','play','pause','next']){
   await panel.locator('[data-bt="'+action+'"]').click();
   await page.waitForFunction(a=>window.btActions.at(-1)===a,action);
 }
 await panel.locator('#btClose').click();
 await panel.locator('#btPair').waitFor();
 await panel.locator('#btAuto').check();
 await panel.getByText('Ready to pair').waitFor();
 assert.deepEqual(await page.evaluate(()=>window.btActions),['auto-off','pair','close','prev','play','pause','next','close','auto-on']);
 await page.click('#disconnect');
 await page.evaluate(()=>window.deviceState.board='muse-luxe');await page.click('#connect');
 await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('not a MnCast'));
 assert(!await page.locator('#settings').isVisible());
 console.log("PASS Chrome · WROVER profile, no cross-flash, DTR/RTS low, USB RPC, real device HTML, 0/100, B76 Wi-Fi discovery and Bluetooth controls, wrong board rejection");
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
