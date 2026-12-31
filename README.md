# Squeezelite-ESP32 Installer

[Get to know your Muse](MuseRadio/SqueezeliteEdition/b66-guide.html) · [Button animations](MuseRadio/SqueezeliteEdition/buttons/index.html) · [B62 illustrated user guide](https://github.com/RASPIAUDIO/MuseRadio-DEMO/tree/muse-b-62/edition/docs/guide/b62)

Source for the [RaspiAudio Open Source App Store](https://apps.raspiaudio.com/).

## Muse Radio unified firmware · B66

[Install or configure over USB](https://apps.raspiaudio.com/SerialConfig/?device=muse-s3) · [Compare editions](https://apps.raspiaudio.com/SerialConfig/?device=muse-s3#compare) · [Illustrated guide](https://github.com/RASPIAUDIO/MuseRadio-DEMO/tree/muse-b-66#readme)

**B66 playback controls.** On the playback screen, press the upper dial to mute without stopping the stream. Press the lower dial to stop live radio, then press again to rejoin the current broadcast. With LMS the lower dial pauses and resumes playback. The display shows **MUTED**, **STOPPED** or **PAUSED**.

B66 fixes distortion when Lyrion Music Server (LMS) combines both channels into mono. It also protects peaks when ReplayGain raises the level. During LMS playback, open **Settings → Audio → Diagnostics** on the radio to see the channel mode and clipping counters.

The Muse plays a short tone when the microphone opens for a hands-free Assist command or follow-up. The tone is on by default and follows the radio volume and mute setting. Switch it off under **Settings → Voice → Wake sound** on the radio or **System → Services → Hands-free voice → Wake sound** over Wi-Fi or USB. Changing the tone leaves microphone access unchanged.

Native Spotify Connect stays disabled to prevent interruptions during background reconnects. You can still play Spotify through AirPlay or a computer over USB.

Tap **✓** to cycle through available sources. USB audio appears as soon as a computer recognizes the Muse, even when playback is paused. With only a charger or battery, ✓ goes straight to Squeezelite if LMS is available. Otherwise the radio keeps playing.

If you set **Settings → Sources → Start-up source** to USB audio, the Muse starts on radio when no computer is connected. Your USB preference stays saved for the next start with a computer.

Once B66 is installed, future Wi-Fi updates require the complete orange prompt to reach the display driver. If the prompt disappears or fails to refresh, the radio postpones the update. Check again in Settings → System.

[Play on two Muse Radios (experimental)](MuseRadio/SqueezeliteEdition/b66-guide.html#multiroom) · On the playing Muse, choose **Settings → Multiroom → Share with...** and click the second Muse. Use **This / other** for the full mix or a left/right pair. Install B66 on both. Auto discovery is on by default. Turn it off on shared networks.

[Pair Sendspin with Music Assistant](MuseRadio/SqueezeliteEdition/b66-guide.html#sendspin-pairing) · When Music Assistant asks for a pairing code, read the six digits on the Muse. The radio keeps playing while you pair.

[B66 guide and diagnostics](MuseRadio/SqueezeliteEdition/b66-guide.html) · Lower the volume before changing Audio → Amp mode. After changing modes, turn the Muse OFF with the rear ON/OFF switch, wait 5 seconds, then turn it back ON.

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
