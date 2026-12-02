; 应象安装器定制脚本
;
; customCheckAppRunning
; electron-builder 默认用 PowerShell 判定「可执行文件路径以 $INSTDIR 开头」的进程都算应象。
; 当用户把画布装到盘符根目录（例如 D:\）时，$INSTDIR = "D:\"，任何从 D 盘启动的进程都会被
; 误判成应象在运行，于是出现「应象 无法关闭」的死循环，并连带占用安装目录导致卸载器写入失败。
; 这里改成只按镜像名精确结束我们自己的进程，绝不触碰其它程序。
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

; 安装完成后清掉改名前的旧快捷方式，避免桌面上出现两个应象。
!macro customInstall
  Delete "$SMPROGRAMS\AI Infinite Canvas.lnk"
  Delete "$DESKTOP\AI Infinite Canvas.lnk"
!macroend
