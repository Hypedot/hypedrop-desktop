; MUI2 reads these two defines for BOTH the installer and the uninstaller, in the same
; build pass, and uses them to paint the page background (MUI_BGCOLOR) together with the
; page/header text (MUI_TEXTCOLOR). Previously only MUI_TEXTCOLOR was set to a near-white
; value while MUI_BGCOLOR kept MUI2's default white, so the uninstaller's Welcome and
; Finish pages rendered light text on a light background: the uninstaller looked blank.
; Always define them as a matched pair so every label, button, prompt and progress caption
; stays readable against the background.
!define MUI_BGCOLOR "0B0F19"
!define MUI_TEXTCOLOR "F1F5F9"

Function .onInstSuccess
  ExecShell "open" "$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" '-NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process \"$INSTDIR\HypeDrop.exe\""' SW_HIDE
FunctionEnd
