// Luxe uses the classic ESP32 and a separate Recovery, not the S3 flash layout.
import {parts,previous} from "./luxe-assets.mjs?v=b67-1";

export async function inspectLuxe(loader, fresh) {
  const chip = loader.chip;
  if (chip.CHIP_NAME !== "ESP32" || loader.secureDownloadMode || !loader.IS_STUB ||
      !["4MB","8MB"].includes(await loader.detectFlashSize())) {
    throw Error("Select the USB port of a 4 or 8 MB Muse Luxe. Nothing was written.");
  }
  const layout = await loader.flashMd5sum(0x8000,parts.table.size);
  if (layout === parts.table.md5) {
    for (const recovery of [parts.recovery,previous]) {
      if (await loader.flashMd5sum(0x10000,recovery.size) === recovery.md5) {
        if (fresh) throw Error("Unified Luxe detected. Uncheck First install to preserve settings.");
        return {existing:true, replaceRecovery:recovery !== parts.recovery};
      }
    }
    throw Error("Different model or unknown Recovery. Nothing was written.");
  }
  if (!fresh) throw Error("Unrecognized layout. Check the device and back up your settings before selecting First install.");
  return {existing:false,replaceRecovery:true};
}

async function download(part) {
  const url = new URL("./firmware/luxe/b67/" + part.file, import.meta.url);
  const response = await fetch(url);
  if (!response.ok) throw Error("Failed to download " + part.file);
  const data = new Uint8Array(await response.arrayBuffer());
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256",data));
  if (data.length !== part.size || Array.from(digest,b=>b.toString(16).padStart(2,"0")).join("") !== part.sha256)
    throw Error("Firmware download verification failed. Nothing was written.");
  return {...part,data};
}

export async function installLuxe(loader, fresh, show) {
  const plan = await inspectLuxe(loader,fresh);
  const before = plan.existing ? await loader.flashMd5sum(0x9000,0x4000) : null;
  const list = [];
  if (!plan.existing) list.push(parts.boot,parts.settings);
  if (plan.replaceRecovery) list.push(parts.recovery);
  list.push(parts.player,parts.selector);
  if (!plan.existing) list.push(parts.table);
  const images = await Promise.all(list.map(download));
  const total = images.reduce((n,p)=>n+p.size,0);
  let written = 0;
  for (const {address,data,size,md5} of images) {
    await loader.writeFlash({fileArray:[{address,data}],flashSize:"keep",flashMode:"keep",
      flashFreq:"keep",eraseAll:false,compress:true,
      reportProgress(_index,sent,len) {
        show("Installing B67. Keep the speaker connected.",Math.min(99,Math.floor(100*(written+size*sent/len)/total)));
      }});
    if (await loader.flashMd5sum(address,size) !== md5)
      throw Error("Readback failed at 0x"+address.toString(16)+". Keep USB connected and retry.");
    written += size;
  }
  if (before && await loader.flashMd5sum(0x9000,0x4000)!==before)
    throw Error("Settings verification failed. Check the speaker.");
  return "B67 verified. "+(before?"Settings preserved. ":"")+"Restart if needed and open settings over USB.";
}

export async function flashLuxe(port, fresh, show) {
  const {ESPLoader,Transport}=await import("./vendor/esptool-js-0.7.1.js");
  class LuxeLoader extends ESPLoader {
    async runStub() {
      if (this.chip.CHIP_NAME!=="ESP32" || this.secureDownloadMode) throw Error("Select a Muse Luxe ESP32.");
      // Classic ESP32 BLK0 boot and flash protection flags, read only.
      const crypt = await this.chip.readEfuse(this,0);
      const boot = await this.chip.readEfuse(this,6);
      if (!Number.isInteger(crypt) || !Number.isInteger(boot) || (boot & 0x30) || (crypt & 0x07f00000))
        throw Error("Could not verify unprotected ESP32 flash. Nothing was written.");
      return super.runStub();
    }
  }
  const transport=new Transport(port,false);
  const loader=new LuxeLoader({transport,baudrate:460800,terminal:{clean(){},write(){},writeLine(){}}});
  try {
    await loader.main();
    const result=await installLuxe(loader,fresh,show);
    try { await loader.after("hard_reset"); } catch { /* Reconnect after USB reset. */ }
    return result;
  } finally {
    await transport.disconnect().catch(()=>{});
  }
}
