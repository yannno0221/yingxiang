import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { TextNode } from '../components/canvas/TextNode';
import { ToastProvider } from '../components/common/Toast';
import { useCanvasStore, TEXT_REVERSE_DEFAULT_PROMPT } from '../store/canvasStore';
import { useSettingsStore } from '../store/settingsStore';
import { AIService } from '../services/api';

describe('TextNode blank box and floating composer', () => {
  beforeEach(() => {
    useSettingsStore.setState({
      textModel: 'gpt-4o',
      availableTextModels: ['gpt-4o', 'qwen-vl-max'],
      modelProviders: [{ id: 'text-provider', category: 'text', name: 'test', baseUrl: 'https://api.example.test/v1', apiKey: 'test', protocol: 'openai-compatible', enabled: true, models: [{ id: 'gpt-4o' }, { id: 'qwen-vl-max' }], enabledModelIds: ['gpt-4o', 'qwen-vl-max'] }],
      textModelApiKey: '',
      agentApiKey: '',
    });
    useCanvasStore.setState({ nodes: [], edges: [], selectedNodeId: null, selectedNodeIds: [] });
  });

  const renderTextNode = (nodeId: string, selected: boolean) => {
    const node = useCanvasStore.getState().nodes.find((n) => n.id === nodeId)!;
    return render(
      <ToastProvider>
        <ReactFlowProvider>
          <TextNode id={nodeId} data={node.data} selected={selected} />
        </ReactFlowProvider>
      </ToastProvider>
    );
  };

  it('renders a clean blank box when created standalone and unselected', () => {
    const id = useCanvasStore.getState().addTextNode({ x: 0, y: 0 });
    const { container } = renderTextNode(id, false);
    expect(screen.getByText('文本节点 1')).toBeTruthy();
    expect(container.querySelector('.node-header-pill')).toBeTruthy();
    expect(screen.getByTestId('text-node-body')).toBeTruthy();
    expect(document.querySelector('[data-testid="text-node-composer"]')).toBeNull();
  });

  it('opens the composer with bottom-left model chip and bottom-right generate button, and writes direct prompt into the box after run', () => {
    const id = useCanvasStore.getState().addTextNode({ x: 0, y: 0 });
    const view = renderTextNode(id, true);

    expect(screen.getByTestId('text-node-composer')).toBeTruthy();
    const textarea = screen.getByLabelText('文本提示词') as HTMLTextAreaElement;
    expect(textarea.value).toBe('');

    const modelChip = screen.getByRole('button', { name: /模型：gpt-4o/ });
    expect(modelChip).toBeTruthy();
    fireEvent.click(modelChip);
    const modelOptions = screen.getAllByRole('option');
    expect(modelOptions.every((el) => el.className.includes('node-param-option--row'))).toBe(true);

    fireEvent.change(textarea, { target: { value: '一只穿宇航服的柴犬站在月球表面' } });
    fireEvent.click(screen.getByTestId('text-node-run'));

    const updated = useCanvasStore.getState().nodes.find((n) => n.id === id)!;
    expect(updated.data.hasRun).toBe(true);
    expect(updated.data.extractedPrompt).toBe('一只穿宇航服的柴犬站在月球表面');

    view.rerender(
      <ToastProvider>
        <ReactFlowProvider>
          <TextNode id={id} data={updated.data} selected />
        </ReactFlowProvider>
      </ToastProvider>
    );
    expect(screen.getByTestId('text-node-body').textContent).toContain('一只穿宇航服的柴犬站在月球表面');
  });

  it('pre-fills default reverse instruction when derived from image and populates box after run', async () => {
    const spy = vi.spyOn(AIService, 'reversePromptFromImage').mockResolvedValue({
      prompt: 'cinematic portrait in rain, 8k',
      promptZh: '雨中电影感人像，8K',
      analysis: 'test',
      suggestedPrompts: ['cinematic portrait in rain, 8k'],
    });

    try {
      const imgId = useCanvasStore.getState().addNode({
        x: 0,
        y: 0,
        resultImageUrl: 'https://example.com/photo.png',
      });
      const textId = useCanvasStore.getState().addTextNode({
        x: 500,
        y: 0,
        parentId: imgId,
      });

      const view = renderTextNode(textId, true);
      const textarea = screen.getByLabelText('文本提示词') as HTMLTextAreaElement;
      expect(textarea.value).toBe(TEXT_REVERSE_DEFAULT_PROMPT);

      fireEvent.click(screen.getByTestId('text-node-run'));

      await waitFor(() => {
        const updated = useCanvasStore.getState().nodes.find((n) => n.id === textId);
        expect(updated?.data.hasRun).toBe(true);
        expect(updated?.data.extractedPrompt).toBe('cinematic portrait in rain, 8k');
      });

      const updated = useCanvasStore.getState().nodes.find((n) => n.id === textId)!;
      view.rerender(
        <ToastProvider>
          <ReactFlowProvider>
            <TextNode id={textId} data={updated.data} selected />
          </ReactFlowProvider>
        </ToastProvider>
      );
      expect(screen.getByTestId('text-node-body').textContent).toContain('cinematic portrait in rain, 8k');
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });
});
