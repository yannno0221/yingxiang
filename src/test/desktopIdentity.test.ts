// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { PRODUCT_NAME, LEGACY_PRODUCT_NAME, resolveUserDataDirectory } = require('../../desktop/identity.cjs') as {
  PRODUCT_NAME: string;
  LEGACY_PRODUCT_NAME: string;
  resolveUserDataDirectory: (appDataDirectory: string) => string;
};
const packageConfig = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));

describe('應象 desktop identity', () => {
  it('uses the new product name while preserving the stable application id', () => {
    expect(PRODUCT_NAME).toBe('应象');
    expect(LEGACY_PRODUCT_NAME).toBe('AI Infinite Canvas');
    expect(packageConfig.build.productName).toBe(PRODUCT_NAME);
    expect(packageConfig.build.executableName).toBe('Yingxiang');
    expect(packageConfig.build.appId).toBe('com.ai.infinitecanvas.desktop');
    expect(packageConfig.build.nsis.shortcutName).toBe(PRODUCT_NAME);
  });

  it('keeps the old per-user data directory to prevent apparent data loss after upgrade', () => {
    expect(resolveUserDataDirectory('C:\\Users\\Alice\\AppData\\Roaming')).toBe(path.join('C:\\Users\\Alice\\AppData\\Roaming', LEGACY_PRODUCT_NAME));
  });
  it('removes old-name shortcuts during rebrand upgrade', () => {
    expect(packageConfig.build.nsis.include).toBe('desktop/installer-rebrand.nsh');
    const installerScript = fs.readFileSync(path.resolve(process.cwd(), packageConfig.build.nsis.include), 'utf8');
    expect(installerScript).toContain('AI Infinite Canvas.lnk');
  });

  it('keeps multi-resolution desktop icon frames with safe outer margin', () => {
    const rootIco = fs.readFileSync(path.resolve(process.cwd(), 'icon.ico'));
    const publicIco = fs.readFileSync(path.resolve(process.cwd(), 'public', 'icon.ico'));
    expect(rootIco.equals(publicIco)).toBe(true);

    const frameCount = rootIco.readUInt16LE(4);
    expect(frameCount).toBe(8);
    const frameSizes = Array.from({ length: frameCount }, (_, idx) => rootIco.readUInt8(6 + idx * 16) || 256);
    expect(frameSizes).toEqual([16, 24, 32, 48, 64, 96, 128, 256]);

    const iconGenerator = fs.readFileSync(path.resolve(process.cwd(), 'desktop', 'create-icon.mjs'), 'utf8');
    expect(iconGenerator).toContain('const bgMargin = size * 0.025;');
  });
});
