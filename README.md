# Sona 0.4.0 · Windows x64

[Download SonaSetup.exe](https://github.com/imdavidj13-droid/Soundenhancer/releases/latest/download/SonaSetup.exe) · [Source and credits](NOTICE.md)

Sona combines its five-skin desktop controller with FxSound's DfxDsp and AudioPassthru libraries. This independent fork uses the FxSound virtual playback device.

## Getting started

1. Quit any running copy of Sona or FxSound from the tray.
2. Run the unsigned installer. Setup checks for the FxSound device. If missing, it downloads the signed x64 driver from FxSound and verifies its files before installation. Allow the Windows administrator prompt and restart if requested. Sona starts automatically and remembers your last power setting. Use the main power switch to return to ordinary playback or resume enhancement.
3. Sona follows a newly available stereo output. Use the output selector to override it. Apps should play through the Windows default device. Exclusive streams and apps pinned to physical outputs may bypass the effects. Select Music or Voice and toggle Enhance playback to compare at low volume.
4. Drag the header to move the frameless window. Use Hide to tray to keep processing in the background. Choose from 18 profiles or use Save as to store a custom mix. Select a saved profile and choose Manage to replace or delete it. Right-click for startup options and **Quit Sona**. Quit stops the engine and restores ordinary playback. The next launch follows your saved power setting.

If audio is interrupted, choose your physical device in Windows Sound. Do not run two controllers on the same virtual output. Removing Sona leaves the shared playback driver installed. You can remove that device in Device Manager if no other software uses it.

## Building

Use Windows x64, Visual Studio with MSVC v145 and the Windows SDK, and Node 22. From the repository root run `native\\compile.cmd`, `npm install`, then `npm run dist`. The installer is written to dist/SonaSetup.exe. See the Windows workflow for the build environment. Source for each release is available alongside the binary under the GNU AGPL v3. The driver is downloaded separately from [FxSound's pinned driver package](https://github.com/fxsound2/fxsound-app/tree/576eb5d38895af236d7cc6e7fc8fd3f79a3be012/Installer/Drivers/Version14/win10/x64).
