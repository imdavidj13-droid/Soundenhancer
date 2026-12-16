# Sona 0.3.0 · Windows x64

[Download SonaSetup.exe](https://github.com/imdavidj13-droid/Soundenhancer/releases/latest/download/SonaSetup.exe) · [Source and credits](NOTICE.md)

Sona combines its five-skin desktop controller with FxSound's DfxDsp and AudioPassthru libraries. This independent fork uses the FxSound virtual playback device. It does not use Equalizer APO.

## Getting started

1. If upgrading from Sona 0.2, use **Disconnect** in the old app first, then **Quit Sona** from the notification area. This releases the previous Equalizer APO profile. Exit FxSound if it is running.
2. Run the unsigned installer. Choose **Connect**. If Windows has no active FxSound Audio Enhancer device, Sona offers to fetch the x64 driver directly from FxSound. Internet and Windows administrator approval are required for that step. Sona checks the three files against the SHA-256 hashes in native/device.cpp. Windows validates the driver during installation.
3. Choose your real headphones or speakers in Sona. Apps should play through the Windows default device. Exclusive streams and apps pinned to physical outputs may bypass the effects. Select Music or Voice and toggle Enhance playback to compare at low volume.
4. Close or minimise to keep processing in the tray. Right-click for startup options and **Quit Sona**. Disconnect stops routing and disables automatic reconnection. Quit stops the engine but remembers your connection preference.

If audio is interrupted, choose your physical device in Windows Sound. Do not run two controllers on the same virtual output. Removing Sona leaves the shared playback driver installed. You can remove that device in Device Manager if no other software uses it.

## Building

Use Windows x64, Visual Studio with MSVC v143 and the Windows SDK, and Node 22. From the repository root run `native\\compile.cmd`, `npm install`, then `npm run dist`. The installer is written to dist/SonaSetup.exe. See the Windows workflow for the build environment. Source for each release is available alongside the binary under the GNU AGPL v3. The driver is downloaded separately from [FxSound's pinned driver package](https://github.com/fxsound2/fxsound-app/tree/576eb5d38895af236d7cc6e7fc8fd3f79a3be012/Installer/Drivers/Version14/win10/x64).
