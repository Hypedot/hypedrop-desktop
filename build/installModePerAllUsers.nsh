; The electron-builder 24 macro for an installation for all users, plus the step that leaves the old folder.
!macro setInstallModePerAllUsers
  StrCpy $installMode all
  SetShellVarContext all
  ReadRegStr $perMachineInstallationFolder HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation
  ${if} $perMachineInstallationFolder != ""
    StrCpy $INSTDIR $perMachineInstallationFolder
    !insertmacro leaveOldFolder
  ${else}
    StrCpy $0 "$PROGRAMFILES"
    !ifdef APP_64
      ${if} ${RunningX64}
        StrCpy $0 "$PROGRAMFILES64"
      ${endIf}
    !endif
    StrCpy $INSTDIR "$0\${APP_FILENAME}"
  ${endIf}
  ; /D=folder chooses another folder.
  ${StdUtils.GetParameter} $R0 "D" ""
  ${if} $R0 != ""
    StrCpy $INSTDIR $R0
  ${endIf}
!macroend
