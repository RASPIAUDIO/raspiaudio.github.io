# USB Configurator

Use Chrome or Edge on a desktop computer. Connect the radio with a USB data cable and open the configurator over HTTPS or localhost.

1. Select **MnCast · Squeezelite ESP32-S31** or **Radio Squeezelite Edition**.
2. Choose **Install Radio Squeezelite Edition** on Muse Radio, or **Install firmware** on MnCast S31.
3. Close the installer, select **Open settings over USB**, then choose the radio's serial port. After reboot, the port may be listed under a different name.

The radio serves its existing settings through USB, so setup works before joining a network. The Muse Radio exposes **System** (including **Radio Settings**) and **Wi-Fi**. Older builds can show **Wi-Fi & presets**. The S31 exposes its Squeezelite settings tabs. Firmware installation uses the installer at the top of the page.

### Choosing the Muse Radio port on Linux

The installer, USB settings and Quick Wi-Fi setup initially show Espressif USB ports. Select the entry that appears when you connect your radio, usually `ttyACM0`, then click **Connect**. The number can change after flashing. Use BOOT mode for installation and normal startup for settings.

If the list is empty, cancel the picker, tick **Show all serial ports** and try again. Compare `ls -l /dev/ttyACM* /dev/ttyUSB*` with the radio unplugged and plugged in. An external USB serial adapter may appear as `ttyUSB0`. If Chrome lists the port but cannot open it, close serial monitors and check [Linux serial permissions](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/get-started/establish-serial-connection.html).

## Muse Radio S3 · Squeezelite Edition Beta 18

[Install Radio Squeezelite Edition](https://apps.raspiaudio.com/SerialConfig/?device=muse-s3) · [Release and sources](https://github.com/RASPIAUDIO/MuseRadio-DEMO/releases/tag/v2.0-squeezelite-beta18)

The S3 installer uses the same storage checks, bootloader and default filesystem for both versions. Beta 18 uses a separate application at `0x400000`. The radio keeps compatible presets and NVS by default. Back up your radio first.

Open **System → Squeezelite / LMS** to enable the player. When the radio joins your local network, **Advanced Squeezelite · Wi-Fi** opens the player page on the radio. Use your LMS server to select music. USB settings and USB audio work without LMS.

## Muse Radio S3 · Radio & more r35

[Open the r35 installer](https://raspiaudio.github.io/SerialConfig/?device=muse-s3&v=r35-auto) or select **MuseRadio → Legacy → Radio & more · r35** in the main loader. See the [firmware guide](https://github.com/RASPIAUDIO/MuseRadio-DEMO/tree/radio-and-more) for features and controls.

- A single **Install r35** action detects the 8 MB ESP32-S3 and checks the partition table against Radio Stable and the network preview. It checks both LittleFS superblock locations when necessary. Only checksums are read from flash. This identifies the layout, without guaranteeing that individual presets are valid.
- With compatible storage at `0x310000`, size `0xe0000`, the installer skips LittleFS and verifies its checksum again after writing. NVS is outside the write ranges. A blank chip or an empty filesystem on a recognized layout gets the supplied default filesystem.
- Unknown nonempty layouts stop before writing. **Erase all** requires a separate confirmation and erases the entire flash, including Wi-Fi, pairings and custom stations. All downloads are checked before erasure. The application is written first, the partition table last and each part is checked on the chip.
- Run `node --test SerialConfig/test-muse-install.mjs` with Node 22+ for the offline tests. The installer uses the unmodified browser bundle from [esptool-js 0.7.1](https://www.npmjs.com/package/esptool-js/v/0.7.1) with [license notices](vendor/LICENSES.txt). The illustrated guide uses the [r35 README assets](https://github.com/RASPIAUDIO/MuseRadio-DEMO/tree/radio-and-more/docs/guide).
- Select the ESP32-S3 bootloader port during installation. Once the device restarts, select the Muse Radio USB settings port. Use **Quick Wi-Fi setup** to configure a network over Improv Serial.

## Local preview

Run this command from the root of the website checkout and open [USB Configurator](http://127.0.0.1:8765/SerialConfig/).

```shell
python -m http.server 8765 --bind 127.0.0.1
```
