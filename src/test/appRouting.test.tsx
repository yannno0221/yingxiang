import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { AppContent } from '../App';
import { useAgentStore } from '../store/agentStore';
import { useProjectStore } from '../store/projectStore';
import { useSettingsStore } from '../store/settingsStore';

vi.mock('../components/dashboard/ProjectDashboard', () => ({ ProjectDashboard: () => <div>Project hall</div> }));
vi.mock('../components/canvas/InfiniteCanvas', () => ({ InfiniteCanvas: () => <div>Canvas</div> }));
vi.mock('../components/sidecar/AgentSidecar', () => ({ AgentSidecar: () => null }));
vi.mock('../components/settings/SettingsModal', () => ({ SettingsModal: () => null }));

describe('Application routing and dashboard state', () => {
  beforeEach(() => {
    useProjectStore.setState({ activeProjectId: null, activeProject: null });
    useAgentStore.setState({ isSidecarOpen: true });
    useSettingsStore.setState({ loadSettings: vi.fn().mockResolvedValue(undefined) });
  });

  it('closes the assistant whenever the project hall is active', async () => {
    render(<AppContent />);
    await waitFor(() => expect(useAgentStore.getState().isSidecarOpen).toBe(false));
  });
});
