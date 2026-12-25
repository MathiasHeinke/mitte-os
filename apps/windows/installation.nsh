!macro customInit
  # Vor dem Ersetzen der bisherigen Programmdateien auch manuelle Updates erkennen.
  Var /GLOBAL mitteNeu
  ${IfNot} ${isUpdated}
  ${AndIfNot} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    StrCpy $mitteNeu "1"
  ${EndIf}
!macroend

!macro customInstall
  # Die App bestätigt die neue Symbolwahl im Profil. Die Sitzung bleibt erhalten.
  ${If} $mitteNeu == "1"
  ${AndIf} ${FileExists} "$APPDATA\${PRODUCT_FILENAME}\einstellungen.json"
    FileOpen $0 "$APPDATA\${PRODUCT_FILENAME}\symbol-auswaehlen" a
    ${IfNot} ${Errors}
      FileClose $0
    ${EndIf}
  ${EndIf}
  WriteRegStr HKCU "Software\Classes\mitte" "" "URL:Mitte"
  WriteRegStr HKCU "Software\Classes\mitte" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\mitte\DefaultIcon" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}",0'
  WriteRegStr HKCU "Software\Classes\mitte\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" -- "%1"'
!macroend

!macro customUnInstall
  ReadRegStr $0 HKCU "Software\Classes\mitte\shell\open\command" ""
  ${If} $0 == '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" -- "%1"'
    DeleteRegKey HKCU "Software\Classes\mitte"
  ${EndIf}
!macroend
