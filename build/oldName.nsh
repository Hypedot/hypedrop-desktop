; Until version 1.8.3 the app, its program file and its folder had another name. This is the only installer file
; that still knows it. It can be deleted together with src/main/oldName.ts.
!define OLD_EXECUTABLE "HypeDrop.exe"
; Versions up to 1.5 were in Programs\hypedrop-desktop, later ones in Programs\HypeDrop.
; The new version goes into a folder with the new name, next to where the old one was.
!macro leaveOldFolder
  !insertmacro renameFolder "\hypedrop-desktop" 17
  !insertmacro renameFolder "\HypeDrop" 9
!macroend

!macro renameFolder NAME LENGTH
  StrCpy $R0 $INSTDIR "" -${LENGTH}
  ${if} $R0 == "${NAME}"
    StrCpy $INSTDIR $INSTDIR -${LENGTH}
    StrCpy $INSTDIR "$INSTDIR\${APP_FILENAME}"
  ${endIf}
!macroend

; The old version's own uninstaller closes it without a question, so ask here unless it is an update.
!macro askToCloseOldApp
  ${ifNot} ${isUpdated}
    !insertmacro FIND_PROCESS "${OLD_EXECUTABLE}" $R0
    ${if} $R0 == 0
      MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "$(appRunning)" /SD IDOK IDOK closeOldApp
      Quit
      closeOldApp:
    ${endIf}
  ${endIf}
!macroend
