; Until version 1.8.3 the app, its program file and its folder had another name. This is the only installer file
; that still knows it. It can be deleted together with src/main/oldName.ts.
!define OLD_EXECUTABLE "HypeDrop.exe"
!define OLD_FOLDER "\hypedrop-desktop"
!define OLD_FOLDER_LENGTH 17

; The new version goes into a folder with the new name, next to where the old one was.
!macro leaveOldFolder
  StrCpy $R0 $INSTDIR "" -${OLD_FOLDER_LENGTH}
  ${if} $R0 == "${OLD_FOLDER}"
    StrCpy $INSTDIR $INSTDIR -${OLD_FOLDER_LENGTH}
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
