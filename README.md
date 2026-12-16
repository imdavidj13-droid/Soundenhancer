# Sona Sound Studio

A portable Windows x64 controller for [Equalizer APO](https://sourceforge.net/projects/equalizerapo/). Sona writes a playback profile. Equalizer APO processes the sound, including when Sona is closed.

## First use

1. Install Equalizer APO in its default location under Program Files. In Device Selector or Configurator select the **playback** devices you want to enhance. Restart Windows if prompted.
2. Download Sona-Windows-x64 from a successful [Windows build](https://github.com/imdavidj13-droid/Soundenhancer/actions/workflows/windows.yml), extract the ZIP and open Sona.exe.
3. Start music at a low volume. Click **Connect** to back up config.txt and append a post-mix include. Choose Music or Voice and toggle Enhance playback to hear the difference. A saved profile confirms file access only. If nothing changes, check the selected Windows output, device installation and Windows audio enhancements.
4. Drag EQ points or edit the gain below each band. The arrow buttons cycle through skins. Balanced resets all gains and effects. Boost can clip loud signals. Sona reserves some headroom for EQ, stereo widening and tone controls but has no peak limiter.

## Scope and removal

The profile applies to all configured playback outputs that use the Windows effects chain. Exclusive WASAPI, ASIO and devices that bypass effects may be unaffected. Existing APO filters remain in the chain. Use a standard writable Equalizer APO config folder. Custom install paths are not supported in this version.

**Disconnect** removes Sona's include. It leaves the inactive SonaStudio.txt and dated config.txt.before-sona backup in the config folder. Restore a backup manually only if you want to revert later edits as well. Close Sona before editing files manually.

## Build

On Windows with Node 22 run `npm install`, then `npm run dist`. The unsigned portable executable is written to `dist/Sona.exe`.
