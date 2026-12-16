import { SerialSettings } from "./transport.js";

const profiles = {
  "mncast-s31": {title: "MnCast · Squeezelite ESP32-S31", manifest: "./firmware/s31/manifest.json", page: "/"},
  "muse-s3": {title: "Muse Radio · ESP32-S3", manifest: "./firmware/s3/manifest.json?v=r35", page: "/system"},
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

function updateInstaller() {
  const muse = ui.device.value === "muse-s3";
  ui.museInstall.hidden = !muse || Boolean(link);
  ui.installHelp.hidden = muse;
  const factory = muse && ui.installMode.value === "factory";
  ui.museHelp.textContent = factory
    ? "For a blank device or a different storage layout. This replaces the radio’s saved Wi-Fi networks, stations and local settings with factory defaults."
    : "For Radio & more or the network preview with a working preset filesystem. Leave Erase unchecked. For a blank board, select First install.";
  const manifest = factory ? "./firmware/s3/factory.json?v=r35" : profiles[ui.device.value].manifest;
  ui.installer.manifest = manifest;
  ui.installer.setAttribute("manifest", manifest);
}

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
  ui.panel.srcdoc = "";
  ui.settings.hidden = ui.disconnect.hidden = true;
  ui.installer.hidden = ui.wifi.hidden = false;
  ui.installMode.value = "update";
  updateInstaller();
  ui.connect.disabled = false;
  await previous?.close();
  status(message);
}

ui.connect.addEventListener("click", async () => {
  ui.connect.disabled = true;
  status("Select the radio's USB serial port…");
  const serial = new SerialSettings();
  try {
    const port = await navigator.serial.requestPort();
    link = serial;
    await serial.open(port);
    ui.installer.hidden = ui.wifi.hidden = true;
    ui.disconnect.hidden = false;
    status("Identifying the radio…");
    for (let attempt = 0; attempt < 4 && !profile; attempt++) {
      try {
        const detected = await serial.identify();
        if (Object.hasOwn(profiles, detected)) profile = detected;
      } catch (error) {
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
    if (error.name !== "NotFoundError") status(error.message, true);
  }
});

ui.disconnect.addEventListener("click", () => disconnect());
if (new URLSearchParams(location.search).get("device") === "muse-s3") {
  ui.device.value = "muse-s3";
}
ui.device.addEventListener("change", () => {
  ui.installMode.value = "update";
  updateInstaller();
});
ui.installMode.addEventListener("change", updateInstaller);
ui.system.addEventListener("click", () => openPage("/system").catch(error => status(error.message, true)));
ui.setup.addEventListener("click", () => openPage("/setup").catch(error => status(error.message, true)));
window.addEventListener("message", async event => {
  if (!link || event.source !== ui.panel.contentWindow) return;
  const msg = event.data;
  if (!msg || msg.channel !== activeChannel || !activeChannel) return;
  if (msg?.type === "serial-settings-request") {
    const response = {type:"serial-settings-response", id:msg.id, channel:msg.channel};
    try { response.value = await request(msg.method.toUpperCase(), msg.path, msg.body, msg.contentType); }
    catch (error) { response.error = error.message; }
    if (msg.channel === activeChannel) event.source.postMessage(response, "*");
  } else if (msg?.type === "serial-settings-page") {
    openPage(msg.path).catch(error => status(error.message, true));
  } else if (msg?.type === "serial-settings-form-response") {
    render(msg.value, msg.path, ++navigation).catch(error => status(error.message, true));
  } else if (msg?.type === "serial-settings-error") status(msg.error, true);
});

if (navigator.serial) {
  navigator.serial.addEventListener("disconnect", event => {
    if (event.target === link?.port || event.port === link?.port) disconnect("The serial port changed. Reconnect to continue.");
  });
} else {
  ui.connect.disabled = true;
  status("Open this page in Chrome or Edge over HTTPS or localhost.");
}
updateInstaller();
