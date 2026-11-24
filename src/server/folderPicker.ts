import { spawn } from 'node:child_process';

const POWERSHELL_PICKER_SCRIPT = [
  'Add-Type -AssemblyName System.Windows.Forms',
  '$dialog = New-Object System.Windows.Forms.FolderBrowserDialog',
  "$dialog.Description = '选择图片输出文件夹'",
  '$dialog.ShowNewFolderButton = $true',
  "if ([System.IO.Directory]::Exists($env:AI_CANVAS_INITIAL_OUTPUT_DIR)) { $dialog.SelectedPath = $env:AI_CANVAS_INITIAL_OUTPUT_DIR }",
  'if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($dialog.SelectedPath))) }',
].join('; ');

export const selectWindowsDirectory = (initialDirectory = '', platform = process.platform, spawnProcess: typeof spawn = spawn): Promise<string | null> => {
  if (platform !== 'win32') {
    return Promise.reject(new Error('原生文件夹选择器目前仅支持 Windows 桌面端'));
  }

  const encodedScript = Buffer.from(POWERSHELL_PICKER_SCRIPT, 'utf16le').toString('base64');
  return new Promise((resolve, reject) => {
    const child = spawnProcess('powershell.exe', ['-NoLogo', '-NoProfile', '-STA', '-EncodedCommand', encodedScript], {
      windowsHide: true,
      env: { ...process.env, AI_CANVAS_INITIAL_OUTPUT_DIR: initialDirectory },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      callback();
    };
    const timeout = setTimeout(() => {
      child.kill();
      finish(() => reject(new Error('文件夹选择器等待超时，请重试')));
    }, 10 * 60 * 1000);

    child.stdout?.setEncoding('utf8');
    child.stderr?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => { stdout += chunk; });
    child.stderr?.on('data', (chunk: string) => { stderr += chunk; });
    child.once('error', (error) => finish(() => reject(error)));
    child.once('close', (code) => finish(() => {
      if (code !== 0) {
        reject(new Error(stderr.trim() || `文件夹选择器退出，代码 ${code}`));
        return;
      }
      const encodedPath = stdout.trim();
      resolve(encodedPath ? Buffer.from(encodedPath, 'base64').toString('utf8') : null);
    }));
  });
};

