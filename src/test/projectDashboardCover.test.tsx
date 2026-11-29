import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ProjectDashboard } from '../components/dashboard/ProjectDashboard';
import { ToastProvider } from '../components/common/Toast';
import { db } from '../db';
import { useProjectStore } from '../store/projectStore';

const metadata: any = {
  id: 'proj-cover-ui', name: '封面 UI 测试工程', description: 'test', thumbnailUrl: '', thumbnailSource: 'auto',
  nodeCount: 1, createdAt: 1, updatedAt: 2, viewport: { x: 0, y: 0, zoom: 1 },
};
const storedProject: any = {
  ...metadata, nodes: [{
    id: 'image-1', type: 'imageNode',
    data: { title: '湖畔日出', status: 'success', createdAt: 1, completedAt: 5, resultImageUrl: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=' },
  }], edges: [],
};

const renderDashboard = () => render(<ToastProvider><ProjectDashboard /></ToastProvider>);

describe('Project dashboard cover editor', () => {
  beforeEach(() => {
    useProjectStore.setState({
      projects: [metadata], activeProjectId: null, activeProject: null, isLoading: false,
      loadProjects: vi.fn().mockResolvedValue(undefined),
      updateProjectMeta: vi.fn().mockResolvedValue(undefined),
      resetProjectThumbnailToAuto: vi.fn().mockResolvedValue(undefined),
    } as any);
    vi.spyOn(db.projects, 'get').mockResolvedValue(storedProject);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete window.__IS_DESKTOP__;
  });

  it('lets the user select an image from the project as its manual cover', async () => {
    window.__IS_DESKTOP__ = true;
    renderDashboard();
    fireEvent.click(screen.getByRole('button', { name: '设置封面 封面 UI 测试工程' }));
    const dialog = await screen.findByRole('dialog', { name: '设置封面：封面 UI 测试工程' });
    fireEvent.click(screen.getByRole('button', { name: '选为封面：湖畔日出' }));
    await waitFor(() => expect(useProjectStore.getState().updateProjectMeta).toHaveBeenCalledWith(metadata.id, expect.objectContaining({
      thumbnailUrl: expect.stringMatching(/^web-image:\/\//), thumbnailSource: 'manual',
    })));
    const updateProjectMeta = useProjectStore.getState().updateProjectMeta as any;
    const coverUrl = updateProjectMeta.mock.calls.at(-1)?.[1].thumbnailUrl;
    expect(await db.imageAssets.get(coverUrl.replace('web-image://', ''))).toBeTruthy();
    expect(dialog).toBeTruthy();
  });

  it('lets the user upload a custom image cover', async () => {
    renderDashboard();
    fireEvent.click(screen.getByRole('button', { name: '设置封面 封面 UI 测试工程' }));
    await screen.findByRole('dialog', { name: '设置封面：封面 UI 测试工程' });
    const input = document.querySelector('input[type="file"][accept="image/*"]') as HTMLInputElement;
    const file = new File(['custom cover'], 'custom-cover.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(useProjectStore.getState().updateProjectMeta).toHaveBeenCalledWith(metadata.id, expect.objectContaining({
      thumbnailSource: 'manual',
      thumbnailUrl: expect.stringMatching(/^web-image:\/\//),
    })));
    const updateProjectMeta = useProjectStore.getState().updateProjectMeta as any;
    const coverUrl = updateProjectMeta.mock.calls.at(-1)?.[1].thumbnailUrl;
    expect(await db.imageAssets.get(coverUrl.replace('web-image://', ''))).toBeTruthy();
  });
});
