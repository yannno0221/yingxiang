import os from 'node:os';
import path from 'node:path';

const safePathSegment = (value: string): string =>
  value.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').replace(/[. ]+$/g, '').trim() || 'user';

export const resolvePreferredOutputDirectory = (
  platform: string,
  username: string,
  homeDirectory: string,
): string => {
  if (platform === 'win32') {
    return path.win32.join('D:\\', 'AI Infinite Canvas', safePathSegment(username), 'outputs');
  }
  return path.posix.join(homeDirectory, 'Pictures', 'AI Infinite Canvas', 'outputs');
};

export const resolveWritableOutputDirectory = (
  platform = process.platform,
  username = os.userInfo().username || process.env.USERNAME || 'user',
  homeDirectory = os.homedir(),
): string => resolvePreferredOutputDirectory(platform, username, homeDirectory);
