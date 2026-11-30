import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

describe('Dashboard readability surfaces', () => {
  it('gives dashboard microcopy an opaque, theme-aware surface over custom wallpapers', () => {
    const component = fs.readFileSync('src/components/dashboard/ProjectDashboard.tsx', 'utf8');
    const styles = fs.readFileSync('src/index.css', 'utf8');
    expect(component).toContain('dashboard-surface');
    expect(component).toContain('dashboard-microcopy');
    expect(styles).toContain('.dashboard-surface');
    expect(styles).toContain('backdrop-filter: blur(14px)');
    expect(styles).toContain('[data-theme="light"] .dashboard-microcopy');
  });

  it('does not rely on the old low-opacity empty-card background', () => {
    const component = fs.readFileSync('src/components/dashboard/ProjectDashboard.tsx', 'utf8');
    expect(component).not.toContain('bg-[var(--color-paper-2)]/50');
  });
});
