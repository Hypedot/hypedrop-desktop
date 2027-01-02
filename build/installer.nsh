; MUI2 paints the installer and uninstaller pages with these two colors. Always define both, or the
; text turns up light on a light background.
!define MUI_BGCOLOR "050A28"
!define MUI_TEXTCOLOR "F6F8FF"

; Without this Windows stretches the installer on scaled displays, which blurs it.
ManifestDPIAware true

; Updates
; An update started by Bragbolt shows one window that looks like the app's own startup window
; (src/main/splash.html) in the same place. The app closes only when this window is on screen, and this
; window closes only when the new version is on screen, so there is never a gap.
; Nothing here may start Bragbolt a second time: a second start pushes the unfinished main window forward.

!ifndef BUILD_UNINSTALLER
  !define MUI_CUSTOMFUNCTION_GUIINIT updateWindowInit
  Var updateWindow ; "1" while the update window is in use
  Var updateScale  ; display scale in percent
  Var updateBar

  !macro updatePixels OUT VALUE
    IntOp ${OUT} ${VALUE} * $updateScale
    IntOp ${OUT} ${OUT} / 100
  !macroend
!endif

; The last place to replace a template macro before the pages are built.
!macro customWelcomePage
  !macroundef setInstallModePerUser
  !addincludedir "${BUILD_RESOURCES_DIR}"
  !include "oldName.nsh"
  !include "installModePerUser.nsh"
  !macroundef setInstallModePerAllUsers
  !include "installModePerAllUsers.nsh"
!macroend

!macro customHeader
  ; Needed by _CHECK_APP_RUNNING, which the templates leave out once customCheckAppRunning exists.
  !include "getProcessInfo.nsh"
  Var pid

  !ifndef BUILD_UNINSTALLER
    ; Tells the running app that it can close now, or quits when the app has called the update off.
    ; Whoever creates the file first decides. See src/main/updateHandover.ts.
    Function signalUpdateCancelled
      ; Successful elevation wins: never cancel after the elevated installer claimed handover.
      ${ifNot} ${FileExists} "$EXEDIR\update-handover"
        FileOpen $R9 "$EXEDIR\update-cancelled" w
        FileWrite $R9 $R8
        FileClose $R9
      ${endIf}
    FunctionEnd

    Function claimHandover
      ${if} ${FileExists} "$EXEDIR\update-cancelled"
        SetErrorLevel 0
        Quit
      ${endIf}
      System::Store S
      System::Call 'kernel32::CreateFile(t"$EXEDIR\update-handover", i0x40000000, i0, p0, i1, i0x80, p0)p.r0 ?e'
      Pop $1
      ${if} $0 P<> -1
        System::Call 'kernel32::CloseHandle(pr0)'
      ${elseIf} $1 = 80 ; ERROR_FILE_EXISTS: another installer already claimed handover
        System::Store L
        SetErrorLevel 0
        Quit
      ${else}
        ; Permission denied, sharing violation or another filesystem error: do not pretend
        ; handover was claimed. Wake the app promptly with diagnostics instead of hiding it.
        StrCpy $R8 "handover-claim-failed:$1"
        System::Store L
        Call signalUpdateCancelled
        SetErrorLevel 1
        Quit
      ${endIf}
      System::Store L
    FunctionEnd

    ; Opens the version that is still installed, for the player and not as administrator.
    ; Coming from an old version it still has the old name and folder.
    Function reopenInstalledApp
      ${if} $oldFolder != ""
      ${andIf} ${FileExists} "$oldFolder\${OLD_EXECUTABLE}"
        ${StdUtils.ExecShellAsUser} $0 "$oldFolder\${OLD_EXECUTABLE}" "open" "--update-stopped"
      ${elseIf} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
        ${StdUtils.ExecShellAsUser} $0 "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "open" "--update-stopped"
      ${endIf}
    FunctionEnd

    ; Another Windows user has the app open. Its files are in use, and it is never closed from here, so stop.
    ; Called from customInit: electron-builder leaves out customCheckAppRunning in the copy of the installer that
    ; Windows started with administrator rights.
    Function stopForOtherUser
      ; Finds the old folder, for reopenInstalledApp.
      !insertmacro setInstallModePerAllUsers
      System::Call 'kernel32::GetTickCount()i.R1'
      ${do}
        !insertmacro findProcessOfAnyUser "${APP_EXECUTABLE_FILENAME}" $R0
        ${if} $R0 != 0
          !insertmacro findProcessOfAnyUser "${OLD_EXECUTABLE}" $R0
        ${endIf}
        ${if} $R0 != 0
          Return
        ${endIf}
        ; The player's own app may still be closing. By the clock, because one search can take half a second.
        Sleep 100
        System::Call 'kernel32::GetTickCount()i.R2'
        IntOp $R2 $R2 - $R1
      ${loopUntil} $R2 > 10000
      MessageBox MB_OK|MB_ICONEXCLAMATION|MB_TOPMOST|MB_SETFOREGROUND "Bragbolt is still running for another Windows user. Ask that user to close it, then update again. Their process was not closed.$\r$\n$\r$\nYour current version opens now. If Windows asks for permission again, choose No to keep using it."
      Call reopenInstalledApp
      SetErrorLevel 1
      Quit
    FunctionEnd

    ; The old uninstaller could not finish, usually because a file is in use. It has put its files back then.
    ; This replaces the check of electron-builder 24, which ends here and leaves the player without the app.
    Function checkOldUninstaller
      ${if} ${errors}
        DetailPrint `Uninstall was not successful. Not able to launch uninstaller!`
        Return
      ${endIf}
      ${if} $R0 != 0
        MessageBox MB_OK|MB_ICONEXCLAMATION "$(uninstallFailed): $R0"
        ${if} ${isUpdated}
          Call reopenInstalledApp
        ${endIf}
        SetErrorLevel 2
        Quit
      ${endIf}
    FunctionEnd

    Function .onInstFailed
      ${if} ${isUpdated}
        MessageBox MB_OK|MB_ICONEXCLAMATION "Bragbolt update failed. If the previous version is still installed, it will be reopened. If files were already replaced, reinstall Bragbolt to recover."
        Call reopenInstalledApp
      ${endIf}
    FunctionEnd

    Function waitForOldAppToExit
      ; Prefer the initiating app's PID so another Windows user's Bragbolt session
      ; does not make this update time out. Fall back to the global search only for
      ; installers started without the app's PID file.
      ${if} ${FileExists} "$EXEDIR\update-owner-pid"
        FileOpen $R2 "$EXEDIR\update-owner-pid" r
        FileRead $R2 $R3
        FileClose $R2
        StrCpy $R1 0
        ${do}
          System::Call 'kernel32::OpenProcess(i0x100000, i0, iR3)p.r0'
          ${if} $0 == 0
            Return
          ${endIf}
          System::Call 'kernel32::WaitForSingleObject(pr0, i100)i.r4'
          System::Call 'kernel32::CloseHandle(pr0)'
          ${if} $4 = 0
            Return
          ${endIf}
          IntOp $R1 $R1 + 1
        ${loopUntil} $R1 > 100
        SetErrorLevel 1
        Quit
      ${endIf}
      StrCpy $R1 0
      ${do}
        Sleep 100
        !insertmacro FIND_PROCESS "${APP_EXECUTABLE_FILENAME}" $R0
        ${if} $R0 != 0
          !insertmacro FIND_PROCESS "${OLD_EXECUTABLE}" $R0
        ${endIf}
        ${if} $R0 != 0
          Return
        ${endIf}
        IntOp $R1 $R1 + 1
      ${loopUntil} $R1 > 100
      SetErrorLevel 1
      Quit
    FunctionEnd

    Function updateWindowInit
      ${if} $updateWindow != "1"
        Return
      ${endIf}
      System::Store S
      System::Call 'user32::GetDC(p0)p.r0'
      System::Call 'gdi32::GetDeviceCaps(pr0, i88)i.r1'
      System::Call 'user32::ReleaseDC(p0, pr0)'
      IntOp $updateScale $1 * 100
      IntOp $updateScale $updateScale / 96
      !insertmacro updatePixels $5 640
      !insertmacro updatePixels $6 400

      ; Centered on the work area, like the app's window.
      System::Call '*(i,i,i,i)p.r9'
      System::Call 'user32::SystemParametersInfo(i48, i0, pr9, i0)'
      System::Call '*$9(i.r1, i.r2, i.r3, i.r4)'
      System::Free $9
      IntOp $3 $3 - $1
      IntOp $3 $3 - $5
      IntOp $3 $3 / 2
      IntOp $3 $3 + $1
      IntOp $4 $4 - $2
      IntOp $4 $4 - $6
      IntOp $4 $4 / 2
      IntOp $4 $4 + $2

      ; No title bar, no taskbar button, in front.
      System::Call 'user32::SetWindowLong(p$HWNDPARENT, i-16, i0x82000000)'
      System::Call 'user32::SetWindowLong(p$HWNDPARENT, i-20, i0x00010088)'
      System::Call 'user32::SetWindowPos(p$HWNDPARENT, p-1, ir3, ir4, ir5, ir6, i0x30)'
      ; Rounded corners on Windows 11, ignored by older versions.
      System::Call 'dwmapi::DwmSetWindowAttribute(p$HWNDPARENT, i33, *i2, i4)'
      SetCtlColors $HWNDPARENT "" "050A28"

      ; Hide everything a normal installer page has, and let the page fill the window.
      StrCpy $0 0
      ${do}
        FindWindow $0 "" "" $HWNDPARENT $0
        ${if} $0 = 0
          ${exitDo}
        ${endIf}
        ShowWindow $0 ${SW_HIDE}
      ${loop}
      GetDlgItem $0 $HWNDPARENT 1018
      System::Call 'user32::SetWindowPos(pr0, p0, i0, i0, ir5, ir6, i0x14)'
      System::Store L
    FunctionEnd

    Function updateWindowShow
      ${if} $updateWindow != "1"
        Return
      ${endIf}
      System::Store S
      !insertmacro updatePixels $5 640
      !insertmacro updatePixels $6 400
      FindWindow $1 "#32770" "" $HWNDPARENT
      System::Call 'user32::SetWindowPos(pr1, p0, i0, i0, ir5, ir6, i0x10)'
      SetCtlColors $1 "" "050A28"
      GetDlgItem $0 $1 1006
      ShowWindow $0 ${SW_HIDE}
      GetDlgItem $0 $1 1016
      ShowWindow $0 ${SW_HIDE}
      GetDlgItem $0 $1 1027
      ShowWindow $0 ${SW_HIDE}
      GetDlgItem $0 $HWNDPARENT 1
      ShowWindow $0 ${SW_HIDE}
      GetDlgItem $0 $HWNDPARENT 2
      ShowWindow $0 ${SW_HIDE}
      GetDlgItem $0 $HWNDPARENT 3
      ShowWindow $0 ${SW_HIDE}

      ; The picture that fits this display best. Windows stretches it for a scale in between.
      InitPluginsDir
      ${if} $updateScale <= 100
        File "/oname=$PLUGINSDIR\update.bmp" "${BUILD_RESOURCES_DIR}\updateWindow-100.bmp"
      ${elseIf} $updateScale <= 125
        File "/oname=$PLUGINSDIR\update.bmp" "${BUILD_RESOURCES_DIR}\updateWindow-125.bmp"
      ${elseIf} $updateScale <= 150
        File "/oname=$PLUGINSDIR\update.bmp" "${BUILD_RESOURCES_DIR}\updateWindow-150.bmp"
      ${elseIf} $updateScale <= 175
        File "/oname=$PLUGINSDIR\update.bmp" "${BUILD_RESOURCES_DIR}\updateWindow-175.bmp"
      ${else}
        File "/oname=$PLUGINSDIR\update.bmp" "${BUILD_RESOURCES_DIR}\updateWindow-200.bmp"
      ${endIf}
      System::Call 'user32::LoadImage(p0, t"$PLUGINSDIR\update.bmp", i0, ir5, ir6, i0x10)p.r7'
      System::Call 'user32::CreateWindowEx(i0, t"STATIC", t"", i0x5400000E, i0, i0, ir5, ir6, pr1, p0, p0, p0)p.r8'
      SendMessage $8 0x172 0 $7
      System::Call 'user32::SetWindowPos(pr8, p1, i0, i0, i0, i0, i0x13)'

      ; The bar sits exactly where #bar is in splash.html.
      GetDlgItem $updateBar $1 1004
      System::Call 'uxtheme::SetWindowTheme(p$updateBar, w" ", w" ")'
      System::Call 'user32::SetWindowLong(p$updateBar, i-16, i0x54000001)'
      System::Call 'user32::SetWindowLong(p$updateBar, i-20, i0)'
      SendMessage $updateBar 0x409 0 0xFF8B7D
      SendMessage $updateBar 0x2001 0 0x4F2218
      !insertmacro updatePixels $2 40
      !insertmacro updatePixels $3 352
      !insertmacro updatePixels $4 560
      !insertmacro updatePixels $9 6
      System::Call 'user32::SetWindowPos(p$updateBar, p0, ir2, ir3, ir4, ir9, i0x30)'
      System::Store L
    FunctionEnd
  !endif
!macroend

!macro customInit
  StrCpy $updateWindow "0"
  ${if} ${isUpdated}
  ${andIfNot} ${Silent}
    ${if} $hasPerMachineInstallation == "1"
      ; Needs administrator rights, and Windows asks for those in a window of its own.
      SetSilent silent
      ; Claim only with administrator privileges: the elevated inner instance after UAC consent,
      ; or an already-elevated installer for which no inner instance is created.
      ${if} ${UAC_IsAdmin}
        Call claimHandover
        Call waitForOldAppToExit
        Call stopForOtherUser
      ${else}
        StrCpy $R5 0
        elevationRetry:
        IntOp $R5 $R5 + 1
        !insertmacro UAC_RunElevated
        StrCpy $R6 $0
        StrCpy $R7 $1
        ${if} $R6 = 0
        ${andIf} $R7 = 3
        ${andIf} $R5 < 3
          ; Non-administrator credentials were supplied; UAC plugin says retry.
          Goto elevationRetry
        ${endIf}
        ${if} $R6 = 0
        ${andIf} $R7 = 2
          ; Already running at HighIL despite the earlier IsAdmin check.
          Call claimHandover
          Call waitForOldAppToExit
          Call stopForOtherUser
          Goto elevationDone
        ${endIf}
        ${if} $R6 = 1223
          StrCpy $R8 "uac-cancelled:1223"
        ${elseIf} $R6 != 0
          StrCpy $R8 "uac-elevation-failed:$R6:$R7"
        ${elseIf} $R7 = 3
          StrCpy $R8 "uac-non-admin-credentials:$R7"
        ${else}
          StrCpy $R8 "uac-no-handover:$R6:$R7"
        ${endIf}
        Call signalUpdateCancelled
        Quit
        elevationDone:
      ${endIf}
    ${else}
      StrCpy $updateWindow "1"
    ${endIf}
  ${endIf}
!macroend

; An update goes where the app already is. Do not ask who it is for.
!macro customInstallMode
  !ifndef BUILD_UNINSTALLER
    ${if} $updateWindow == "1"
      StrCpy $isForceCurrentInstall "1"
    ${endIf}
  !endif
!macroend

!macro customPageAfterChangeDir
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW updateWindowShow
!macroend

!macro customUnInstallCheck
  Call checkOldUninstaller
!macroend

; 0 when the program runs for any Windows user. Needs administrator rights to see the others.
!macro findProcessOfAnyUser FILE RESULT
  nsExec::Exec `"$SYSDIR\cmd.exe" /c tasklist /FI "IMAGENAME eq ${FILE}" /FO csv | "$SYSDIR\find.exe" /I "${FILE}"`
  Pop ${RESULT}
!macroend

!macro customCheckAppRunning
  !ifndef BUILD_UNINSTALLER
    ${if} $updateWindow == "1"
      ; The window has been shown. Give it a moment to paint before the app closes.
      Sleep 250
      Call claimHandover
      ; Closing by itself is cleaner than being stopped, so allow a few seconds for it.
      StrCpy $R1 0
      ${do}
        Sleep 100
        !insertmacro FIND_PROCESS "${APP_EXECUTABLE_FILENAME}" $R0
        ${if} $R0 != 0
          !insertmacro FIND_PROCESS "${OLD_EXECUTABLE}" $R0
        ${endIf}
        ${if} $R0 != 0
          ${exitDo}
        ${endIf}
        IntOp $R1 $R1 + 1
      ${loopUntil} $R1 > 20
    ${endIf}
    !insertmacro askToCloseOldApp
    ${if} ${isUpdated}
    ${andIf} $hasPerMachineInstallation == "1"
      ; Checked in customInit already, see stopForOtherUser.
    ${else}
      !insertmacro _CHECK_APP_RUNNING
    ${endIf}
  !else
    !insertmacro _CHECK_APP_RUNNING
  !endif
!macroend

!macro customInstall
  !insertmacro removeOldFolder
  ${if} $updateWindow == "1"
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "--updated"
    ; Stay until the new version is on screen, 20 seconds at most.
    StrCpy $R1 0
    ${do}
      Sleep 50
      IntOp $R1 $R1 + 1
      FindWindow $R0 "Chrome_WidgetWin_1" "Bragbolt"
      System::Call 'user32::IsWindowVisible(p$R0)i.r0'
      ${if} $0 <> 0
        Sleep 250
        ${exitDo}
      ${endIf}
    ${loopUntil} $R1 > 400
    !insertmacro quitSuccess
  ${endIf}
!macroend
