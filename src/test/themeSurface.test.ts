import { describe, expect, it } from 'vitest';
import fs from 'fs';

describe('dual theme semantic surface system', () => {
  it('keeps light wallpaper tokens after the dark fallback block', () => {
    const tokens = fs.readFileSync('src/tokens.css', 'utf8');
    expect(tokens.indexOf('[data-theme="light"]')).toBeLessThan(tokens.indexOf('[data-theme="dark"]'));
    expect(tokens).toContain('--wallpaper-dot: oklch(42% 0.016 250 / 0.13);');
  });

  it('uses shared semantic surfaces for sidecar, node toolbar and smart guides', () => {
    const styles = fs.readFileSync('src/index.css', 'utf8');
    const toolbar = fs.readFileSync('src/components/canvas/ContextToolbar.tsx', 'utf8');
    const guides = fs.readFileSync('src/components/canvas/SmartGuideOverlay.tsx', 'utf8');
    expect(styles).toContain('.studio-sidecar');
    expect(styles).toContain('.studio-node-toolbar');
    expect(toolbar).toContain('studio-node-toolbar');
    expect(guides).toContain('var(--color-guide-surface)');
    expect(guides).not.toContain('#1e1b4b');
  });

  it('defines a light-theme contrast surface for selected nodes', () => {
    const tokens = fs.readFileSync('src/tokens.css', 'utf8');
    const styles = fs.readFileSync('src/index.css', 'utf8');
    const imageNode = fs.readFileSync('src/components/canvas/ImageNode.tsx', 'utf8');
    expect(tokens).toContain('--color-selection-surface');
    expect(tokens).toContain('[data-theme="light"]');
    expect(styles).toContain('.studio-node--selected');
    expect(imageNode).toContain('studio-node--selected');
    expect(fs.readFileSync('src/components/canvas/TextNode.tsx', 'utf8')).toContain('studio-node--selected');
    expect(fs.readFileSync('src/components/canvas/StickyNoteNode.tsx', 'utf8')).toContain('studio-node--selected');
    expect(fs.readFileSync('src/components/canvas/SketchNode.tsx', 'utf8')).toContain('studio-node--selected');
  });

  it('uses a compact solid surface for node composers and upward parameter pickers', () => {
    const styles = fs.readFileSync('src/index.css', 'utf8');
    const imageNode = fs.readFileSync('src/components/canvas/ImageNode.tsx', 'utf8');
    const textNode = fs.readFileSync('src/components/canvas/TextNode.tsx', 'utf8');
    expect(styles).toContain('.node-header-pill');
    expect(styles).toContain('.node-param-popover');
    expect(styles).toContain('bottom: calc(100% + 6px)');
    expect(styles).toContain('.node-param-option.is-selected');
    expect(styles).toContain('.node-text-body { min-height: 132px; }');
    expect(imageNode).toContain('data-testid="node-composer"');
    expect(imageNode).toContain('node-composer__prompt');
    expect(imageNode).not.toContain('backdrop-blur-xl');
    expect(textNode).not.toContain('backdrop-blur');
    expect(textNode).not.toContain('text-node-primary-action');
  });

  it('keeps the assistant composer and dock resize affordance on semantic surfaces', () => {
    const styles = fs.readFileSync('src/index.css', 'utf8');
    const sidecar = fs.readFileSync('src/components/sidecar/AgentSidecar.tsx', 'utf8');
    expect(styles).toContain('.studio-assistant-composer');
    expect(styles).toContain('background-color: transparent !important');
    expect(styles).toContain('textarea:not(.studio-assistant-composer__textarea)');
    expect(styles).toContain('.studio-sidecar__dock-resize-hitbox');
    expect(sidecar).toContain('studio-sidecar__dock-resize-hitbox');
  });
});
