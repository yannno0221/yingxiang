import { describe, expect, it } from 'vitest';
import { resolvePreferredOutputDirectory } from '../server/outputDirectory';

describe('default image output directory', () => {
  it('uses a sanitized per-user folder on D drive for Windows', () => {
    expect(resolvePreferredOutputDirectory('win32', 'Studio:User. ', 'C:\\Users\\Studio')).toBe(
      'D:\\AI Infinite Canvas\\Studio_User\\outputs',
    );
  });

  it('uses the user pictures directory on non-Windows hosts', () => {
    expect(resolvePreferredOutputDirectory('linux', 'studio', '/home/studio')).toBe(
      '/home/studio/Pictures/AI Infinite Canvas/outputs',
    );
  });
});
