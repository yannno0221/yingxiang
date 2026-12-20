import { describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import { render } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { SmartGuideOverlay } from '../components/canvas/SmartGuideOverlay';
import { SmartGuidesEngine } from '../services/smartGuides';
import { useCanvasStore } from '../store/canvasStore';
import { useSettingsStore } from '../store/settingsStore';

describe('Smart Guides & Edge Routing Style System', () => {
  beforeEach(() => {
    useCanvasStore.setState({
      nodes: [],
      edges: [],
      selectedNodeId: null,
      selectedNodeIds: [],
      activeGuideLines: [],
    });
    useSettingsStore.setState({
      canvasEdgeType: 'smoothstep',
      canvasEdgeAnimated: true,
      smartGuidesEnabled: true,
      snapThreshold: 8,
    });
  });

  describe('SmartGuidesEngine.calculateSnap', () => {
    const targetNode = {
      id: 'target-node-1',
      position: { x: 500, y: 300 },
      width: 400,
      height: 400,
    };

    it('returns untouched position and no guide lines when enabled is false', () => {
      const dragging = {
        id: 'drag-node',
        position: { x: 503, y: 305 },
        width: 400,
        height: 400,
      };

      const result = SmartGuidesEngine.calculateSnap(dragging, [targetNode], {
        enabled: false,
        snapThreshold: 8,
      });

      expect(result.snappedPosition).toEqual({ x: 503, y: 305 });
      expect(result.guideLines).toHaveLength(0);
    });

    it('snaps horizontal center (X-axis) when within snap threshold', () => {
      // target centerX = 500 + 400 / 2 = 700
      // dragging width = 400. CenterX would be 700 if x = 500.
      // With x = 504, diff = 4 <= 8 threshold
      const dragging = {
        id: 'drag-node',
        position: { x: 504, y: 800 },
        width: 400,
        height: 400,
      };

      const result = SmartGuidesEngine.calculateSnap(dragging, [targetNode], {
        enabled: true,
        snapThreshold: 8,
      });

      expect(result.snappedPosition.x).toBe(500); // Snapped to center match
      expect(result.guideLines.some((g) => g.type === 'vertical' && g.label === '水平居中对齐')).toBe(true);
      const vGuide = result.guideLines.find((g) => g.type === 'vertical');
      expect(vGuide?.position).toBe(700);
    });

    it('snaps vertical center (Y-axis) when within snap threshold', () => {
      // target centerY = 300 + 400 / 2 = 500
      // dragging height = 400. CenterY would be 500 if y = 300.
      // With y = 296, diff = 4 <= 8 threshold
      const dragging = {
        id: 'drag-node',
        position: { x: 100, y: 296 },
        width: 400,
        height: 400,
      };

      const result = SmartGuidesEngine.calculateSnap(dragging, [targetNode], {
        enabled: true,
        snapThreshold: 8,
      });

      expect(result.snappedPosition.y).toBe(300); // Snapped to center match
      expect(result.guideLines.some((g) => g.type === 'horizontal' && g.label === '垂直居中对齐')).toBe(true);
      const hGuide = result.guideLines.find((g) => g.type === 'horizontal');
      expect(hGuide?.position).toBe(500);
    });

    it('snaps left edge alignment when within threshold', () => {
      // target left = 500
      // dragging left = 505 (diff = 5 <= 8)
      const dragging = {
        id: 'drag-node',
        position: { x: 505, y: 900 },
        width: 300,
        height: 300,
      };

      const result = SmartGuidesEngine.calculateSnap(dragging, [targetNode], {
        enabled: true,
        snapThreshold: 8,
      });

      expect(result.snappedPosition.x).toBe(500);
      expect(result.guideLines.some((g) => g.label === '左侧对齐')).toBe(true);
    });

    it('snaps top edge alignment when within threshold', () => {
      // target top = 300
      // dragging top = 295 (diff = 5 <= 8)
      const dragging = {
        id: 'drag-node',
        position: { x: 1000, y: 295 },
        width: 300,
        height: 300,
      };

      const result = SmartGuidesEngine.calculateSnap(dragging, [targetNode], {
        enabled: true,
        snapThreshold: 8,
      });

      expect(result.snappedPosition.y).toBe(300);
      expect(result.guideLines.some((g) => g.label === '顶部对齐')).toBe(true);
    });

    it('does not snap when distance exceeds threshold', () => {
      const dragging = {
        id: 'drag-node',
        position: { x: 525, y: 325 }, // Diff 25px > 8px
        width: 400,
        height: 400,
      };

      const result = SmartGuidesEngine.calculateSnap(dragging, [targetNode], {
        enabled: true,
        snapThreshold: 8,
      });

      expect(result.snappedPosition).toEqual({ x: 525, y: 325 });
      expect(result.guideLines).toHaveLength(0);
    });

    it('respects expanded snap threshold when specified', () => {
      const dragging = {
        id: 'drag-node',
        position: { x: 512, y: 800 }, // Diff 12px > standard 8px
        width: 400,
        height: 400,
      };

      // With default 8px: no snap
      const defaultResult = SmartGuidesEngine.calculateSnap(dragging, [targetNode], {
        snapThreshold: 8,
      });
      expect(defaultResult.guideLines).toHaveLength(0);

      // With 15px threshold: snaps!
      const expandedResult = SmartGuidesEngine.calculateSnap(dragging, [targetNode], {
        snapThreshold: 15,
      });
      expect(expandedResult.snappedPosition.x).toBe(500);
      expect(expandedResult.guideLines.length).toBeGreaterThan(0);
    });

    it('ignores self and hidden target nodes', () => {
      const dragging = {
        id: 'drag-node',
        position: { x: 504, y: 304 },
        width: 400,
        height: 400,
      };

      const selfNode = {
        id: 'drag-node',
        position: { x: 500, y: 300 },
        width: 400,
        height: 400,
      };

      const hiddenNode = {
        id: 'hidden-target',
        position: { x: 500, y: 300 },
        width: 400,
        height: 400,
        hidden: true,
      };

      const result = SmartGuidesEngine.calculateSnap(dragging, [selfNode, hiddenNode], {
        enabled: true,
        snapThreshold: 8,
      });

      expect(result.guideLines).toHaveLength(0);
      expect(result.snappedPosition).toEqual({ x: 504, y: 304 });
    });
  });

  describe('Canvas Store Edge Routing & Animation Control', () => {
    it('switches edge routing type and updates existing edges and settings', () => {
      // Create two connected nodes
      const parentId = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        prompt: 'Parent concept',
      });
      const childId = useCanvasStore.getState().addNode({
        x: 500,
        y: 100,
        prompt: 'Child evolution',
        parentId,
      });

      expect(childId).toBeTruthy();
      let edges = useCanvasStore.getState().edges;
      expect(edges).toHaveLength(1);
      expect(edges[0].type).toBe('smoothstep');

      // Switch to Bezier curve
      useCanvasStore.getState().setEdgeType('bezier');
      expect(useSettingsStore.getState().canvasEdgeType).toBe('bezier');
      edges = useCanvasStore.getState().edges;
      expect(edges[0].type).toBe('bezier');

      // Switch to Straight line
      useCanvasStore.getState().setEdgeType('straight');
      expect(useSettingsStore.getState().canvasEdgeType).toBe('straight');
      edges = useCanvasStore.getState().edges;
      expect(edges[0].type).toBe('straight');

      // Switch back to smoothstep
      useCanvasStore.getState().setEdgeType('smoothstep');
      expect(useSettingsStore.getState().canvasEdgeType).toBe('smoothstep');
      edges = useCanvasStore.getState().edges;
      expect(edges[0].type).toBe('smoothstep');
    });

    it('toggles edge pulse animation for existing edges and settings', () => {
      const parentId = useCanvasStore.getState().addNode({
        x: 100,
        y: 100,
        prompt: 'Parent concept',
      });
      useCanvasStore.getState().addNode({
        x: 500,
        y: 100,
        prompt: 'Child evolution',
        parentId,
      });

      // Initially animated = true
      let edges = useCanvasStore.getState().edges;
      expect(edges[0].animated).toBe(true);

      // Disable animation
      useCanvasStore.getState().setEdgeAnimated(false);
      expect(useSettingsStore.getState().canvasEdgeAnimated).toBe(false);
      edges = useCanvasStore.getState().edges;
      expect(edges[0].animated).toBe(false);

      // Re-enable animation
      useCanvasStore.getState().setEdgeAnimated(true);
      expect(useSettingsStore.getState().canvasEdgeAnimated).toBe(true);
      edges = useCanvasStore.getState().edges;
      expect(edges[0].animated).toBe(true);
    });

    it('new connection inherits active edge type and animated setting', () => {
      // Set to bezier and non-animated
      useCanvasStore.getState().setEdgeType('bezier');
      useCanvasStore.getState().setEdgeAnimated(false);

      const n1 = useCanvasStore.getState().addNode({ x: 0, y: 0, prompt: 'Node 1' });
      const n2 = useCanvasStore.getState().addNode({ x: 300, y: 0, prompt: 'Node 2' });

      useCanvasStore.getState().onConnect({
        source: n1,
        target: n2,
        sourceHandle: 'right',
        targetHandle: 'left',
      });

      const edges = useCanvasStore.getState().edges;
      const connection = edges.find((e) => e.source === n1 && e.target === n2);
      expect(connection).toBeDefined();
      expect(connection?.type).toBe('bezier');
      expect(connection?.animated).toBe(false);
    });
  });

  describe('Canvas Store Active Guide Lines State Management', () => {
    it('sets and clears active magnetic guide lines', () => {
      expect(useCanvasStore.getState().activeGuideLines).toHaveLength(0);

      const sampleGuide = {
        id: 'guide-test-1',
        type: 'vertical' as const,
        position: 500,
        label: '水平居中对齐',
        start: 100,
        end: 600,
      };

      useCanvasStore.getState().setActiveGuideLines([sampleGuide]);
      expect(useCanvasStore.getState().activeGuideLines).toHaveLength(1);
      expect(useCanvasStore.getState().activeGuideLines[0].label).toBe('水平居中对齐');

      useCanvasStore.getState().setActiveGuideLines([]);
      expect(useCanvasStore.getState().activeGuideLines).toHaveLength(0);
    });

    it('renders thin guide lines without any alignment type text labels', () => {
      useCanvasStore.getState().setActiveGuideLines([
        { id: 'v-1', type: 'vertical', position: 400, label: '水平居中对齐', start: 50, end: 500 },
        { id: 'h-1', type: 'horizontal', position: 250, label: '顶部对齐', start: 80, end: 720 },
      ]);
      const { container } = render(
        React.createElement(ReactFlowProvider, null, React.createElement(SmartGuideOverlay))
      );
      expect(container.querySelector('text')).toBeNull();
      expect(container.textContent).not.toContain('水平居中对齐');
      expect(container.textContent).not.toContain('顶部对齐');
      const lines = Array.from(container.querySelectorAll('line'));
      expect(lines.length).toBe(4);
      expect(Number(lines[0].getAttribute('stroke-width'))).toBeLessThan(1);
    });
  });
});
