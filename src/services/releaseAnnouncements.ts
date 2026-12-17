import announcementsData from '../assets/releaseAnnouncements.json';
import { APP_VERSION } from './appVersion';

export interface ReleaseAnnouncement {
  version: string;
  date: string;
  title: string;
  highlights: string[];
}

export const LAST_SEEN_APP_VERSION_KEY = 'yingxiang:last-seen-app-version';

const announcements: ReleaseAnnouncement[] = announcementsData;

export function getAllReleaseAnnouncements(): ReleaseAnnouncement[] {
  return announcements;
}

export function getReleaseAnnouncement(version: string = APP_VERSION): ReleaseAnnouncement {
  const normalized = version.trim().replace(/^v/i, '');
  const matched = announcements.find((item) => item.version.trim() === normalized);
  if (matched) return matched;
  return {
    version: normalized || APP_VERSION,
    date: '',
    title: `已更新至 v${normalized || APP_VERSION}`,
    highlights: ['已完成版本更新，稳定性与体验进一步优化。'],
  };
}

export function shouldShowPostUpdateAnnouncement(currentVersion: string = APP_VERSION): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const lastSeen = window.localStorage.getItem(LAST_SEEN_APP_VERSION_KEY);
    if (!lastSeen || !lastSeen.trim()) return true;
    return lastSeen.trim().replace(/^v/i, '') !== currentVersion.trim().replace(/^v/i, '');
  } catch {
    return false;
  }
}

export function markPostUpdateAnnouncementSeen(version: string = APP_VERSION): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAST_SEEN_APP_VERSION_KEY, version.trim().replace(/^v/i, ''));
  } catch {
    // Ignore storage write errors in restricted environments
  }
}
