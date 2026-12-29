!macro customHeader
!macroend

!macro customInit
  SetRegView 64
  WriteRegStr HKCU "Software\Classes\hypedrop" "" "URL:HypeDrop Protocol"
  WriteRegStr HKCU "Software\Classes\hypedrop" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\hypedrop\shell\open\command" "" "$INSTDIR\HypeDrop.exe $\"%1$\""
!macroend

!define MUI_BGCOLOR 0A0B0E
!define MUI_TEXTCOLOR F1F5F9

Function .onInstSuccess
  Exec '"$INSTDIR\HypeDrop.exe"'
FunctionEnd
