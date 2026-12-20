// A layout migration copies only LittleFS through volatile browser memory.
// Keep credentials and presets out of requests, persistent storage and logs.
const B_FS = 0x210000;
const bTable = [0x8000, "partitions-b.bin", "72939a5b7e10eaffda4d6696090afdd161999256f465556107cdbc30e400d1ff", "59c9d015547a234fbc6e503eab6787c5"];
const rescue = [0x10000, "rescue-b36-usb2.bin", "5171d39670424e87b891eeb5a275c3b9ebf5b144b28022575d920e90b0669c69", "b53957b96f4e760a040120d2be17867e"];
const FS = 0x310000, FS_SIZE = 0xe0000;
const table = 0x8000, app = 0x400000;
const legacyTable = "70007348574201233bc0cb17155e9d12";
const blankStorage = "76e581e76c804d6a4362a79bc4c91d81";
const blankChip = "316cad424069d1cae53626baf766affa";
// LittleFS magic, version, 4096-byte block size and 224 blocks (superblock bytes 8..31).
const littleFS21 = "e4a2b26db2996ab8da208167fb979a6d";
const littleFS20 = "e19c6ae7153e001a9a2dded0e0c4f94b";

// SHA-256 checks each download before the first write. MD5 is the ESP stub's readback protocol.
const editions = {
  b36: [0x300000, "squeezelite-b36-usb2.bin", "692ed63145bcbb215014e2aea7cc90505bee904699cc2b70c0c8e53e94186d2f", "9b282558db2173b6e7507bb1b5691f07"],
  beta22: [app, "squeezelite-beta22.bin", "fcd6f280eafb9f99d3f7162c644f5cc1b7f2e223d2699dbb6d67c10c37a1303a", "b1e257ded0e8d5ae5a74872a5c0d6474"],
  r35: [app, "firmware.bin", "f75c6dabf51e8e1394e7e079ffc364edc5b7223895f8bd550182f5a4ee8a67f0", "8c76542d0dd5106e5b74b4b1c5a27232"]
};
// Legacy releases share the r35 layout. B36 reuses only the defaults, bootloader and selector.
const parts = [
  [FS, "littlefs-r35.bin", "32e4050fddbc3d9ea44af25086aa3dda33007b26051d894a68132aa6db55bf65", "398a455b54c78aa75f00086abbf5a525"],
  [0x0000, "bootloader.bin", "9cc4534606f03d51ae3712302b0d912818a38cfbf4e53c70864e1c8a4e83445c", "38d8bce4e02e438b287d636cb8afb289"],
  [0xe000, "boot_app0.bin", "f94c5d786a7a8fab06ac5d10e33bf37711a6697636dc037559ea19cc410a17f0", "e6327541e2dc394ca2c3b3280ac0f39f"],
  // Commit the partition change last so an interrupted download won't select a partial app.
  [table, "partitions.bin", "6ed3f374362892d679d9fb124348e0713a77996a612ca14b17c61bb902129446", "75bd2d50f78630bcf03ad8296b9bef82"]
];

export async function inspect(loader, erase, edition = "r35") {
  if (loader.chip.CHIP_NAME !== "ESP32-S3" || !loader.IS_STUB || await loader.detectFlashSize() !== "8MB") {
    throw Error("Select the bootloader port of an 8 MB Muse Radio S3. Nothing was written.");
  }
  if (erase === true) return {erase:true, factory:true, message:"Erase all selected. Factory presets will be installed."};
  const layout = await loader.flashMd5sum(table, 3072);
  const isB = layout === bTable[3];
  if (isB && edition !== "b36")
    throw Error("This radio uses Recovery B. A legacy install requires Erase all. Back up your settings first.");
  if (!isB && layout !== legacyTable && layout !== parts.at(-1)[3]) {
    if (await loader.flashMd5sum(0, 0x800000) === blankChip)
      return {factory:true, message:"Blank radio detected. Installing factory presets."};
    throw Error("Unrecognized storage layout. Nothing was written. Back up your data before using Erase all.");
  }
  const source = isB ? B_FS : FS;
  const storage = await loader.flashMd5sum(source, FS_SIZE);
  if (storage === blankStorage) return {isB, factory:true, message:"Empty station storage. Installing factory presets."};
  for (const offset of [source, source + 4096]) {
    const header = await loader.flashMd5sum(offset + 8, 24);
    if (header === littleFS21 || (edition === "b36" && header === littleFS20)) {
      return {isB, storage, message:"Existing radio detected. Keeping stations and Wi-Fi settings."};
    }
  }
  throw Error("Station storage contains unrecognized data. Nothing was written. Back up your data before using Erase all.");
}

async function download([address, file, sha, md5]) {
  const url = new URL("./firmware/s3/" + file + "?v=b36-usb2", import.meta.url);
  const label = file === editions.beta22[1] ? "Radio Squeezelite Edition" : file;
  const response = await fetch(url);
  if (!response.ok) throw Error("Download failed for " + label);
  const data = new Uint8Array(await response.arrayBuffer());
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  if (Array.from(digest, b => b.toString(16).padStart(2, "0")).join("") !== sha)
    throw Error("Download verification failed for " + label + ". Nothing was written.");
  return {address, data, md5};
}

export async function install(loader, erase, report, edition = "r35") {
  if (!Object.hasOwn(editions, edition)) throw Error("Unknown Muse Radio firmware. Nothing was written.");
  const useRecoveryB = edition === "b36";
  const version = useRecoveryB ? "B36 USB 2" : edition === "beta22" ? "Radio Squeezelite Edition" : "r35";
  const plan = await inspect(loader, erase, edition);
  report(plan.message + " Checking downloads…");
  let images, copy;
  if (useRecoveryB) {
    const [defaults, boot, selector] = parts;
    const [player, recovery, layout, start, select, factory] = await Promise.all(
      [editions.b36, rescue, bTable, boot, selector, ...(plan.factory ? [defaults] : [])].map(download));
    const needBoot = plan.erase || await loader.flashMd5sum(0, start.data.length) !== start.md5;
    const clear = {address:0xe000, data:new Uint8Array(8192).fill(255), md5:"84d04c9d6cc8ef35bf825d51a5277699"};
    images = [recovery];
    if (factory) images.push({...factory, address:B_FS});
    else if (!plan.isB) {
      report("Moving presets and Wi-Fi settings locally. Keep USB connected…");
      copy = await loader.readFlash(FS, FS_SIZE);
      if (!(copy instanceof Uint8Array) || copy.length !== FS_SIZE)
        throw Error("Incomplete settings read. Nothing was written.");
      images.push({address:B_FS, data:copy, md5:plan.storage});
    }
    // Before overwriting the old storage, check its new copy against the
    // original device digest. Keep Recovery selected until the player verifies.
    if (needBoot) images.push(start);
    images.push(clear);
    if (!plan.isB) images.push(layout);
    images.push(player, select);
  } else {
    images = await Promise.all([editions[edition], ...parts].filter(([address]) => address !== FS || plan.factory).map(download));
  }
  try {
    await writeAndCheck(loader, images, plan, report);
  } finally {
    copy?.fill(0);
  }
  if (plan.storage && await loader.flashMd5sum(useRecoveryB ? B_FS : FS, FS_SIZE) !== plan.storage)
    throw Error("Station storage changed unexpectedly. Check the radio before continuing.");
  return version + (plan.factory ? " verified. Factory presets installed." : " verified. Station storage preserved.");
}

async function writeAndCheck(loader, images, plan, report) {
  if (plan.erase) {
    report("Erasing all flash memory…");
    await loader.eraseFlash();
    if (await loader.flashMd5sum(0, 0x800000) !== blankChip) throw Error("Full erase verification failed.");
  }
  const total = images.reduce((sum, i) => sum + i.data.length, 0);
  let done = 0;
  for (const {address, data, md5} of images) {
    await loader.writeFlash({
      fileArray:[{address, data}], flashSize:"keep", flashMode:"keep", flashFreq:"keep",
      eraseAll:false, compress:true,
      reportProgress(_index, sent, size) {
        const pct = Math.min(99, Math.floor(100 * (done + data.length * sent / size) / total));
        report(plan.message + " Writing " + pct + "%", pct);
      }
    });
    if (await loader.flashMd5sum(address, data.length) !== md5)
      throw Error("Verification failed at 0x" + address.toString(16) + ". Retry in BOOT mode.");
    done += data.length;
  }
}

export async function flashPort(port, erase, report, edition = "r35") {
  const {ESPLoader, Transport} = await import("./vendor/esptool-js-0.7.1.js");
  class RadioLoader extends ESPLoader {
    async runStub() {
      if (this.chip.CHIP_NAME !== "ESP32-S3" || this.secureDownloadMode)
        throw Error("This installer requires a Muse Radio ESP32-S3 in normal BOOT mode.");
      const info = await this.getSecurityInfo();
      // ESP32-S3 enables flash encryption when SPI_BOOT_CRYPT_CNT has odd parity.
      const encrypted = (info.flashCryptCnt.toString(2).match(/1/g) || []).length % 2 === 1;
      if (info.parsedFlags.SECURE_BOOT_EN || encrypted)
        throw Error("Protected flash detected. Nothing was written.");
      return super.runStub();
    }
  }
  const transport = new Transport(port, false);
  const loader = new RadioLoader({transport, baudrate:460800, terminal:{clean(){},write(){},writeLine(){}}});
  try {
    report("Connecting to the bootloader…");
    await loader.main();
    report("Checking the radio and its storage…");
    const result = await install(loader, erase, report, edition);
    try { await loader.after("hard_reset"); } catch { /* Native USB may disconnect during reset. */ }
    return result;
  } finally {
    try { await transport.disconnect(); } catch { /* Already detached. */ }
  }
}
