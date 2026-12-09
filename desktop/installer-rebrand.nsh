; 应象安装器定制脚本
;
; customCheckAppRunning
; electron-builder 默认按可执行文件路径的 $INSTDIR 前缀枚举进程。若安装目录设置过宽，
; 可能把同一路径前缀下的其它进程误认作应象。此风险并不能单独证明此前嵌套路径报错的具体原因。
; 这里只按产品镜像名检查/关闭进程，避免目录前缀误判。
!macro customCheckAppRunning
  DetailPrint "Closing running Yingxiang processes before install..."
  nsExec::Exec '"$SYSDIR\taskkill.exe" /F /T /IM "${APP_EXECUTABLE_FILENAME}"'
  Pop $0
  ; 1.5.x 及更早版本的可执行文件名等于产品名（应象.exe）
  nsExec::Exec '"$SYSDIR\taskkill.exe" /F /T /IM "${PRODUCT_NAME}.exe"'
  Pop $0
  ; 更早的英文内测名
  nsExec::Exec '"$SYSDIR\taskkill.exe" /F /T /IM "AI Infinite Canvas.exe"'
  Pop $0
  Sleep 600
!macroend

; 安装完成后清掉改名前的旧快捷方式，并刷新 Windows 图标缓存，避免升级沿用旧版本缓存图标。
!macro customInstall
  Delete "$SMPROGRAMS\AI Infinite Canvas.lnk"
  Delete "$DESKTOP\AI Infinite Canvas.lnk"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0x0000, i 0, i 0)'
  nsExec::Exec '"$WINDIR\System32\ie4uinit.exe" -show'
  Pop $0
  nsExec::Exec '"$WINDIR\System32\ie4uinit.exe" -ClearIconCache'
  Pop $0
!macroend
