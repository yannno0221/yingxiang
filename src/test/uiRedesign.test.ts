import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

describe('terminal-canvas redesign fidelity', () => {
  it('keeps every existing dashboard action while adding only visual interactions', () => {
    const dashboard = fs.readFileSync('src/components/dashboard/ProjectDashboard.tsx', 'utf8');
    expect(dashboard).toContain('createProject(');
    expect(dashboard).toContain('renameProject(');
    expect(dashboard).toContain('deleteProject(');
    expect(dashboard).toContain('cloneProject(');
    expect(dashboard).toContain('setSettingsOpen(true)');
    expect(dashboard).toContain('onPointerEnter={startCardFlow}');
    expect(dashboard).toContain('onPointerMove={applyCardTilt}');
    expect(dashboard).toContain('dashboard-create-pulse');
  });

  it('matches the v5 monochrome tokens and restrained dashboard card effects', () => {
    const css = fs.readFileSync('src/index.css', 'utf8');
    expect(css).toContain('.dashboard-topbar');
    expect(css).toContain('grid-template-columns: repeat(4, minmax(0, 1fr))');
    expect(css).toContain('dashboard-grid-sweep 3.6s');
    expect(css).toContain('perspective(760px)');
    expect(css).toContain('var(--card-angle, 0deg)');
    expect(css).toContain('box-shadow: none !important');
    expect(css).toContain('border-radius: var(--r3) !important');
    expect(css).toContain('dashboard-theme-wipe 700ms');
    expect(fs.readFileSync('src/components/common/ThemeToggleButton.tsx', 'utf8')).toContain('startViewTransition(() => toggleThemeMode())');
  });

  it('preserves the right-docked history gallery and splash experience', () => {
    const gallery = fs.readFileSync('src/components/canvas/HistoryGalleryModal.tsx', 'utf8');
    const css = fs.readFileSync('src/index.css', 'utf8');
    const splash = fs.readFileSync('src/components/common/SplashScreen.tsx', 'utf8');
    expect(gallery).toContain("useState<'docked' | 'floating'>('docked')");
    expect(gallery).toContain('data-mode={panelMode}');
    expect(css).toContain('.history-gallery-panel[data-mode="docked"]');
    expect(splash).toContain('SPLASH_TOTAL_MS');
    expect(splash).toContain('onComplete');
  });
});