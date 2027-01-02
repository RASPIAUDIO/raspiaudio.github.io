import {files, recoveries, blank} from './mncast-files.mjs?v=b76';

export async function checkProtection(loader) {
  if (loader.chip.CHIP_NAME !== "ESP32" || loader.secureDownloadMode)
    throw Error("Select the original MnCast ESP32-WROVER, not the S31 or S3.");
  const secure = await loader.readReg(0x3ff5a018);
  const crypt = await loader.readReg(0x3ff5a000);
  if (!Number.isInteger(secure) || !Number.isInteger(crypt) || secure & 0x30 || crypt & 0x07f00000)
    throw Error("Cannot confirm unprotected ESP32 flash. Nothing written.");
}

export async function install(loader, erase, report, get = fetch) {
  await checkProtection(loader);
  if (!loader.IS_STUB) throw Error("Could not start the USB flash loader. Nothing written.");
  const capacity = await loader.detectFlashSize();
  if (!["4MB", "8MB"].includes(capacity))
    throw Error("This build requires a MnCast ESP32-WROVER with 4 MB or 8 MB of flash. Nothing written.");
  // Both capacities use the same B76 layout in the lower 4 MB.
  const md5 = (address, size) => loader.flashMd5sum(address, size);
  const table = files.find(f => f.address === 0x8000);
  const known = await md5(table.address, table.size) === table.md5;
  let preserve = false;
  if (known) {
    for (const r of recoveries) {
      if (await md5(0x10000,r.size) === r.md5) { preserve = true; break; }
    }
    if (!preserve) throw Error("Unrecognized Recovery. Check the model before installing. Nothing written.");
  } else if (!erase && await md5(0,0x400000) !== blank) {
    throw Error("Unknown layout. Back up your settings first. Only for a first install on MnCast WROVER, select Erase all to start fresh.");
  }
  const settings = !erase && preserve ? await md5(0x9000,0x4000) : null;
  report("Downloading and verifying B76…",0);
  const parts = [];
  for (const part of files) {
    const response = await get(new URL("./firmware/mncast-b76/"+part.name, import.meta.url), {cache:'no-store'});
    if (!response.ok) throw Error("Download failed. Nothing written.");
    const data = new Uint8Array(await response.arrayBuffer());
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)), b => b.toString(16).padStart(2,'0')).join('');
    if (data.length !== part.size || digest !== part.sha256) throw Error("Invalid download. Nothing written.");
    if (erase || await md5(part.address,part.size) !== part.md5) parts.push({...part,data});
  }
  if (erase) {
    report("Erasing all settings and firmware…",0);
    await loader.eraseFlash();
    if (await md5(0,0x400000) !== blank ||
        (capacity === "8MB" && await md5(0x400000,0x400000) !== blank))
      throw Error("Erase verification failed.");
  }
  const total = parts.reduce((s,p)=>s+p.size,0);
  let done=0;
  for (const {address,data,name,size} of parts) {
    await loader.writeFlash({fileArray:[{address,data}],flashSize:"keep",flashMode:"keep",flashFreq:"keep",
      eraseAll:false,compress:true,reportProgress(_i,sent,n) {
        report("Writing "+name+"…", Math.min(99,Math.floor(100*(done+size*sent/n)/total)));
      }});
    done += size;
  }
  for (const part of files) if (await md5(part.address,part.size) !== part.md5)
    throw Error("Verification failed for "+part.name+". Keep USB connected and retry.");
  if (settings && await md5(0x9000,0x4000) !== settings) throw Error("Settings verification failed.");
  return "B76 verified." + (settings ? " Saved settings verified." : "");
}

export async function flashMnCast(port,erase,report) {
  const {ESPLoader,Transport}=await import("./vendor/esptool-js-0.7.1.js");
  class MnLoader extends ESPLoader {
    async runStub() { await checkProtection(this); return super.runStub(); }
  }
  const transport=new Transport(port,false);
  const loader=new MnLoader({transport,baudrate:230400,terminal:{clean(){},write(){},writeLine(){}}});
  try {
    report("Connecting to MnCast… Press and hold the silver knob until the download starts.",0);
    await loader.main();
    const result=await install(loader,erase,report);
    try { await loader.after("hard_reset"); } catch { return result+" Restart MnCast."; }
    return result+" Wait for startup, then open settings over USB.";
  } finally { try { await transport.disconnect(); } catch {} }
}
