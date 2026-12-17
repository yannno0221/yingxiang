import React, { useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { APP_VERSION } from '../../services/appVersion';
import {
  getReleaseAnnouncement,
  markPostUpdateAnnouncementSeen,
  shouldShowPostUpdateAnnouncement,
} from '../../services/releaseAnnouncements';
import { useSettingsStore } from '../../store/settingsStore';

interface UpdateAnnouncementModalProps {
  /** Wait until splash screen completes before showing the post-update announcement. */
  ready?: boolean;
}

export const UpdateAnnouncementModal: React.FC<UpdateAnnouncementModalProps> = ({ ready = true }) => {
  const [isOpen, setIsOpen] = useState(false);
  const setSettingsOpen = useSettingsStore((s) => s.setSettingsOpen);

  useEffect(() => {
    if (!ready) return;
    if (shouldShowPostUpdateAnnouncement(APP_VERSION)) {
      setIsOpen(true);
    }
  }, [ready]);

  const dismiss = () => {
    markPostUpdateAnnouncementSeen(APP_VERSION);
    setIsOpen(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        dismiss();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  const announcement = getReleaseAnnouncement(APP_VERSION);

  const handleViewAllUpdates = () => {
    dismiss();
    setSettingsOpen(true, 'updates');
  };

  return (
    <div className="fixed inset-0 z-[60] studio-modal-scrim flex items-center justify-center p-4 select-none motion-safe:animate-fade-in motion-reduce:animate-none font-sans">
      <div
        role="dialog"
        aria-label="更新公告"
        aria-modal="true"
        data-testid="update-announcement-modal"
        className="w-full max-w-md rounded-[var(--r3)] border border-[var(--color-rule)] bg-[var(--color-paper-2)] text-[var(--color-ink)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-[var(--color-rule)] bg-[var(--color-paper-3)]/70 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--color-rule)] bg-[var(--color-paper-2)] text-[var(--color-ink)]">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-[var(--color-ink)]">更新公告</h2>
              <span
                data-testid="update-announcement-version"
                className="rounded border border-[var(--color-rule)] bg-[var(--color-paper-2)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--color-ink-2)]"
              >
                v{announcement.version}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={dismiss}
            aria-label="关闭更新公告"
            className="rounded-lg p-1.5 text-[var(--color-muted)] transition-colors hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[13px] font-medium text-[var(--color-ink)]">{announcement.title}</p>
            {announcement.date && (
              <span className="shrink-0 font-mono text-[11px] text-[var(--color-muted)]">{announcement.date}</span>
            )}
          </div>

          <ul className="space-y-2 text-[12.5px] leading-relaxed text-[var(--color-ink-2)]">
            {announcement.highlights.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-ink-2)]" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--color-rule)] bg-[var(--color-paper-3)]/50 px-5 py-3">
          <button
            type="button"
            onClick={handleViewAllUpdates}
            className="text-xs text-[var(--color-muted)] transition-colors hover:text-[var(--color-ink)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
          >
            查看全部更新记录
          </button>
          <button
            type="button"
            onClick={dismiss}
            className="studio-primary-action inline-flex min-h-8 items-center justify-center rounded-md border px-4 text-xs font-medium focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
          >
            我知道了
          </button>
        </div>
      </div>
    </div>
  );
};
