; Установщик Terminal Quest: makensis -DSRC=<папка сборки> -DOUT=<файл> setup.nsi
Unicode true
!include MUI2.nsh
!include LogicLib.nsh
!include FileFunc.nsh
!define APP "Terminal Quest"
!define VER "1.6.0-rc1"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\kz.drakkkkon.terminalquest"
Name "${APP}"
OutFile "${OUT}"
; права администратора не нужны: программа ставится для текущего пользователя
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\Terminal Quest"
InstallDirRegKey HKCU "${KEY}" "InstallLocation"
SetCompressor /SOLID lzma
ManifestDPIAware true
VIProductVersion "1.6.0.0"
VIAddVersionKey /LANG=1049 "ProductName" "${APP}"
VIAddVersionKey /LANG=1049 "FileDescription" "Установка Terminal Quest"
VIAddVersionKey /LANG=1049 "FileVersion" "${VER}"
VIAddVersionKey /LANG=1049 "LegalCopyright" "Drakkkkon"
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_ABORTWARNING
!define MUI_COMPONENTSPAGE_SMALLDESC
!define MUI_WELCOMEPAGE_TEXT "Будет установлена версия ${VER}.$\r$\n$\r$\nЕсли игра уже стоит, она обновится. Сохранения, квесты и настройки останутся на месте.$\r$\n$\r$\nЗакройте Terminal Quest и нажмите «Далее»."
!define MUI_FINISHPAGE_RUN "$INSTDIR\TerminalQuest.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Запустить Terminal Quest"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Russian"

; пока exe открыт, Windows не даёт его переписать
!macro WAITCLOSED UN
Function ${UN}WaitClosed
  again:
  IfFileExists "$INSTDIR\TerminalQuest.exe" 0 done
  ClearErrors
  FileOpen $0 "$INSTDIR\TerminalQuest.exe" a
  IfErrors 0 free
  IfSilent 0 ask
    SetErrorLevel 3
    Abort
  ask:
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Terminal Quest открыт. Закройте игру и нажмите «Повтор»." IDRETRY again
  Abort
  free:
  FileClose $0
  done:
FunctionEnd
!macroend
!insertmacro WAITCLOSED ""
!insertmacro WAITCLOSED "un."

Section "Terminal Quest" MAIN
  SectionIn RO
  Call WaitClosed
  SetOutPath "$INSTDIR"
  ; папка www принадлежит программе; данные игрока лежат отдельно
  ; чужую папку www в выбранном месте не трогаем: чистим только там, где уже стоит игра
  IfFileExists "$INSTDIR\TerminalQuest.exe" 0 +2
  RMDir /r "$INSTDIR\www"
  File /r "${SRC}\*.*"
  Delete "$INSTDIR\TerminalQuest.exe.removed"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  WriteRegStr HKCU "${KEY}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "${KEY}" "Publisher" "Drakkkkon"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\TerminalQuest.exe"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "${KEY}" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${KEY}" "EstimatedSize" "$0"
SectionEnd
Section "Ярлык в меню «Пуск»" MENU
  CreateShortCut "$SMPROGRAMS\Terminal Quest.lnk" "$INSTDIR\TerminalQuest.exe"
SectionEnd
Section "Ярлык на рабочем столе" DESK
  CreateShortCut "$DESKTOP\Terminal Quest.lnk" "$INSTDIR\TerminalQuest.exe"
SectionEnd

Section "Uninstall"
  Call un.WaitClosed
  RMDir /r "$INSTDIR\www"
  RMDir /r "$INSTDIR\runtimes"
  Delete "$INSTDIR\TerminalQuest.exe"
  Delete "$INSTDIR\TerminalQuest.exe.config"
  Delete "$INSTDIR\TerminalQuest.exe.removed"
  Delete "$INSTDIR\Microsoft.Web.WebView2.*.dll"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\Terminal Quest.lnk"
  Delete "$DESKTOP\Terminal Quest.lnk"
  DeleteRegKey HKCU "${KEY}"
  ; сохранения удаляются только после отдельного ответа, без ответа и в тихом режиме остаются
  IfFileExists "$LOCALAPPDATA\TerminalQuest\*.*" 0 kept
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Удалить также сохранения, свои квесты и настройки?$\r$\n$\r$\nВернуть их будет нельзя. Если собираетесь поставить игру снова, ответьте «Нет»." /SD IDNO IDNO kept
  RMDir /r "$LOCALAPPDATA\TerminalQuest"
  kept:
SectionEnd
