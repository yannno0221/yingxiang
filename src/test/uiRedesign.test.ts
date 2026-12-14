import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

describe('terminal-canvas redesign fidelity', () => {
  it('keeps every existing dashboard action while adding only visual interactions', () => {
    const dashboard = fs.readFileSync('src/components/dashboard/ProjectDashboard.tsx', 'utf8');
    const topbar = fs.readFileSync('src/components/common/AppWindowTopbar.tsx', 'utf8');
    expect(dashboard).toContain('createProject(');
    expect(dashboard).toContain('renameProject(');
    expect(dashboard).toContain('deleteProject(');
    expect(dashboard).toContain('cloneProject(');
    expect(topbar).toContain('setSettingsOpen(true');
    expect(dashboard).toContain('onPointerEnter={startCardFlow}');
    expect(dashboard).toContain('onPointerMove={applyCardTilt}');
    expect(dashboard).toContain('dashboard-create-pulse');
  });

  it('matches the v5 monochrome tokens, thumbnail edge-flow, and smooth theme wipe', () => {
    const css = fs.readFileSync('src/index.css', 'utf8');
    const mainCjs = fs.readFileSync('desktop/main.cjs', 'utf8');
    const canvasHeader = fs.readFileSync('src/components/canvas/CanvasHeader.tsx', 'utf8');
    const sidecar = fs.readFileSync('src/components/sidecar/AgentSidecar.tsx', 'utf8');
    const imageNode = fs.readFileSync('src/components/canvas/ImageNode.tsx', 'utf8');
    expect(css).toContain('.dashboard-topbar');
    expect(css).toContain('grid-template-columns: repeat(4, minmax(0, 1fr))');
    expect(css).toContain('dashboard-grid-sweep 3.6s');
    expect(css).toContain('perspective(760px)');
    expect(css).toContain('.dashboard-project-card__thumb-wrap::before');
    expect(css).toContain('var(--card-angle, 0deg)');
    expect(css).toContain('filter: none');
    expect(css).toContain('var(--shadow-float-mid)');
    expect(css).toContain('border-radius: var(--r3) !important');
    expect(css).toContain('dashboard-theme-wipe 700ms');
    expect(fs.readFileSync('src/components/common/ThemeToggleButton.tsx', 'utf8')).toContain('flushSync');
    expect(mainCjs).toContain('frame: false');
    expect(mainCjs).not.toContain('titleBarOverlay');
    expect(fs.readFileSync('src/components/common/AppWindowTopbar.tsx', 'utf8')).toContain('desktop-window-controls');
    expect(canvasHeader).toContain('<BrandMark');
    expect(canvasHeader).not.toContain('导出海报');
    expect(canvasHeader).not.toContain('宏模板');
    expect(canvasHeader).not.toContain('新建生图框');
    expect(canvasHeader).not.toContain('>大厅<');
    expect(canvasHeader).not.toContain('{nodeCount} 节点');
    expect(sidecar).toContain('输入 @ 可引用图片节点');
    expect(imageNode).not.toContain('object-contain ${aspectStyle}');
  });

  it('preserves the right-docked history gallery and splash experience', () => {
    const gallery = fs.readFileSync('src/components/canvas/HistoryGalleryModal.tsx', 'utf8');
    const workspaceStore = fs.readFileSync('src/store/canvasWorkspaceStore.ts', 'utf8');
    const css = fs.readFileSync('src/index.css', 'utf8');
    const splash = fs.readFileSync('src/components/common/SplashScreen.tsx', 'utf8');
    expect(workspaceStore).toContain("galleryMode: 'docked'");
    expect(gallery).toContain('useCanvasWorkspaceStore');
    expect(gallery).toContain('data-mode={panelMode}');
    expect(css).toContain('backdrop-filter: blur(26px)');
    expect(splash).toContain('SPLASH_TOTAL_MS');
    expect(splash).toContain('onComplete');
  });

  it('animates canvas connect-hover perimeter glow continuously like dashboard cards', () => {
    const canvas = fs.readFileSync('src/components/canvas/InfiniteCanvas.tsx', 'utf8');
    const css = fs.readFileSync('src/index.css', 'utf8');
    expect(canvas).toContain('connectFlowRafRef');
    expect(canvas).toContain('requestAnimationFrame(tick)');
    expect(canvas).toContain('(360 * elapsed) / 2600');
    expect(canvas).toContain("nodeEl.style.setProperty('--connect-angle'");
    expect(css).toContain('.react-flow__node[data-connect-hover="true"] .studio-node--bare::after');
    expect(css).toContain('from var(--connect-angle, 0deg)');
  });

  it('preserves selected button contrast on hover, adds frosted glass to project cards, and keeps node context menu selection-free', () => {
    const css = fs.readFileSync('src/index.css', 'utf8');
    const canvas = fs.readFileSync('src/components/canvas/InfiniteCanvas.tsx', 'utf8');
    const contextMenu = fs.readFileSync('src/components/canvas/CanvasContextMenu.tsx', 'utf8');

    expect(css).toContain('.node-param-option:not(.is-selected):hover:not(:disabled)');
    expect(css).toContain('.node-param-option.is-selected:hover:not(:disabled)');
    expect(css).toContain('.dashboard-project-card');
    expect(css).toContain('backdrop-filter: blur(28px)');

    expect(canvas).toContain('if (!(selectedNodeIds.length > 1 && selectedNodeIds.includes(node.id)))');
    expect(canvas).toContain('clearSelection();');
    expect(contextMenu).toContain('studio-popover');
    expect(contextMenu).not.toContain('bg-slate-900');
  });
});
