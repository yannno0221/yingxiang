import type { Node } from '@xyflow/react';
import type { CanvasNodeData } from '../types';

export type GenerationTaskKind = 'image' | 'text';

export interface GenerationTaskEntry {
  taskKey: string;
  projectId: string | null;
  nodeId: string;
  kind: GenerationTaskKind;
  controller: AbortController;
  previousStatus: CanvasNodeData['status'];
  previousError?: string;
  progress: number;
  statusText?: string;
}

const LOCAL_PROJECT_SCOPE = '__local__';

const generationTasks = new Map<string, GenerationTaskEntry>();
const projectMutationQueues = new Map<string, Promise<void>>();
let flushAutoSaveHandler: ((expectedProjectId?: string | null) => Promise<void>) | null = null;
let canvasClosedHandler: (() => void) | null = null;

export const normalizeTaskProjectId = (projectId?: string | null): string =>
  projectId || LOCAL_PROJECT_SCOPE;

export const makeGenerationTaskKey = (
  projectId: string | null | undefined,
  nodeId: string
): string => `${normalizeTaskProjectId(projectId)}::${nodeId}`;

export const registerGenerationTask = (entry: GenerationTaskEntry): void => {
  generationTasks.set(entry.taskKey, entry);
};

export const getGenerationTask = (
  projectId: string | null | undefined,
  nodeId: string
): GenerationTaskEntry | undefined =>
  generationTasks.get(makeGenerationTaskKey(projectId, nodeId));

export const isCurrentGenerationTask = (
  taskKey: string,
  controller: AbortController
): boolean => generationTasks.get(taskKey)?.controller === controller;

export const deleteGenerationTaskIfMatch = (
  taskKey: string,
  controller: AbortController
): boolean => {
  if (generationTasks.get(taskKey)?.controller !== controller) return false;
  generationTasks.delete(taskKey);
  return true;
};

export const takeGenerationTask = (
  projectId: string | null | undefined,
  nodeId: string
): GenerationTaskEntry | undefined => {
  const key = makeGenerationTaskKey(projectId, nodeId);
  const task = generationTasks.get(key);
  if (!task) return undefined;
  generationTasks.delete(key);
  return task;
};

export const updateGenerationTaskProgress = (
  taskKey: string,
  controller: AbortController,
  progress: number,
  statusText?: string
): void => {
  const task = generationTasks.get(taskKey);
  if (!task || task.controller !== controller) return;
  task.progress = progress;
  if (statusText !== undefined) task.statusText = statusText;
};

export const getActiveGenerationCountsByProject = (): Record<string, number> => {
  const counts: Record<string, number> = {};
  for (const task of generationTasks.values()) {
    const scope = normalizeTaskProjectId(task.projectId);
    counts[scope] = (counts[scope] || 0) + 1;
  }
  return counts;
};

export const cancelGenerationTasksForProject = (projectId: string | null | undefined): number => {
  const targetScope = normalizeTaskProjectId(projectId);
  let cancelled = 0;
  for (const [key, task] of Array.from(generationTasks.entries())) {
    if (normalizeTaskProjectId(task.projectId) === targetScope) {
      generationTasks.delete(key);
      task.controller.abort();
      cancelled += 1;
    }
  }
  return cancelled;
};

export const cancelAllGenerationTasks = (): number => {
  let cancelled = 0;
  for (const [key, task] of Array.from(generationTasks.entries())) {
    generationTasks.delete(key);
    task.controller.abort();
    cancelled += 1;
  }
  return cancelled;
};

export const resolveNonGeneratingFallbackStatus = (
  node: Node<any>,
  previousStatus?: CanvasNodeData['status']
): CanvasNodeData['status'] => {
  if (previousStatus && previousStatus !== 'generating') return previousStatus;
  if (node?.type === 'textNode') {
    const hasOutput = Boolean(
      node.data?.hasRun ||
      String(node.data?.extractedPrompt || '').trim() ||
      String(node.data?.extractedPromptZh || '').trim()
    );
    return hasOutput ? 'success' : 'idle';
  }
  return node?.data?.resultImageUrl || node?.data?.resultVideoUrl ? 'success' : 'idle';
};

/**
 * Strips transient 'generating' state before writing to persistent storage
 * (IndexedDB / SQLite) so closing or restarting the app never leaves zombie
 * generating nodes on disk.
 */
export const sanitizeNodesForPersistence = <T extends Node<any>>(
  nodes: T[],
  projectId?: string | null
): T[] =>
  (nodes || []).map((node) => {
    if (node?.data?.status !== 'generating') return node;
    const activeTask =
      projectId !== undefined ? getGenerationTask(projectId, node.id) : undefined;
    const fallbackStatus = resolveNonGeneratingFallbackStatus(
      node,
      activeTask?.previousStatus
    );
    return {
      ...node,
      data: {
        ...node.data,
        status: fallbackStatus,
        progress: undefined,
        statusText: undefined,
        error: activeTask?.previousError ?? (fallbackStatus === 'error' ? node.data.error : undefined),
      },
    };
  });

/**
 * Reconciles loaded canvas nodes with live in-memory generation tasks:
 * - Overlays progress/statusText for tasks still actively running in memory.
 * - Recovers any stale 'generating' nodes whose task no longer exists (e.g. after restart).
 */
export const reconcileLoadedNodesWithTasks = <T extends Node<any>>(
  nodes: T[],
  projectId: string | null | undefined
): T[] =>
  (nodes || []).map((node) => {
    const activeTask = getGenerationTask(projectId, node.id);
    if (activeTask && !activeTask.controller.signal.aborted) {
      return {
        ...node,
        data: {
          ...node.data,
          status: 'generating',
          progress: activeTask.progress,
          statusText: activeTask.statusText,
          error: undefined,
        },
      };
    }
    if (node?.data?.status === 'generating') {
      const recoveredStatus = resolveNonGeneratingFallbackStatus(node);
      return {
        ...node,
        data: {
          ...node.data,
          status: recoveredStatus,
          progress: undefined,
          statusText: undefined,
        },
      };
    }
    return node;
  });

/**
 * Serializes asynchronous background project DB mutations per projectId so
 * multiple concurrent tasks finishing on the same background canvas never
 * overwrite each other's updates.
 */
export const enqueueProjectMutation = <T>(
  projectId: string,
  operation: () => Promise<T>
): Promise<T> => {
  const prev = projectMutationQueues.get(projectId) || Promise.resolve();
  const run = prev.then(operation, operation);
  const tail = run.then(
    () => undefined,
    () => undefined
  );
  projectMutationQueues.set(projectId, tail);
  void tail.finally(() => {
    if (projectMutationQueues.get(projectId) === tail) {
      projectMutationQueues.delete(projectId);
    }
  });
  return run;
};

export const waitForProjectMutations = async (projectId: string): Promise<void> => {
  const pending = projectMutationQueues.get(projectId);
  if (pending) {
    await pending;
  }
};

export const registerCanvasFlushHandler = (
  handler: (expectedProjectId?: string | null) => Promise<void>
): void => {
  flushAutoSaveHandler = handler;
};

export const registerCanvasCloseHandler = (handler: () => void): void => {
  canvasClosedHandler = handler;
};

export const notifyActiveCanvasClosed = (): void => {
  canvasClosedHandler?.();
};

export const flushActiveCanvasSave = async (
  expectedProjectId?: string | null
): Promise<void> => {
  if (flushAutoSaveHandler) {
    await flushAutoSaveHandler(expectedProjectId);
  }
};
