; The electron-builder 24 version of this macro asks Windows for a folder name and then reads 16 KB from that
; short text. Without an earlier installation that could end in a crash, with no message at all. It never
; used the answer either, so this is the same macro without that step.
!macro setInstallModePerUser
  StrCpy $installMode CurrentUser
  SetShellVarContext current
  ReadRegStr $perUserInstallationFolder HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
  ${if} $perUserInstallationFolder != ""
    StrCpy $INSTDIR $perUserInstallationFolder
    !insertmacro leaveOldFolder
  ${else}
    StrCpy $INSTDIR "$LocalAppData\Programs\${APP_FILENAME}"
  ${endif}
  ; /D=folder chooses another folder.
  ${StdUtils.GetParameter} $R0 "D" ""
  ${if} $R0 != ""
    StrCpy $INSTDIR $R0
  ${endif}
!macroend
