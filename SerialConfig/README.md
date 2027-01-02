# USB Configurator

### MnCast · ESP32-WROVER

The USB installer accepts **4 MB or 8 MB of flash**. Both use the same B76 firmware in the first 4 MB. Normal updates leave the upper 4 MB untouched. **Erase all** permanently clears the entire chip.

After confirming the USB port, press and hold the silver knob when **Connecting to MnCast…** appears. Release it when the download starts. Keep USB connected until **B76 verified**. [Watch the button sequence](./mncast-b74-usb.gif).

Open [MnCast settings](./?device=mangacast-wrover) in desktop Chrome or Edge. Start the player normally, connect its USB data cable and select **Open settings over USB**. Choose its serial port. Choose **Install MnCast B76** for the public player and signed update support. Keep **Erase all** off to preserve recognized settings. First installs over an unknown layout require a backup and explicit full erase. The S31 installer is for a different processor.

[B76](https://github.com/RASPIAUDIO/MuseRadio-DEMO/releases/tag/wrover-b76) automatically scans for nearby Wi-Fi networks in setup. Select a network, enter its password and choose **Connect**. Use **Scan again** to refresh the list or type the name of a hidden network. FIP is the default for new players. Upgrades keep the selected station and preset order.

From B75 onwards, MnCast checks for updates over Wi-Fi at startup and once a day. When an update appears on the OLED, click the silver knob to review it. Click again to install or turn to postpone. If you miss the alert, use **Firmware update → Check GitHub** in settings. On B74 and earlier compatible builds, use that same menu to get B76.

In Music Assistant, leave AirPlay on **Automatic**. Select the native Sendspin player and press **Play** to take over directly from AirPlay. Connecting a Bluetooth device in silence leaves the current stream playing. Start audio on that device to switch. After you stop Sendspin or Bluetooth, the local station resumes if it was playing. FIP can show a programme name when track details are missing.

Bluetooth pairing is on by default. Choose the **MnCast-XXXX** name on your phone or computer. Use **Bluetooth audio → Show name on display** to see it again. When a stream stops, the station returns at its own volume. A resumed stream on the same connection uses its previous Bluetooth volume.

Nearby devices can connect without a PIN while the input is free. To restrict discovery, clear **Allow pairing automatically**. This choice survives a restart. Choose **Pair for 2 minutes** when you want to connect. Use **Disconnect** to end an active connection.

Music Assistant uses a separate six-digit Sendspin code. Read it on the OLED or choose **Sendspin → Show code** over USB. The Wi-Fi settings page does not expose the code.

On B66 or later, **Now playing → Status LED** controls brightness from 0 (off) to 100%. The default is 10%. The same saved value is available over Wi-Fi. Expand **LED colors** for the source and status legend. Disconnect before opening another serial application.

In **Firmware update**, choose **Check GitHub**, review the offered version and confirm it. The player needs Wi-Fi even when the controls are open over USB.

Run `node --test test-mncast-install.mjs` to check the B76 assets, offsets, settings preservation and refusal paths. The test uses simulated flash and real download bytes.

Run `node test-wrover.cjs path/to/wrover/portal/PortalPage.h` with playwright-core and Chrome installed to test the selector and settings bridge using the actual firmware page and simulated Web Serial frames.

## Muse Luxe B67

[Connect a Luxe](https://apps.raspiaudio.com/SerialConfig/?device=muse-luxe) with a USB data cable and select its CP210x port. Open settings over USB with the speaker running normally. For an existing Luxe unified installation, leave First install unchecked. A first installation from another firmware resets saved settings.

Hold **+ and − for two seconds** to pair a phone, or open **Bluetooth audio → Pair for 2 minutes** in USB or Wi-Fi settings. Select **Muse Luxe-XXXX** and start playing. Pause to return to the radio. Repeat the button gesture to disconnect. B67 can receive Multiroom streams but cannot host a group. [Luxe guide](https://github.com/RASPIAUDIO/MuseRadio-DEMO/blob/luxe-b67/edition/wrover/LUXE.md)

The Luxe installer checks the classic ESP32 chip and Recovery, verifies downloads before writing and checks each region after writing. Run `node test-luxe-install.mjs` to test the layout and `node test-luxe.cjs /path/to/PortalPage.h` with playwright-core and Chrome to test the serial configurator.

## Muse Radio and MnCast S31

[Get to know your Muse](../MuseRadio/SqueezeliteEdition/b66-guide.html) · [Button animations](../MuseRadio/SqueezeliteEdition/buttons/index.html) · [B62 illustrated user guide](https://github.com/RASPIAUDIO/MuseRadio-DEMO/tree/muse-b-62/edition/docs/guide/b62)

Use Chrome or Edge on a desktop computer. Connect the radio with a USB data cable and open the configurator over HTTPS or localhost.

1. Open [Muse Radio S3 → Muse Radio unified firmware](https://apps.raspiaudio.com/SerialConfig/?device=muse-s3) or select your board in the [USB configurator](https://apps.raspiaudio.com/SerialConfig/).
2. Choose **Install Muse Radio unified firmware** on Muse Radio, or **Install firmware** on MnCast S31.
3. Close the installer, select **Open settings over USB**, then choose the radio's serial port. After reboot, the port may be listed under a different name.

The radio serves its existing settings through USB, so setup works before joining a network. The Muse Radio exposes **System** (including **Radio Settings**) and **Wi-Fi**. Older builds can show **Wi-Fi & presets**. The S31 exposes its Squeezelite settings tabs. Firmware installation uses the installer at the top of the page.

### Enter BOOT mode to install on Muse Radio S3

Switch the radio off and connect a USB data cable. Use a straightened paper clip or the blunt end of a pen refill to gently press the hidden BOOT button inside the headphone jack. Hold it while switching the radio on, then release it. [Watch the 15-second demonstration](https://youtu.be/2K4RMIrQgUA).

Start the radio normally to open settings over USB.

### Choosing the Muse Radio port on Linux

The installer, USB settings and Quick Wi-Fi setup initially show Espressif USB ports. Select the entry that appears when you connect your radio, usually `ttyACM0`, then click **Connect**. The number can change after flashing. Use BOOT mode for installation and normal startup for settings.

If the list is empty, cancel the picker, tick **Show all serial ports** and try again. Compare `ls -l /dev/ttyACM* /dev/ttyUSB*` with the radio unplugged and plugged in. An external USB serial adapter may appear as `ttyUSB0`. If Chrome lists the port but cannot open it, close serial monitors and check [Linux serial permissions](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/get-started/establish-serial-connection.html).

Open **Can’t open the port?** on Linux. If the device group is `dialout` and `id -nG` does not include it, **Copy command** copies `sudo usermod -aG dialout "$USER"`. Run it locally, fully log out and back in, then reopen Chrome. For devices in `uucp`, substitute that group name. The browser never runs the command.

## Muse Radio unified firmware

[Install Muse Radio unified firmware](https://apps.raspiaudio.com/SerialConfig/?device=muse-s3) · [Release and sources](https://github.com/RASPIAUDIO/MuseRadio-DEMO/releases/tag/muse-b-66)

Internet radio, AirPlay 2 and USB audio work without LMS. Add LMS for your music library and multiroom, or use Sendspin with Music Assistant. See the [illustrated guide](https://github.com/RASPIAUDIO/MuseRadio-DEMO/tree/muse-b-66#readme).

**B66 playback controls.** On the playback screen, press the upper dial to mute without stopping the stream. Press the lower dial to stop live radio, then press again to rejoin the current broadcast. With LMS the lower dial pauses and resumes playback. The display shows **MUTED**, **STOPPED** or **PAUSED**.

B66 fixes distortion when Lyrion Music Server (LMS) combines both channels into mono. It also protects peaks when ReplayGain raises the level. During LMS playback, open **Settings → Audio → Diagnostics** on the radio to see the channel mode and clipping counters.

The Muse plays a short tone when the microphone opens for a hands-free Assist command or follow-up. The tone is on by default and follows the radio volume and mute setting. Switch it off under **Settings → Voice → Wake sound** on the radio or **System → Services → Hands-free voice → Wake sound** over Wi-Fi or USB. Changing the tone leaves microphone access unchanged.

Native Spotify Connect stays disabled to prevent interruptions during background reconnects. You can still play Spotify through AirPlay or a computer over USB.

Tap **✓** to cycle through available sources. USB audio appears as soon as a computer recognizes the Muse, even when playback is paused. With only a charger or battery, ✓ goes straight to Squeezelite if LMS is available. Otherwise the radio keeps playing.

If you set **Settings → Sources → Start-up source** to USB audio, the Muse starts on radio when no computer is connected. Your USB preference stays saved for the next start with a computer.

Once B66 is installed, future Wi-Fi updates require the complete orange prompt to reach the display driver. If the prompt disappears or fails to refresh, the radio postpones the update. Check again in Settings → System.

[Multiroom from the radio (experimental)](../MuseRadio/SqueezeliteEdition/b66-guide.html#multiroom) · On the playing Muse, choose **Settings → Multiroom → Share with...** and click the second Muse. Use **This / other** for the full mix or a left/right pair. Install B66 on both. Auto discovery is on by default. Turn it off on shared networks.

[Pair Sendspin with Music Assistant](../MuseRadio/SqueezeliteEdition/b66-guide.html#sendspin-pairing) · When Music Assistant asks for a pairing code, read the six digits on the Muse. The radio keeps playing while you pair.

[Speaker modes](../MuseRadio/SqueezeliteEdition/b66-guide.html#amp-mode) · Lower the volume before changing Audio → Amp mode. After changing modes, turn the Muse OFF with the rear ON/OFF switch, wait 5 seconds, then turn it back ON. On USB or Wi-Fi, open **System → Audio → Amp mode** and select **Save amp mode**.

[LMS volume](../MuseRadio/SqueezeliteEdition/b66-guide.html#lms-volume) · The Muse now follows the volume saved in Lyrion Music Server (LMS) when you start or restart playback. You can use the LMS slider straight away. If the radio was muted, move the slider to a new level or turn the upper dial.

[Smart Idle](../MuseRadio/SqueezeliteEdition/b66-guide.html#smart-idle) · Open **System → Display & sources** over USB or Wi-Fi. Select **Idle mode → When playback stops** and choose **When idle → Dim clock** or **Black screen**. The screen sleeps after 30 seconds of pause, stop or USB silence and wakes when playback resumes. **After inactivity** keeps your existing timeouts by default.

[B49](../MuseRadio/SqueezeliteEdition/b49-guide.html) refreshes 24 factory station links, including 10 presets, and improves artwork on FIP and France Musique. On boot, saved URLs matching known old addresses are upgraded in place. Custom links stay intact.

The speaker uses mono EQ and remembers profiles. Try optional speaker calibration with both front microphones in Settings → Audio → Acoustic calibration. Compare it with Balanced or your own EQ before saving. Open **System → Audio** to select Balanced, Warm or Speech and save. [Compare measurements](muse/b45/compare.html).

[B40](../MuseRadio/SqueezeliteEdition/b40-guide.html) adds **System → Startup image** over USB and local Wi-Fi. Choose a photo or logo, drag and zoom, then save. The browser automatically fits the JPEG into 48 KiB. Restart to see it, or use **Restore original logo** to undo the change.

[B39](../MuseRadio/SqueezeliteEdition/b39-guide.html) retries saved networks and explains Wi-Fi failures. Hold ✓ CHECK for 1.2 seconds to open Settings. Select Actions for Sendspin sharing and Home Assistant shortcuts.

[B38](../MuseRadio/SqueezeliteEdition/b38-guide.html) simplifies future updates. Click the station dial once to review, then again on orange within 45 seconds. The volume dial postpones. B38 also updates the microphone and speaker filters for local wake detection.

[B37](../MuseRadio/SqueezeliteEdition/b37-guide.html) enables local wake detection when you confirm a word on the radio. Listening works during USB playback and the choice survives restarts. Voice settings saved over USB or Wi-Fi require confirmation on the radio. The player also retries stalled stations automatically.

The [USB installer](https://apps.raspiaudio.com/SerialConfig/?device=muse-s3) verifies the B66 player and matching Recovery. Leave **Erase all** off to keep compatible settings. Signed Recovery B users can also approve the [B66 update over Wi-Fi](https://github.com/RASPIAUDIO/MuseRadio-DEMO/releases/tag/muse-b-66). On B38 or later, click the lower dial once on blue and again on orange within 45 seconds. On B24–B37, hold the lower dial for 1.5 seconds, release and tap again within 12 seconds.

[B36](../MuseRadio/SqueezeliteEdition/b36-guide.html) introduced manual Wi-Fi entry, the local alarm clock, long-press favorites, Radio Browser search, a single analog VU meter and source fades.

[B35](../MuseRadio/SqueezeliteEdition/b35-guide.html) adds the on-device settings menu. On B35, hold CHECK for five seconds. Display, source and sleep choices are also available on System over USB and Wi-Fi.

[B34](https://github.com/RASPIAUDIO/MuseRadio-DEMO/blob/muse-b-34/edition/recovery/B34.md) improves hands-free recognition of short, quiet answers and pauses within a sentence. Wait for **MIC ON** before speaking. Push-to-talk still sends your request on release.

B33 added Assist captions, optional follow-up questions and eleven configurable NEC remote actions. B32 added a timer progress bar for Home Assistant. [Send a display message](https://github.com/RASPIAUDIO/MuseRadio-DEMO/blob/muse-b-34/edition/recovery/MESSAGES.md) while the countdown continues. B31 introduced a graphic equalizer, three wake sensitivity levels and optional Home Assistant wake verification. Timers, display messages and spoken announcements work with a paired Home Assistant. The Muse can still play a local preset hands-free without a server. Confirm a word on the Muse under **Voice → Wake word**. [Voice setup](https://github.com/RASPIAUDIO/MuseRadio-DEMO/blob/muse-b-34/edition/recovery/VOICE.md) · [Conversation screens and setup](https://github.com/RASPIAUDIO/MuseRadio-DEMO/blob/muse-b-34/edition/recovery/B33.md).

The USB installer verifies the player, matching Recovery image and partition table before writing. Recovery starts at 0x10000, LittleFS at 0x210000 and the player at 0x300000. On recognized legacy radios, LittleFS passes through browser memory only. Its new copy must match the source digest before the old location can be reused. NVS stays at 0x9000. The boot selector points to the player only after verification. A legacy downgrade from layout B requires a backup and explicit full erase. Keep power connected. If interrupted, retry in BOOT mode. An unrecognized layout stops the normal installation.

The installer keeps compatible presets and Wi-Fi settings by default. Back up your radio before flashing. **Erase all** removes all stored settings.

Open **System → Squeezelite / LMS** to enable the player. When the radio joins your local network, **Advanced Squeezelite · Wi-Fi** opens the player page on the radio. Use your LMS server to select music. USB settings and USB audio work without LMS.

## Legacy · Radio & more r35

[Open the r35 installer](https://raspiaudio.github.io/SerialConfig/?device=muse-s3&v=r35-auto) or select **Muse Radio S3 → Legacy → Radio & more · r35** in the main loader. See the [firmware guide](https://github.com/RASPIAUDIO/MuseRadio-DEMO/tree/radio-and-more) for features and controls.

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
