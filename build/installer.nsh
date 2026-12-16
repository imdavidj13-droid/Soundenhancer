!macro customInstall
  DetailPrint "Checking the FxSound Audio Enhancer playback device..."
  nsExec::ExecToStack '"$INSTDIR\resources\SonaDevice.exe" --ensure'
  Pop $0
  Pop $1
  StrCmp $0 "0" sonaDone
  StrCmp $0 "183" sonaDone
  StrCmp $0 "3010" sonaRestart
  StrCmp $0 "1223" sonaCancelled
  MessageBox MB_OK|MB_ICONEXCLAMATION "Sona installed, but playback device setup failed (code $0). Check your internet connection and run SonaSetup.exe again." /SD IDOK
  Goto sonaDone
  sonaCancelled:
  MessageBox MB_OK "Sona installed without its playback device. Run SonaSetup.exe again to allow driver installation." /SD IDOK
  Goto sonaDone
  sonaRestart:
  MessageBox MB_OK "Restart Windows to finish setting up the Sona playback device." /SD IDOK
  sonaDone:
!macroend
