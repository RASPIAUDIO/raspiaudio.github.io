# USB Configurator

Use Chrome or Edge on a desktop computer. Connect the radio with a USB data cable and open the configurator over HTTPS or localhost.

1. Select **MnCast · Squeezelite ESP32-S31** or **Muse Radio · ESP32-S3**.
2. Select **Install firmware** for the USB configurator build. Keep the erase option unchecked to retain the settings on a matching partition layout.
3. Close the installer, select **Open settings over USB**, then choose the radio's serial port. After reboot, the port may be listed under a different name.

The radio serves its existing settings through USB, so setup works before joining a network. The Muse Radio r35 exposes **System** (including **Radio Settings**) and **Wi-Fi**. Older builds can show **Wi-Fi & presets**. The S31 exposes its Squeezelite settings tabs. Firmware installation uses the installer at the top of the page.

## Muse Radio S3 · Radio & more r35

[Open the r35 installer](https://raspiaudio.github.io/SerialConfig/?device=muse-s3&v=r35) or select **MuseRadio → Radio & more · r35** in the main loader. See the [firmware guide](https://github.com/RASPIAUDIO/MuseRadio-DEMO/tree/radio-and-more) for features and controls.

- **Update** installs the bootloader, partition table, OTA boot data and the r35 application at `0x400000`. Leave Erase unchecked. The existing LittleFS partition must be valid at `0x310000` with size `0xe0000`.
- **First install** also writes the default filesystem. This replaces local Wi-Fi networks and presets. Use this mode on a blank board or when recovering from a previously erased filesystem.
- Select the ESP32-S3 bootloader port during installation. Once the device restarts, select the Muse Radio USB settings port. Use **Quick Wi-Fi setup** to configure a network over Improv Serial.

## Local preview

Run this command from the root of the website checkout and open [USB Configurator](http://127.0.0.1:8765/SerialConfig/).

```shell
python -m http.server 8765 --bind 127.0.0.1
```
