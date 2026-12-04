; Installateur Windows de Mealio (NSIS). Fabriqué par scripts/faire-installateurs.sh.
; Installation pour l'utilisateur courant, sans droits administrateur.
Unicode true
!include "MUI2.nsh"

Name "Mealio"
OutFile "${SORTIE}"
InstallDir "$LOCALAPPDATA\Programs\Mealio"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "Mealio"

!define MUI_ICON "${ICONE}"
!define MUI_UNICON "${ICONE}"
!define MUI_WELCOMEPAGE_TITLE "Installer Mealio"
!define MUI_WELCOMEPAGE_TEXT "Mealio compose ton menu de la semaine à partir des recettes HelloFresh, sous ton budget, et te donne ta liste de courses.$\r$\n$\r$\nTout reste sur ton ordinateur. Une icône Mealio sera ajoutée sur ton bureau."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Ouvrir Mealio maintenant"
!define MUI_FINISHPAGE_RUN_FUNCTION Lancer
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "French"

!define LANCER '-NoProfile -ExecutionPolicy Bypass -WindowStyle Minimized -File "$INSTDIR\lancer.ps1"'
!define CLE "Software\Microsoft\Windows\CurrentVersion\Uninstall\Mealio"

Section "Mealio"
  ; Mise à jour : arrêter Mealio s'il tourne (Windows bloque les fichiers utilisés).
  IfFileExists "$INSTDIR\arreter.ps1" 0 +2
    nsExec::Exec 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\arreter.ps1"'
  RMDir /r "$INSTDIR\site"
  SetOutPath "$INSTDIR"
  File /r "${CONTENU}\*"
  WriteUninstaller "$INSTDIR\Desinstaller Mealio.exe"

  CreateShortcut "$DESKTOP\Mealio.lnk" "powershell.exe" '${LANCER}' "$INSTDIR\icone.ico"
  CreateDirectory "$SMPROGRAMS\Mealio"
  CreateShortcut "$SMPROGRAMS\Mealio\Mealio.lnk" "powershell.exe" '${LANCER}' "$INSTDIR\icone.ico"

  ; Mise à jour automatique des recettes et des prix chaque dimanche à 19 h.
  nsExec::Exec 'schtasks /Create /F /SC WEEKLY /D SUN /ST 19:00 /TN "Mealio - recettes de la semaine" /TR "\"$INSTDIR\mise-a-jour.cmd\""'

  ; Entrée dans « Applications installées ».
  WriteRegStr HKCU "${CLE}" "DisplayName" "Mealio"
  WriteRegStr HKCU "${CLE}" "DisplayIcon" "$INSTDIR\icone.ico"
  WriteRegStr HKCU "${CLE}" "Publisher" "KylianLvr"
  WriteRegStr HKCU "${CLE}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${CLE}" "UninstallString" '"$INSTDIR\Desinstaller Mealio.exe"'
  WriteRegDWORD HKCU "${CLE}" "NoModify" 1
  WriteRegDWORD HKCU "${CLE}" "NoRepair" 1
SectionEnd

Function Lancer
  Exec 'powershell.exe ${LANCER}'
FunctionEnd

Section "Uninstall"
  nsExec::Exec 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\arreter.ps1"'
  nsExec::Exec 'schtasks /Delete /F /TN "Mealio - recettes de la semaine"'
  Delete "$DESKTOP\Mealio.lnk"
  RMDir /r "$SMPROGRAMS\Mealio"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${CLE}"
  ; Les données (menus, placard) restent dans %LOCALAPPDATA%\Mealio : rien n'est perdu en cas de réinstallation.
SectionEnd
