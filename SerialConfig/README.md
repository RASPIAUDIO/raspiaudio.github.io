# USB Configurator

Use Chrome or Edge on a desktop computer. Connect the radio with a USB data cable and open the configurator over HTTPS or localhost.

1. Select **MnCast · Squeezelite ESP32-S31** or **Muse Radio · ESP32-S3**.
2. Select **Install firmware** for the USB configurator build. Keep the erase option unchecked to retain the settings on a matching partition layout.
3. Close the installer, select **Open settings over USB**, then choose the radio's serial port. After reboot, the port may be listed under a different name.

The radio serves its existing settings through USB, so setup works before joining a network. The Muse Radio exposes **System** and **Wi-Fi & presets**. The S31 exposes its Squeezelite settings tabs. Firmware installation uses the installer at the top of the page.

## Local preview

Run this command from the root of the website checkout and open [USB Configurator](http://127.0.0.1:8765/SerialConfig/).

```shell
python -m http.server 8765 --bind 127.0.0.1
```
