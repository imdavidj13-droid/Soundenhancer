# Sona Sound Studio

An installable Windows x64 controller for [Equalizer APO](https://sourceforge.net/projects/equalizerapo/). Sona writes a playback profile. Equalizer APO processes the sound, including when Sona is closed.

## First use

1. Install Equalizer APO in its default location under Program Files. In Device Selector or Configurator select the **playback** devices you want to enhance. Restart Windows if prompted.
2. [Download SonaSetup.exe](https://github.com/imdavidj13-droid/Soundenhancer/releases/latest/download/SonaSetup.exe). Close any older copy before opening the new version. If Sona cannot detect APO, use **Locate APO folder** to choose the installation directory containing Editor.exe and the config folder. Sona remembers your selection.
3. Start music at a low volume. Click **Connect** to back up config.txt and append a post-mix include. Choose Music or Voice and toggle Enhance playback to hear the difference. A saved profile confirms file access only. If nothing changes, check the selected Windows output, device installation and Windows audio enhancements.
4. Drag EQ points or edit the gain below each band. The arrow buttons cycle through skins. Balanced resets all gains and effects. Boost can clip loud signals. Sona reserves some headroom for EQ, stereo widening and tone controls but has no peak limiter.

## Tray controls

Close or minimise to hide Sona. Click its notification area icon to restore it, or right-click for **Start with Windows** and **Quit Sona**. Starting with Windows is optional and opens in the tray. Quit stops the controller. Use **Disconnect** first if you also want to remove the saved APO effect. Uninstall via Windows Settings → Apps → Installed apps.

## Scope and removal

The profile applies to all configured playback outputs that use the Windows effects chain. Exclusive WASAPI, ASIO and devices that bypass effects may be unaffected. Existing APO filters remain in the chain. Use a standard writable Equalizer APO config folder. The saved profile path confirms where Sona wrote its settings. It does not verify sound output.

**Disconnect** removes Sona's include. It leaves the inactive SonaStudio.txt and dated config.txt.before-sona backup in the config folder. Restore a backup manually only if you want to revert later edits as well. Quit Sona from the tray before editing files manually.

## Build

On Windows with Node 22 run `npm install`, then `npm run dist`. The unsigned installer is written to `dist/SonaSetup.exe`.
