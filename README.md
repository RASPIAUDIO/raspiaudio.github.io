# Squeezelite-ESP32 Installer

Source for the [RaspiAudio Open Source App Store](https://apps.raspiaudio.com/).

## Muse Radio unified firmware · B60

[Install or configure over USB](https://apps.raspiaudio.com/SerialConfig/?device=muse-s3) · [Compare editions](https://apps.raspiaudio.com/SerialConfig/?device=muse-s3#compare) · [Illustrated guide](https://github.com/RASPIAUDIO/MuseRadio-DEMO/tree/muse-b-60#readme)

[Play on two Muse Radios (experimental)](MuseRadio/SqueezeliteEdition/b60-guide.html#multiroom) · On the playing Muse, choose **Settings → Multiroom → Share with...** and click the second Muse. Use **This / other** for the full mix or a left/right pair. Install B60 on both. Auto discovery is on by default. Turn it off on shared networks.

[Pair Sendspin with Music Assistant](MuseRadio/SqueezeliteEdition/b60-guide.html#sendspin-pairing) · When Music Assistant asks for a pairing code, read the six digits on the Muse. The radio keeps playing while you pair.

[B60 guide and diagnostics](MuseRadio/SqueezeliteEdition/b60-guide.html) · Lower the volume before changing Audio → Amp mode. After changing modes, turn the Muse OFF with the rear ON/OFF switch, wait 5 seconds, then turn it back ON.

[Customize the startup image](MuseRadio/SqueezeliteEdition/b40-guide.html) in **System → Startup image** over USB or Wi-Fi. Crop, zoom and preview a photo or logo before saving. Compression is automatic.

Play Internet radio, USB audio or AirPlay 2 without a home server. Add Lyrion Music Server (LMS) for your library and synchronized rooms, or use Sendspin with Music Assistant. Earlier firmware is available under **Muse Radio S3 → Legacy**.

## Voice DSP+ V2 USB Recovery

[ZeroCore S3 / Safe Recovery (USB / I2S)](https://apps.raspiaudio.com/#device=ZeroCoreS3&application=USBRecovery)
permanently installs a five-second USB recovery window and I2S. Later USB/I2S
updates need only the XMOS USB port. See the [guide and limits](ZeroCoreS3/USBRecovery/README.md).


# ESP32-S31 experimental installer

[S31 - Squeezelite (experimental)](https://raspiaudio.github.io/S31/Squeezelite/)
includes USB Wi-Fi setup with Improv Serial after flashing. See
[release notes and test status](S31/Squeezelite/README.md).
