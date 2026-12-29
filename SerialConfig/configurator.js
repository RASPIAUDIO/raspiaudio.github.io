import { SerialSettings } from "./transport.js?v=wrover-l67-m74-1";

const profiles = {
  "muse-luxe": {title:"Muse Luxe · ESP32-WROVER", page:"/"},
  "mangacast-wrover": {title: "MnCast · ESP32-WROVER", page: "/"},
  "mncast-s31": {title: "MnCast · Squeezelite ESP32-S31", manifest: "./firmware/s31/manifest.json", page: "/"},
  "muse-s3": {title: "Muse Radio · ESP32-S3", page: "/system"},
};
const ui = Object.fromEntries([...document.querySelectorAll("[id]")].map(element => [element.id, element]));
const radioOrigin = "http://radio.invalid";
const network = new Map();
const assets = new Map();
let link;
let profile;
let navigation = 0;
let currentPage = "";
let activeChannel;
const runtime = fetch("./frame-runtime.js").then(response => {
  if (!response.ok) throw new Error("Could not load the settings client");
  return response.text();
});

function status(message, error = false) {
  ui.status.textContent = message;
  ui.status.toggleAttribute("data-error", error);
}

const directMuse = new URLSearchParams(location.search).get("device") === "muse-s3";
const restore = directMuse && new URLSearchParams(location.search).get("v") === "r35-auto";
const edition = restore ? "r35" : "b64";
const versionLabel = restore ? "r35" : "B64";
ui.availableVersion.textContent = versionLabel;
const editionName = "Muse Radio unified firmware";
ui.museFlash.textContent = restore ? "Install r35" : "Install " + editionName;
if (restore) {
  document.querySelectorAll(".only-b64").forEach(el => el.remove());
  const legacyGuide = "https://github.com/RASPIAUDIO/MuseRadio-DEMO/tree/radio-and-more";
  ui.device.querySelector('[value="muse-s3"]').textContent = "Muse Radio · ESP32-S3 · r35";
  ui.intro.querySelector("h1").textContent = "Radio & more · r35";
  ui.intro.querySelector("p").textContent = "Legacy firmware with Internet radio, AirPlay 2, Sendspin and USB audio. Choose Muse Radio unified firmware for LMS support.";
  ui.guideLink.href = legacyGuide + "#readme";
  ui.fullGuide.href = legacyGuide + "#setup-walkthrough";
  ui.compareLink.hidden = ui.compare.hidden = ui.lmsGuide.hidden = ui.diagnosticsGuide.hidden = true;
  ui.frontPreview.src = "muse/front.svg";
  ui.soundPreview.src = "muse/sound.png";
  ui.tour.classList.remove("squeezelite-tour");
  ui.tour.querySelector("small").textContent = "Simulated r35 screens with example tracks.";
  const screens = ui.tour.querySelector(".screens");
  const template = screens.firstElementChild;
  screens.replaceChildren();
  for (const [file, label] of [["radio","Internet radio"],["airplay","AirPlay 2"],["sendspin","Sendspin"],["usb","USB audio"]]) {
    const figure = template.cloneNode(true);
    const img = figure.querySelector("img");
    img.src = "muse/" + file + ".png";
    img.alt = figure.querySelector("figcaption").textContent = label;
    screens.append(figure);
  }
}
let flashing = false;
let bootPlaying = !matchMedia("(prefers-reduced-motion: reduce)").matches;
function showBootDemo(visible) {
  const play = visible && bootPlaying;
  const src = play ? "muse/muse-radio-boot.gif" : "muse/muse-radio-boot.jpg";
  if (ui.bootDemo.getAttribute("src") !== src) ui.bootDemo.src = src;
  ui.toggleBoot.textContent = play ? "Stop demo" : "Play demo";
}
ui.toggleBoot.addEventListener("click", () => {
  bootPlaying = !bootPlaying;
  showBootDemo(true);
});
const linux = (navigator.userAgentData?.platform || navigator.platform || "").startsWith("Linux");
const linuxMuse = () => linux && ui.device.value === "muse-s3" && Boolean(navigator.serial);

ui.copyDialout.addEventListener("click", async () => {
  const command = ui.dialoutCommand;
  ui.copyResult.textContent = "";
  try {
    await navigator.clipboard.writeText(command.textContent);
    ui.copyResult.textContent = "Copied. Paste in your terminal.";
  } catch {
    const range = document.createRange();
    range.selectNodeContents(command);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    ui.copyResult.textContent = "Press Ctrl+C to copy the selected command.";
  }
});

function choosePort() {
  // Both the ESP32-S3 bootloader and the radio's composite USB firmware
  // use Espressif's VID. Their PIDs differ. Allow other adapters on request.
  if (linuxMuse() && !ui.allPorts.checked)
    return navigator.serial.requestPort({filters: [{usbVendorId: 0x303a}]});
  return navigator.serial.requestPort();
}

function portHint(error) {
  if (!linuxMuse()) return "";
  ui.linuxHelp.open = true;
  if (error.name === "NotFoundError")
    return ui.allPorts.checked ? " Check which port appears when you connect the radio." : " Try “Show all serial ports” if the radio is missing.";
  return " Close other serial apps and check Linux serial port permissions.";
}

// Share the picker and load Improv as one bundle so Material elements
// (e.g. md-focus-ring) aren't registered twice by separate CDN modules.
ui.wifi.addEventListener("click", async () => {
  if (flashing || link) return;
  let port;
  let opening = false, opened = false;
  ui.wifi.disabled = ui.connect.disabled = ui.museFlash.disabled = ui.luxeFlash.disabled = ui.device.disabled = true;
  ui.legacy.hidden = true;
  try {
    port = await choosePort();
    status("Opening Wi-Fi setup…");
    await import("https://esm.sh/@improv-wifi/serial-sdk@3.1.1/es2022/dist/serial-provision-dialog.bundle.mjs");
    opening = true;
    await port.open({baudRate: 115200});
    opening = false;
    opened = true;
    const dialog = document.createElement("improv-wifi-serial-provision-dialog");
    dialog.port = port;
    const closed = new Promise(resolve => dialog.addEventListener("closed", resolve, {once:true}));
    document.body.append(dialog);
    status("");
    await closed;
  } catch (error) {
    const cancelled = !port && error.name === "NotFoundError";
    status((cancelled ? "No port selected." : error.message) + (cancelled || opening ? portHint(error) : ""), !cancelled);
  } finally {
    if (opened) await port.close().catch(() => {});
    ui.wifi.disabled = ui.connect.disabled = ui.museFlash.disabled = ui.device.disabled = false;
    ui.luxeFlash.disabled = !navigator.serial;
    ui.legacy.hidden = !profiles[ui.device.value].manifest;
  }
});

function updateInstaller() {
  const luxe = ui.device.value === "muse-luxe";
  ui.luxeInstall.hidden = !luxe;
  ui.luxeHelp.hidden = !luxe || Boolean(link);
  ui.luxeFlash.disabled = !luxe || !navigator.serial || flashing || Boolean(link);
  if (!luxe) ui.luxeFresh.checked = false;
  const muse = ui.device.value === "muse-s3";
  const mncast = ui.device.value === "mangacast-wrover";
  ui.wroverHelp.hidden = !mncast;
  ui.mnSettings.hidden = !mncast || Boolean(link);
  ui.mnFlash.disabled = !mncast || !navigator.serial || flashing || Boolean(link);
  ui.wifi.hidden = luxe || mncast || Boolean(link);
  if (!mncast) {
    ui.mnErase.checked = false;
    ui.mnMessage.textContent = "";
    ui.mnProgress.hidden = true;
  }
  ui.linuxPorts.hidden = !linuxMuse() || Boolean(link);
  ui.wifi.disabled = !navigator.serial;
  document.body.classList.toggle("muse", muse);
  document.title = muse ? (restore ? "Muse Radio S3 · Radio & more r35" : editionName) + " | RaspiAudio" : "USB Configurator | RASPIAUDIO";
  ui.genericHeader.hidden = muse;
  ui.radioNav.hidden = ui.tour.hidden = !muse;
  ui.intro.hidden = !muse || Boolean(link);
  ui.picker.hidden = directMuse && muse;
  ui.flashCard.hidden = Boolean(link);
  ui.flashTitle.textContent = muse ? "Install firmware · " + versionLabel : mncast ? "MnCast unified firmware · B74" : luxe ? "Muse Luxe · B67" : "Firmware";
  ui.museInstall.hidden = !muse;
  showBootDemo(muse && !link);
  ui.museLmsNotice.hidden = !muse || restore;
  ui.legacy.hidden = ui.installHelp.hidden = muse || mncast || luxe;
  ui.settingsHelp.hidden = !muse || Boolean(link);
  ui.portHelp.hidden = muse || mncast || luxe;
  ui.otherVersion.hidden = !restore || flashing;
  ui.museFlash.disabled = !navigator.serial || flashing;
  if (mncast || luxe) {
    ui.installer.removeAttribute("manifest");
  } else if (!muse) {
    ui.installer.manifest = profiles[ui.device.value].manifest;
    ui.installer.setAttribute("manifest", ui.installer.manifest);
  }
  eraseHelp();
}

function eraseHelp() {
  ui.museHelp.classList.toggle("danger", ui.eraseAll.checked);
  ui.museHelp.textContent = ui.eraseAll.checked
    ? "Warning: this permanently erases the entire flash, including stations, Wi-Fi networks, pairings and settings. Factory presets will replace yours."
    : restore ? "Recovery B requires Erase all to return to r35. Back up your radio first."
    : "Back up before installing. Older compatible radios move presets and Wi-Fi settings through browser memory only. Keep USB connected until verification finishes.";
}

function report(message, percentage, error = false) {
  ui.flashStatus.hidden = false;
  ui.flashStatus.toggleAttribute("data-error", error);
  ui.flashStatus.textContent = message;
  ui.flashProgress.hidden = error || !flashing;
  if (percentage === undefined) ui.flashProgress.removeAttribute("value");
  else ui.flashProgress.value = percentage;
}

function preventClose(event) {
  event.preventDefault();
  event.returnValue = "";
}

window.addEventListener("pageshow", () => { if (!flashing) ui.mnErase.checked = ui.luxeFresh.checked = false; });
ui.mnFlash.addEventListener("click", async () => {
  if (flashing || link || ui.device.value !== "mangacast-wrover") return;
  const erase = ui.mnErase.checked;
  flashing = true;
  ui.mnFlash.disabled = ui.mnErase.disabled = ui.connect.disabled = ui.device.disabled = true;
  function show(message, pct) {
    ui.mnMessage.textContent = message;
    ui.mnProgress.hidden = pct == null;
    ui.mnProgress.value = pct || 0;
  }
  try {
    show("Select the MnCast serial port.");
    const port = await navigator.serial.requestPort();
    const warning = erase ? "Permanently ERASE ALL data on the entire flash chip, including Wi-Fi and presets, and install B74?" : "Install B74 while keeping recognized settings?";
    if (!confirm("Confirm that the selected port belongs to the original MnCast WROVER with 4 MB or 8 MB of flash. Other models can use the same USB adapter. " + warning)) {
      show("Cancelled. Nothing written.");
      return;
    }
    const {flashMnCast} = await import("./mncast-install.mjs?v=b74-2");
    show(await flashMnCast(port,erase,show),100);
  } catch (e) {
    show(e.name === "NotFoundError" ? "No port selected. Nothing written." : e.message);
  } finally {
    flashing = ui.mnErase.checked = ui.mnErase.disabled = ui.connect.disabled = ui.device.disabled = false;
    updateInstaller();
  }
});

ui.museFlash.addEventListener("click", async () => {
  if (flashing || link || ui.device.value !== "muse-s3") return;
  const erase = ui.eraseAll.checked;
  flashing = true;
  ui.device.disabled = ui.eraseAll.disabled = ui.connect.disabled = ui.museFlash.disabled = true;
  ui.otherVersion.hidden = true;
  ui.wifi.hidden = true;
  let selected = false;
  try {
    report("Select the Muse Radio S3 bootloader port.");
    ui.flashProgress.hidden = true;
    const port = await choosePort();
    selected = true;
    if (erase && !window.confirm("Erase ALL flash on this radio? Saved stations, Wi-Fi networks, pairings and settings will be permanently lost and replaced with factory defaults.")) {
      report("Cancelled. Nothing was written.");
      return;
    }
    window.addEventListener("beforeunload", preventClose);
    const {flashPort} = await import("./muse-install.mjs?v=radio-b64-1");
    const result = await flashPort(port, erase, report, edition);
    report(result + " Restart the radio if needed, then open settings over USB.", 100);
  } catch (error) {
    if (!selected && error.name === "NotFoundError") report("No port selected. Nothing was written." + portHint(error));
    else report(error.message + " Check the USB data cable and BOOT mode, then try again." + (error.name === "NetworkError" ? portHint(error) : ""), undefined, true);
  } finally {
    window.removeEventListener("beforeunload", preventClose);
    flashing = false;
    ui.otherVersion.hidden = !restore;
    ui.flashProgress.hidden = ui.wifi.hidden = ui.eraseAll.checked = false;
    ui.device.disabled = ui.eraseAll.disabled = ui.connect.disabled = ui.museFlash.disabled = false;
    eraseHelp();
  }
});
ui.eraseAll.addEventListener("change", eraseHelp);
window.addEventListener("pageshow", () => { if (!flashing) { ui.eraseAll.checked = false; eraseHelp(); } });

function devicePath(input, base = currentPage || "/") {
  const url = new URL(input, radioOrigin + base);
  if (url.origin !== radioOrigin || !url.pathname.startsWith("/")) throw new Error("This action needs the device's network interface.");
  return url.pathname + url.search;
}

async function forward(method, path, body, contentType) {
  const target = link;
  if (!target) throw new Error("USB connection closed");
  let url = devicePath(path);
  for (let redirects = 0; redirects < 4; redirects++) {
    const reply = await target.request(method, url, body, contentType);
    if (![301, 302, 303, 307, 308].includes(reply.status) || !reply.location) return reply;
    url = devicePath(reply.location, url);
    if (reply.status === 303 || ([301, 302].includes(reply.status) && method === "POST")) {
      method = "GET";
      body = "";
    }
  }
  throw new Error("The device redirected the settings request too many times");
}

function request(method, path, body, contentType) {
  if (method !== "GET") return forward(method, path, body, contentType);
  if (network.has(path)) return network.get(path);
  const result = forward(method, path).finally(() => { if (network.get(path) === result) network.delete(path); });
  network.set(path, result);
  return result;
}

function asset(path) {
  if (!assets.has(path)) {
    const result = request("GET", path).then(reply => {
      if (reply.status !== 200) throw new Error(`The radio could not load ${path}`);
      return reply.body;
    }).catch(error => { assets.delete(path); throw error; });
    assets.set(path, result);
  }
  return assets.get(path);
}

async function render(reply, path, generation) {
  const settings = new DOMParser().parseFromString(reply.body, "text/html");
  settings.querySelectorAll("base,meta[http-equiv],iframe,object,embed").forEach(element => element.remove());
  const guard = settings.createElement("meta");
  guard.httpEquiv = "Content-Security-Policy";
  guard.content = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'";
  const bridge = settings.createElement("script");
  const channel = crypto.randomUUID();
  const context = JSON.stringify({path, channel}).replaceAll("<", "\\u003c");
  bridge.textContent = `window.serialSettingsContext=${context};\n${await runtime}`;
  settings.head.prepend(guard, bridge);
  for (const style of settings.querySelectorAll("link")) {
    const href = style.getAttribute("href") || "";
    if (style.rel === "stylesheet" && /^(?:\.?\/)?css\//.test(href)) {
      const sheet = settings.createElement("style");
      sheet.textContent = (await asset(devicePath(href, path))).replace(/<\/style/ig, "<\\/style");
      style.replaceWith(sheet);
    } else style.remove();
  }
  for (const script of settings.querySelectorAll("script[src]")) {
    const src = script.getAttribute("src") || "";
    if (/^(?:\.?\/)?js\//.test(src)) {
      script.textContent = (await asset(devicePath(src, path))).replace(/<\/script/ig, "<\\/script");
      script.removeAttribute("src");
      script.removeAttribute("defer");
    } else script.remove();
  }
  if (!link || generation !== navigation) return;
  if (path === "/system" && !ui.setup.hidden) {
    ui.setup.textContent = settings.querySelector("#radioSettings") ? "Wi-Fi" : "Wi-Fi & presets";
  }
  ui.advancedWifi.hidden = true;
  if (settings.querySelector("#playerForm #lmsEnabled")) {
    ui.radio.textContent = editionName;
    // Device pages are sandboxed. Keep network navigation in the parent toolbar.
    const advanced = settings.querySelector("#openAdvanced");
    if (advanced) advanced.style.display = "none";
  }
  currentPage = path;
  activeChannel = channel;
  // A frame mounted inside a hidden section can retain a zero-sized viewport.
  // Mount it only after the settings section is visible, including on reconnect.
  ui.panel.remove();
  ui.settings.hidden = false;
  ui.panel.srcdoc = `<!doctype html>${settings.documentElement.outerHTML}`;
  ui.settings.append(ui.panel);
  ui.system.setAttribute("aria-pressed", String(!path.startsWith("/setup")));
  ui.setup.setAttribute("aria-pressed", String(path.startsWith("/setup")));
  status(`${profiles[profile].title} · connected over USB`);
}

async function openPage(path) {
  const generation = ++navigation;
  status("Reading the settings page from the radio…");
  const reply = await request("GET", path);
  if (reply.status !== 200 || !reply.contentType.includes("text/html")) throw new Error(`Settings page returned HTTP ${reply.status}`);
  await render(reply, path, generation);
}

async function disconnect(message = "USB disconnected.") {
  const previous = link;
  link = undefined;
  profile = undefined;
  activeChannel = undefined;
  ++navigation;
  network.clear();
  assets.clear();
  ui.advancedWifi.hidden = true;
  ui.panel.srcdoc = "";
  ui.settings.hidden = ui.disconnect.hidden = true;
  ui.installer.hidden = ui.wifi.hidden = false;
  ui.eraseAll.checked = false;
  ui.flashStatus.hidden = true;
  updateInstaller();
  ui.connect.disabled = false;
  await previous?.close();
  status(message);
}

ui.connect.addEventListener("click", async () => {
  if (flashing || link) return;
  ui.flashCard.hidden = true;
  ui.connect.disabled = true;
  status("Select the radio's USB serial port…");
  const serial = new SerialSettings();
  let opened = false;
  try {
    const port = await choosePort();
    link = serial;
    await serial.open(port, !["mangacast-wrover", "muse-luxe"].includes(ui.device.value));
    opened = true;
    ui.installer.hidden = ui.wifi.hidden = ui.intro.hidden = ui.settingsHelp.hidden = true;
    ui.disconnect.hidden = false;
    status("Identifying the radio…");
    for (let attempt = 0; attempt < 4 && !profile; attempt++) {
      try {
        const detected = await serial.identify();
        if (detected === "esp32-wrover") {
          const reply = await serial.request("GET", "/status.json");
          const selected = ui.device.value;
          const expected = selected === "muse-luxe" ? "Muse Luxe" : "MnCast";
          if (!["muse-luxe", "mangacast-wrover"].includes(selected))
            throw new RangeError("Choose Muse Luxe or MnCast WROVER before connecting.");
          if (reply.status !== 200 || JSON.parse(reply.body).board !== selected)
            throw new RangeError("This WROVER player is not a " + expected + ". Select the matching device.");
          profile = selected;
        } else if (detected !== "muse-luxe" && detected !== "mangacast-wrover" && Object.hasOwn(profiles, detected)) profile = detected;
      } catch (error) {
        if (error instanceof RangeError) throw error;
        if (attempt === 3) throw new Error("This firmware did not answer the USB settings probe. Install the matching configurator preview and reconnect.");
      }
      if (link !== serial) return;
    }
    if (!profile) throw new Error("Unsupported device");
    ui.device.value = profile;
    updateInstaller();
    ui.radio.textContent = profiles[profile].title;
    ui.setup.hidden = profile !== "muse-s3";
    ui.system.hidden = profile !== "muse-s3";
    await openPage(profiles[profile].page);
  } catch (error) {
    await disconnect("");
    if (error.name !== "NotFoundError") status(error.message + (opened ? "" : portHint(error)), true);
    else if (linuxMuse()) status("No port selected." + portHint(error));
  }
});

ui.disconnect.addEventListener("click", () => disconnect());
if (directMuse) {
  ui.device.value = "muse-s3";
} else if (new URLSearchParams(location.search).get("device") === "mangacast-wrover") {
  ui.device.value = "mangacast-wrover";
} else if (new URLSearchParams(location.search).get("device") === "muse-luxe") {
  ui.device.value = "muse-luxe";
}
ui.luxeFlash.addEventListener("click", async () => {
  if (link || flashing || ui.device.value !== "muse-luxe") return;
  const fresh = ui.luxeFresh.checked;
  if (fresh && !confirm("Confirm this is a Muse Luxe. Replace existing firmware and clear all settings on this speaker?")) return;
  flashing = true;
  ui.device.disabled = ui.luxeFlash.disabled = ui.luxeFresh.disabled = ui.wifi.disabled = ui.connect.disabled = true;
  const show = (msg, pct) => {
    ui.luxeResult.hidden = false;
    ui.luxeResult.textContent = msg;
    ui.luxeProgress.hidden = pct == null;
    if (pct != null) ui.luxeProgress.value = pct;
  };
  window.addEventListener("beforeunload", preventClose);
  try {
    const port = await choosePort();
    show("Checking the Luxe and the firmware…");
    const {flashLuxe} = await import("./luxe-install.mjs?v=b67-1");
    show(await flashLuxe(port, fresh, show));
  } catch (e) {
    show(e.name === "NotFoundError" ? "No port selected." : e.message);
  } finally {
    window.removeEventListener("beforeunload", preventClose);
    flashing = ui.luxeFresh.checked = false;
    ui.device.disabled = ui.luxeFlash.disabled = ui.luxeFresh.disabled = ui.connect.disabled = false;
    updateInstaller();
  }
});
ui.device.addEventListener("change", () => {
  ui.eraseAll.checked = false;
  ui.flashStatus.hidden = true;
  updateInstaller();
});

ui.system.addEventListener("click", () => openPage("/system").catch(error => status(error.message, true)));
ui.setup.addEventListener("click", () => openPage("/setup").catch(error => status(error.message, true)));
// Never grant device-supplied scripts general network access. Only the
// three displayed filters leave the PC, after a trusted user confirmation.
async function directory(path) {
  const params = new URL(path, radioOrigin).searchParams;
  const query = new URLSearchParams({order:"votes", reverse:"true", limit:40, hidebroken:"true"});
  const filters = [];
  for (const field of ["countrycode","tag","language"]) {
    const term = params.get(field);
    if (!term) continue;
    if (!/^[\p{L}\p{M}0-9 .&'()+-]{1,36}$/u.test(term)) throw Error("Invalid filter");
    query.set(field,term);
    filters.push(field+" = "+term);
  }
  if (!confirm("Search Radio Browser?\\n"+(filters.join("\\n")||"Top stations"))) throw Error("Cancelled");
  for (const node of ["de1","fi1","de2"]) {
    try {
      const result = await fetch("https://"+node+".api.radio-browser.info/json/stations/search?"+query,
        {credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",signal:AbortSignal.timeout(6000)});
      if (result.ok) return {status:200,contentType:"application/json",body:await result.text()};
    } catch { /* try another mirror */ }
  }
  throw Error("Directory unavailable");
}
window.addEventListener("message", async event => {
  if (!link || event.source !== ui.panel.contentWindow) return;
  const msg = event.data;
  if (!msg || msg.channel !== activeChannel || !activeChannel) return;
  if (msg?.type === "serial-settings-request") {
    const response = {type:"serial-settings-response", id:msg.id, channel:msg.channel};
    try {
      response.value = currentPage === "/system" && profile === "muse-s3" && msg.method === "GET" && msg.path.startsWith("/directory?")
        ? await directory(msg.path) : await request(msg.method.toUpperCase(), msg.path, msg.body, msg.contentType);
    }
    catch (error) { response.error = error.message; }
    const luxeStatus = profile === "muse-luxe" && msg.path === "/status.json";
    if (msg.channel === activeChannel && (luxeStatus || (msg.path === "/api/system" && currentPage === "/system"))) {
      let ip;
      try {
        const info = JSON.parse(response.value?.body);
        ip = luxeStatus ? (info.network?.connected && info.network.ip) : info.lms?.ip;
      } catch { /* No network status yet. */ }
      const valid = typeof ip === "string" && ip.split(".").length === 4 &&
        ip.split(".").every(o => String(Number(o)) === o && Number.isInteger(+o) && +o >= 0 && +o < 256) &&
        /^(10[.]|192[.]168[.]|172[.](1[6-9]|2[0-9]|3[01])[.])/.test(ip);
      ui.advancedWifi.hidden = !valid;
      ui.advancedWifi.textContent = luxeStatus ? "Open Wi-Fi settings ↗" : "Advanced Wi-Fi settings ↗";
      if (valid) ui.advancedWifi.href = "http://" + ip + (luxeStatus ? "/" : "/advanced");
    }
    if (msg.channel === activeChannel) event.source.postMessage(response, "*");
  } else if (msg?.type === "serial-settings-page") {
    openPage(msg.path).catch(error => status(error.message, true));
  } else if (msg?.type === "serial-settings-form-response") {
    render(msg.value, msg.path, ++navigation).catch(error => status(error.message, true));
  } else if (msg?.type === "serial-settings-error") status(msg.error, true);
});

if (navigator.serial) {
  navigator.serial.addEventListener("disconnect", event => {
    const port = link?.port;
    if (port && (event.target === port || event.port === port)) disconnect("The serial port changed. Reconnect to continue.");
  });
} else {
  ui.connect.disabled = true;
  status("Open this page in Chrome or Edge over HTTPS or localhost.");
}
updateInstaller();
