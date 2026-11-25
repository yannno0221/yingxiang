import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ProjectDashboard } from '../components/dashboard/ProjectDashboard';
import { ToastProvider } from '../components/common/Toast';
import { useProjectStore } from '../store/projectStore';

const renderDashboard = () => render(<ToastProvider><ProjectDashboard /></ToastProvider>);
const createProject = vi.fn();
const openProject = vi.fn();

const openCreateDialog = () => {
  fireEvent.click(screen.getByRole('button', { name: /新建无限画布工程/ }));
  fireEvent.change(screen.getByPlaceholderText(/例如：赛博朋克概念设计/), { target: { value: '验收临时画布' } });
  return screen.getByRole('button', { name: '创建并进入画布' });
};

describe('Project dashboard canvas creation', () => {
  beforeEach(() => {
    createProject.mockReset();
    openProject.mockReset();
    createProject.mockResolvedValue('proj-created');
    useProjectStore.setState({
      projects: [], activeProjectId: null, activeProject: null, isLoading: false,
      loadProjects: vi.fn().mockResolvedValue(undefined),
      createProject,
      openProject,
    } as any);
  });

  afterEach(() => cleanup());

  it('creates a named project and enters its canvas', async () => {
    renderDashboard();
    fireEvent.click(openCreateDialog());

    await waitFor(() => expect(createProject).toHaveBeenCalledWith('验收临时画布', ''));
    await waitFor(() => expect(openProject).toHaveBeenCalledWith('proj-created'));
    expect(await screen.findByText('新画布工程创建成功')).toBeInTheDocument();
  });

  it('shows the storage error and allows retry when project persistence fails', async () => {
    createProject.mockRejectedValueOnce(new DOMException('Quota reached', 'QuotaExceededError'));
    renderDashboard();
    fireEvent.click(openCreateDialog());

    expect(await screen.findByRole('status')).toHaveTextContent('新建画布失败：本地存储空间不足；现有工程数据未被删除。');
    expect(screen.getByRole('button', { name: '创建并进入画布' })).toBeEnabled();
    expect(openProject).not.toHaveBeenCalled();
  });
});
