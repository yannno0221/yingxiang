import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 安装器回归防线：
 * 1. 进程检测必须按镜像名精确匹配，不能再用 electron-builder 默认的
 *    「可执行路径以 $INSTDIR 开头」判定——装到盘符根目录时会把整盘进程都当成应象。
 * 2. 每机安装 + 应用自身保持 asInvoker：安装器负责提权，画布不被强制管理员运行。
 * 3. appId 保持历史值，避免与已安装版本的身份断开。
 */
const root = process.cwd();
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const includeScript = fs.readFileSync(path.join(root, 'desktop/installer-rebrand.nsh'), 'utf8');

describe('Windows installer process guard', () => {
  it('uses an exact image-name check instead of the $INSTDIR prefix heuristic', () => {
    expect(includeScript).toContain('!macro customCheckAppRunning');
    expect(includeScript).toContain('taskkill');
    expect(includeScript).toContain('${APP_EXECUTABLE_FILENAME}');
    // 前缀匹配正是「应象 无法关闭」误报的来源，不允许再出现
    expect(includeScript).not.toContain('StartsWith');
    expect(includeScript).not.toContain('Get-CimInstance');
  });

  it('keeps the machine-wide installer elevated while the app itself stays asInvoker', () => {
    expect(packageJson.build.nsis.perMachine).toBe(true);
    expect(packageJson.build.nsis.oneClick).toBe(false);
    expect(packageJson.build.nsis.allowToChangeInstallationDirectory).toBe(true);
    expect(packageJson.build.win.requestedExecutionLevel).toBe('asInvoker');
    expect(packageJson.build.executableName).toBe('Yingxiang');
  });

  it('keeps the historical app identity so upgrades stay on the same uninstall record', () => {
    expect(packageJson.build.appId).toBe('com.ai.infinitecanvas.desktop');
    expect(packageJson.build.nsis.deleteAppDataOnUninstall).toBe(false);
  });
});
