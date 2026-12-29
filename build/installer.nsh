!define MUI_TEXTCOLOR F1F5F9

Function .onInstSuccess
  ExecShell "open" "$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" '-NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process \"$INSTDIR\HypeDrop.exe\""' SW_HIDE
FunctionEnd
