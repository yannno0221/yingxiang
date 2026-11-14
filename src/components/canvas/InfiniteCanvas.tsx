import React, { useEffect, useCallback } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  useReactFlow,
  NodeTypes,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { ImageNode } from './ImageNode';
import { ContextToolbar } from './ContextToolbar';
import { CanvasHeader } from './CanvasHeader';
import { useCanvasStore } from '../../store/canvasStore';
import { useProjectStore } from '../../store/projectStore';

const nodeTypes: NodeTypes = {
  imageNode: ImageNode as any,
};

const CanvasInner: React.FC = () => {
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const onNodesChange = useCanvasStore((s) => s.onNodesChange);
  const onEdgesChange = useCanvasStore((s) => s.onEdgesChange);
  const onConnect = useCanvasStore((s) => s.onConnect);
  const setViewport = useCanvasStore((s) => s.setViewport);
  const addNode = useCanvasStore((s) => s.addNode);
  const initCanvas = useCanvasStore((s) => s.initCanvas);

  const activeProject = useProjectStore((s) => s.activeProject);
  const flow = useReactFlow();

  // Initialize canvas from active project data
  useEffect(() => {
    if (activeProject) {
      initCanvas(
        activeProject.nodes || [],
        activeProject.edges || [],
        activeProject.viewport
      );
      if (activeProject.viewport) {
        flow.setViewport(activeProject.viewport);
      }
    }
  }, [activeProject?.id]);

  // Handle double-click on empty canvas to create a new frame
  const handlePaneClick = useCallback(() => {
    useCanvasStore.getState().setSelectedNodeId(null);
  }, []);

  const handleDoubleClick = useCallback(
    (event: React.MouseEvent) => {
      // Screen to flow coordinates
      const position = flow.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      addNode({
        x: position.x - 210, // Center the frame
        y: position.y - 100,
        prompt: '',
        title: '双击生成生图框',
      });
    },
    [flow, addNode]
  );

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      <CanvasHeader />
      <ContextToolbar />

      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onMoveEnd={(_, vp) => setViewport(vp)}
        onPaneClick={handlePaneClick}
        onDoubleClick={handleDoubleClick}
        nodeTypes={nodeTypes}
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.1}
        maxZoom={5.0}
        panOnScroll={false}
        panOnDrag={[1, 2]} // Support middle click and left click drag
        selectionOnDrag={false}
        defaultEdgeOptions={{
          type: 'smoothstep',
          animated: true,
          style: { stroke: '#6366f1', strokeWidth: 2.5 },
        }}
        className="touch-none"
      >
        {/* Subtle grid dots */}
        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1.5}
          color="rgba(255, 255, 255, 0.08)"
        />

        {/* Minimalist Floating Controls at bottom-left */}
        <div className="absolute bottom-6 left-6 z-30 flex items-center gap-2">
          <Controls
            showInteractive={false}
            className="!bg-slate-900/80 !backdrop-blur-xl !border-white/10 !rounded-2xl !overflow-hidden !shadow-2xl !p-1 [&_button]:!bg-transparent [&_button]:!border-none [&_button]:!text-slate-300 [&_button:hover]:!bg-white/10 [&_button:hover]:!text-white [&_svg]:!fill-current"
          />

          <div className="hidden lg:block w-36 h-24 rounded-2xl overflow-hidden border border-white/10 shadow-2xl bg-slate-950/80 backdrop-blur-xl">
            <MiniMap
              nodeColor="#6366f1"
              maskColor="rgba(15, 23, 42, 0.7)"
              className="!m-0 !w-full !h-full"
            />
          </div>
        </div>
      </ReactFlow>
    </div>
  );
};

export const InfiniteCanvas: React.FC = () => {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  );
};
