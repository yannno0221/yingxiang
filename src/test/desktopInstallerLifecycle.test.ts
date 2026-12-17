// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { isPathInside, compareVersions, buildInstallerArguments, assertTemporaryInstallRoot, APP_EXECUTABLE, APP_UNINSTALLER } = require('../../desktop/installer-lifecycle-test.cjs') as {
  isPathInside: (parentPath: string, candidatePath: string) => boolean;
  compareVersions: (left: string, right: string) => number;
  buildInstallerArguments: (installDirectory: string) => string[];
  assertTemporaryInstallRoot: (tempDirectory: string, lifecycleRoot: string, installDirectory: string) => void;
  APP_EXECUTABLE: string;
  APP_UNINSTALLER: string;
};

const packageConfig = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));

describe('desktop installer lifecycle safeguards', () => {
  it('uses a machine-wide installer while preserving per-user app data on uninstall', () => {
    expect(packageConfig.build.nsis.perMachine).toBe(true);
    expect(packageConfig.build.nsis.deleteAppDataOnUninstall).toBe(false);
  });

  it('elevates only the machine-wide installer while keeping the app unelevated', () => {
    expect(packageConfig.build.appId).toBe('com.ai.infinitecanvas.desktop');
    expect(packageConfig.build.nsis.perMachine).toBe(true);
    expect(packageConfig.build.win.requestedExecutionLevel).toBe('asInvoker');
    expect(packageConfig.build.nsis.deleteAppDataOnUninstall).toBe(false);
  });

  it('uses the executable filename consistently for the app and NSIS uninstaller', () => {
    expect(APP_EXECUTABLE).toBe('Yingxiang.exe');
    expect(APP_UNINSTALLER).toBe('Uninstall Yingxiang.exe');
  });

  it('does not forcibly disable certificate signing', () => {
    expect(packageConfig.build.win.signExecutable).not.toBe(false);
  });

  it('only accepts a unique install child beneath the operating system temp directory', () => {
    const tempDirectory = path.resolve(os.tmpdir());
    const lifecycleRoot = path.join(tempDirectory, 'ai-canvas-installer-lifecycle-test');
    const installDirectory = path.join(lifecycleRoot, 'install');

    expect(isPathInside(tempDirectory, lifecycleRoot)).toBe(true);
    expect(isPathInside(tempDirectory, tempDirectory)).toBe(false);
    expect(isPathInside(tempDirectory, path.resolve(tempDirectory, '..', 'outside'))).toBe(false);
    expect(() => assertTemporaryInstallRoot(tempDirectory, lifecycleRoot, installDirectory)).not.toThrow();
    expect(() => assertTemporaryInstallRoot(tempDirectory, path.resolve(tempDirectory, '..', 'outside'), installDirectory)).toThrow();
    expect(() => assertTemporaryInstallRoot(tempDirectory, path.join(tempDirectory, 'unsafe-root'), path.join(tempDirectory, 'unsafe-root', 'install'))).toThrow();
  });

  it('orders versions and builds silent NSIS args with the install path last', () => {
    expect(compareVersions('1.0.1', '1.0.0')).toBe(1);
    expect(compareVersions('1.2.0', '1.10.0')).toBe(-1);
    expect(compareVersions('2.0.0', '2.0.0')).toBe(0);
    expect(() => compareVersions('latest', '1.0.0')).toThrow();
    const installDirectory = path.join(os.tmpdir(), 'AI Canvas QA', 'install');
    expect(buildInstallerArguments(installDirectory)).toEqual(['/S', `/D=${installDirectory}`]);
  });

  it('prunes older GitHub releases and version tags after publishing the latest release', () => {
    const workflow = fs.readFileSync(path.resolve(process.cwd(), '.github/workflows/release.yml'), 'utf8');
    expect(workflow).toContain('Prune older GitHub releases and version tags');
    expect(workflow).toContain('$rel.tag_name -ne $env:CURRENT_TAG');
    expect(workflow).toContain('/git/refs/tags/$encodedTag');
  });
});
