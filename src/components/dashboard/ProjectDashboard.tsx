import React, { useState, useEffect, useRef } from 'react';
import { CanvasImage } from '../common/CanvasImage';
import { BrandMark } from '../common/BrandMark';
import {
  Plus,
  Layers,
  Clock,
  Trash2,
  FolderPlus,
  Settings,
  Search,
  ExternalLink,
  Copy,
  Edit2,
  RefreshCw,
  FileImage,
  StickyNote,
  GitBranch,
  Film,
  Maximize2,
  CheckCircle2,
  Upload,
  X,
} from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useToast } from '../common/Toast';
import { ThemeToggleButton } from '../common/ThemeToggleButton';
import { db } from '../../db';
import { collectProjectCoverChoices, ProjectCoverChoice } from '../../services/projectCovers';
import { APP_VERSION } from '../../services/appVersion';
import { ImageCacheService } from '../../services/imageCache';
import { DesktopAdapter } from '../../services/desktopAdapter';
import { WebImageAssetService } from '../../services/webImageAssets';
import { useCanvasStore } from '../../store/canvasStore';

export const ProjectDashboard: React.FC = () => {
  const projects = useProjectStore((s) => s.projects);
  const loadProjects = useProjectStore((s) => s.loadProjects);
  const createProject = useProjectStore((s) => s.createProject);
  const openProject = useProjectStore((s) => s.openProject);
  const closeProject = useProjectStore((s) => s.closeProject);
  const deleteProject = useProjectStore((s) => s.deleteProject);
  const cloneProject = useProjectStore((s) => s.cloneProject);
  const renameProject = useProjectStore((s) => s.renameProject);
  const setSettingsOpen = useSettingsStore((s) => s.setSettingsOpen);
  const importProjectFromJson = useCanvasStore((s) => s.importProjectFromJson);

  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectDesc, setNewProjectDesc] = useState('');
  const [editProjectData, setEditProjectData] = useState<{ id: string; name: string; desc: string } | null>(null);
  const [coverEditor, setCoverEditor] = useState<{ id: string; name: string; choices: ProjectCoverChoice[]; currentUrl?: string } | null>(null);
  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const importFileInputRef = useRef<HTMLInputElement>(null);
  const importInProgressRef = useRef(false);
  const { toast } = useToast();
  const cardFlowRaf = useRef<number | null>(null);

  const startCardFlow = (event: React.PointerEvent<HTMLDivElement>) => {
    const card = event.currentTarget;
    const thumbWrap = card.querySelector<HTMLElement>('.dashboard-project-card__thumb-wrap') || card;
    const rect = thumbWrap.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const pointerAngle = (Math.atan2(dx, -dy) * 180) / Math.PI;
    const startAngle = pointerAngle - 318;
    thumbWrap.style.setProperty('--card-angle', startAngle + 'deg');
    let previous = performance.now();
    const tick = (now: number) => {
      const elapsed = now - previous;
      previous = now;
      const current = Number(thumbWrap.dataset.cardAngle || startAngle);
      const next = current + (360 * elapsed) / 2600;
      thumbWrap.dataset.cardAngle = String(next);
      thumbWrap.style.setProperty('--card-angle', next + 'deg');
      cardFlowRaf.current = requestAnimationFrame(tick);
    };
    thumbWrap.dataset.cardAngle = String(startAngle);
    if (cardFlowRaf.current !== null) cancelAnimationFrame(cardFlowRaf.current);
    cardFlowRaf.current = requestAnimationFrame(tick);
  };

  const stopCardFlow = () => {
    if (cardFlowRaf.current !== null) cancelAnimationFrame(cardFlowRaf.current);
    cardFlowRaf.current = null;
  };

  const applyCardTilt = (event: React.PointerEvent<HTMLDivElement>) => {
    const card = event.currentTarget;
    const rect = card.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    const rotateX = -((ny - 0.5) * 13);
    const rotateY = (nx - 0.5) * 13;
    card.style.transform = 'perspective(760px) rotateX(' + rotateX.toFixed(2) + 'deg) rotateY(' + rotateY.toFixed(2) + 'deg) translateZ(-6px) scale(1.012)';
    card.style.setProperty('--card-mx', (nx * 100).toFixed(1) + '%');
    card.style.setProperty('--card-my', (ny * 100).toFixed(1) + '%');
  };

  const resetCardTilt = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.style.transform = '';
  };

  const updateCreateCardPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--card-mx', (event.clientX - rect.left) + 'px');
    event.currentTarget.style.setProperty('--card-my', (event.clientY - rect.top) + 'px');
  };

  useEffect(() => {
    loadProjects();
  }, []);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim()) {
      toast('请输入工程名称', 'error');
      return;
    }
    setIsCreatingProject(true);
    try {
      const id = await createProject(newProjectName.trim(), newProjectDesc.trim());
      setShowCreateModal(false);
      setNewProjectName('');
      setNewProjectDesc('');
      toast('新画布工程创建成功', 'success');
      openProject(id);
    } catch (error) {
      console.error('Failed to create canvas project:', error);
      const errorName = typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : '';
      const detail = errorName === 'QuotaExceededError'
        ? '本地存储空间不足；现有工程数据未被删除。'
        : error instanceof Error && error.message
          ? error.message
          : '本地数据库写入失败。';
      toast(`新建画布失败：${detail}`, 'error');
    } finally {
      setIsCreatingProject(false);
    }
  };

  const handleImportProjectFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || importInProgressRef.current) return;
    if (file.size > 100 * 1024 * 1024) {
      toast('工程文件不能超过 100 MB', 'error');
      return;
    }

    importInProgressRef.current = true;
    let createdId: string | null = null;
    try {
      const json = await file.text();
      const payload = JSON.parse(json);
      if (!Array.isArray(payload.nodes) || !Array.isArray(payload.edges)) {
        throw new Error('无效的画布工程文件格式');
      }
      const importedName = typeof payload.projectName === 'string' && payload.projectName.trim()
        ? payload.projectName.trim()
        : file.name.replace(/\.canvas\.json$|\.json$/i, '') || '导入的画布';
      createdId = await createProject(importedName, '从 JSON 工程文件导入');
      await openProject(createdId);
      const result = await importProjectFromJson(json);
      if (!result.success) throw new Error(result.message);
      toast(result.message, 'success');
    } catch (error) {
      if (createdId) {
        try {
          await deleteProject(createdId);
          if (useProjectStore.getState().activeProjectId === createdId) closeProject();
        } catch (rollbackError) {
          console.error('Could not roll back failed canvas import:', rollbackError);
        }
      }
      const message = error instanceof Error ? error.message : '工程导入失败';
      toast('导入画布失败：' + message, 'error');
    } finally {
      importInProgressRef.current = false;
    }
  };

  const handleClone = async (e: React.MouseEvent, id: string, name: string) => {
    e.stopPropagation();
    const newId = await cloneProject(id);
    if (newId) {
      toast(`已成功克隆工程「${name}」为副本`, 'success');
    } else {
      toast('克隆工程失败', 'error');
    }
  };

  const handleOpenEdit = (e: React.MouseEvent, id: string, name: string, desc?: string) => {
    e.stopPropagation();
    setEditProjectData({ id, name, desc: desc || '' });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProjectData || !editProjectData.name.trim()) {
      toast('工程名称不能为空', 'error');
      return;
    }
    await renameProject(editProjectData.id, editProjectData.name.trim(), editProjectData.desc.trim());
    toast('工程信息已更新', 'success');
    setEditProjectData(null);
  };

  const handleOpenCoverEditor = async (event: React.MouseEvent, projectId: string, projectName: string) => {
    event.stopPropagation();
    const project = await db.projects.get(projectId);
    setCoverEditor({
      id: projectId,
      name: projectName,
      choices: collectProjectCoverChoices(project || { nodes: [] }),
      currentUrl: project?.thumbnailUrl,
    });
  };

  const handleChooseCover = async (imageUrl: string) => {
    if (!coverEditor) return;
    const durableImageUrl = await ImageCacheService.cacheImage('project-cover::' + coverEditor.id, imageUrl);
    await useProjectStore.getState().updateProjectMeta(coverEditor.id, { thumbnailUrl: durableImageUrl, thumbnailSource: 'manual' });
    setCoverEditor(null);
    toast('工程封面已更新', 'success');
  };

  const handleCoverUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !coverEditor) return;
    if (!file.type.startsWith('image/')) {
      toast('请选择图片文件', 'error');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast('封面图片不能超过 20 MB', 'error');
      return;
    }
    if (!DesktopAdapter.isDesktop) {
      void WebImageAssetService.store(file).then((assetRef) => handleChooseCover(assetRef)).catch((error) => {
        console.warn('Could not store Web project cover:', error);
        toast('浏览器无法保存此封面，请检查网站存储空间或图片格式', 'error');
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const imageUrl = reader.result;
      if (typeof imageUrl !== 'string' || !imageUrl.startsWith('data:image/')) {
        toast('读取封面图片失败', 'error');
        return;
      }
      await handleChooseCover(imageUrl);
    };
    reader.onerror = () => toast('读取封面图片失败', 'error');
    reader.readAsDataURL(file);
  };

  const handleRestoreAutoCover = async () => {
    if (!coverEditor) return;
    await useProjectStore.getState().resetProjectThumbnailToAuto(coverEditor.id);
    setCoverEditor(null);
    toast('工程封面已恢复为最近生成图片', 'success');
  };

  const handleDelete = async (e: React.MouseEvent, id: string, name: string) => {
    e.stopPropagation();
    if (confirm(`确定要删除工程「${name}」吗？`)) {
      await deleteProject(id);
      toast('工程已从本地数据库移除', 'info');
    }
  };

  const filteredProjects = projects.filter((p) =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (p.description && p.description.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="dashboard-shell relative h-full w-full overflow-y-auto flex flex-col z-10 select-none font-sans text-[var(--color-ink)]">
      {/* Persistent top chrome replacing the native OS window title bar. */}
      <header className="dashboard-surface dashboard-topbar flex items-center justify-between gap-4 px-5">
        <div className="flex items-center gap-3">
          <div className="dashboard-brand-mark flex items-center justify-center text-[var(--color-ink)]">
            <BrandMark className="h-6 w-6" title="应象" />
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-base font-semibold tracking-tight text-[var(--color-ink)]">
              应象
            </h1>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-muted)]">
              v{APP_VERSION}
            </span>
          </div>
        </div>

        <div className="dashboard-topbar__actions flex items-center gap-2">
          <ThemeToggleButton />
          <button
            onClick={() => setSettingsOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-xs font-medium text-[var(--color-ink-2)] hover:text-[var(--color-ink)] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
            title="换肤与模型服务配置"
          >
            <Settings className="w-3.5 h-3.5 text-[var(--color-muted)]" />
            <span>系统设置</span>
          </button>
        </div>
      </header>

      {/* Main Content Area: create/import first, recent project library below. */}
      <main className="dashboard-content space-y-8">
        <section className="dashboard-create-actions" aria-label="创建或导入画布">
          <div
            role="button"
            tabIndex={0}
            aria-label="新建无限画布工程"
            onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setShowCreateModal(true); } }}
            onClick={() => setShowCreateModal(true)}
            data-create-card=""
            onPointerMove={updateCreateCardPointer}
            className="dashboard-surface dashboard-create-card dashboard-create-card--new group focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] flex flex-col items-center justify-center p-6 text-center cursor-pointer"
          >
            <span className="dashboard-create-pulse" aria-hidden="true" />
            <div className="dashboard-create-card__inner flex flex-col items-center justify-center gap-3">
              <Plus className="h-9 w-9 text-[var(--color-ink)]" />
              <h2 className="dashboard-create-title text-[var(--color-ink)]">新建画布</h2>
              <p className="dashboard-microcopy max-w-[280px] leading-relaxed">开启全新无边界视觉创作空间，支持多节点拓扑连线与参数探索</p>
            </div>
          </div>
          <div
            data-create-card=""
            onPointerMove={updateCreateCardPointer}
            className="dashboard-surface dashboard-create-card dashboard-create-card--import group flex flex-col items-center justify-center p-6 text-center"
          >
            <span className="dashboard-create-pulse" aria-hidden="true" />
            <button type="button" onClick={() => importFileInputRef.current?.click()} className="dashboard-create-import-action dashboard-create-card__inner focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]">
              <Upload className="h-9 w-9 text-[var(--color-ink)]" />
              <span className="dashboard-create-title">导入画布</span>
              <span className="dashboard-microcopy">从本地 JSON 备份继续创作</span>
            </button>
            <input ref={importFileInputRef} type="file" accept=".json,application/json" onChange={handleImportProjectFile} className="sr-only" aria-label="选择画布 JSON 文件" />
          </div>
        </section>

        <section className="dashboard-projects" aria-label="项目">
          <div className="dashboard-section-head flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <h2 className="dashboard-projects-title">项目</h2>
              <span className="dashboard-projects-count">{String(projects.length).padStart(2, '0')}</span>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
              <div className="relative w-full sm:w-80">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" />
                <input type="text" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="搜索项目" className="w-full bg-[var(--color-paper-3)] border border-[var(--color-field-border)] rounded-lg pl-9 pr-3.5 py-1.5 text-xs text-[var(--color-ink)] placeholder-[var(--color-muted)] focus:outline-none focus:border-[var(--color-focus)] transition-colors duration-150" />
              </div>
              <div className="dashboard-surface dashboard-microcopy flex shrink-0 flex-wrap items-center gap-3 rounded-xl px-3 py-2 text-xs">
                <span>共 {projects.length} 个工程</span>
                <span className="flex items-center gap-1.5 text-[var(--color-ink-2)]"><CheckCircle2 className="w-3.5 h-3.5" /><span>本地数据库已就绪</span></span>
              </div>
            </div>
          </div>
          <div className="dashboard-project-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {/* Existing Project Cards */}
          {filteredProjects.map((project) => {
            return (
              <div
                key={project.id}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openProject(project.id); } }}
                onClick={() => openProject(project.id)}
                className="dashboard-project-card group relative min-w-0 flex flex-col cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]" onPointerEnter={startCardFlow} onPointerMove={applyCardTilt} onPointerLeave={(event) => { stopCardFlow(); resetCardTilt(event); }}
              >
                {/* Thumbnail Container with perimeter edge-flow wrapper */}
                <div className="dashboard-project-card__thumb-wrap relative">
                <div className="dashboard-project-card__thumb relative w-full h-36 overflow-hidden flex items-center justify-center">
                  {project.thumbnailUrl ? (
                    <CanvasImage
                      src={project.thumbnailUrl}
                      alt={project.name}
                      className="w-full h-full object-cover motion-safe:transition-opacity duration-200" loading="lazy" decoding="async"
                    />
                  ) : (
                    <div className="dashboard-microcopy flex flex-col items-center justify-center gap-1.5">
                      <Layers className="w-6 h-6 opacity-40" />
                      <span className="text-[10px] font-mono">空白工程</span>
                    </div>
                  )}

                  {/* Node count & Demo pill */}
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    <div className="project-card-node-count flex min-h-[30px] items-center gap-1.5 rounded-md border border-[var(--color-rule-2)] bg-[var(--color-paper-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-ink)] shadow-sm">
                      <Layers className="w-3 h-3 text-[var(--color-muted)]" />
                      <span>{project.nodeCount || 0} 节点</span>
                    </div>
                  </div>

                  {/* Action buttons: Clone, Edit, Delete */}
                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 opacity-100">
                    <button
                      type="button"
                      aria-label={`设置封面 ${project.name}`}
                      title="设置工程封面"
                      onClick={(event) => void handleOpenCoverEditor(event, project.id, project.name)}
                      className="project-card-action"
                    >
                      <FileImage className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => handleClone(e, project.id, project.name)}
                      className="project-card-action"
                      title="克隆工程"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => handleOpenEdit(e, project.id, project.name, project.description)}
                      className="project-card-action"
                      title="重命名"
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => handleDelete(e, project.id, project.name)}
                      className="project-card-action hover:text-[var(--color-bad)]"
                      title="删除工程"
                      aria-label={`删除工程 ${project.name}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                </div>

                {/* Card Footer Info */}
                <div className="dashboard-project-card__body p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-medium text-[var(--color-ink)] text-xs group-hover:text-[var(--color-ink)] transition-colors truncate">
                      {project.name}
                    </h3>
                    <p className="dashboard-microcopy text-[11px] line-clamp-2 mt-1 leading-relaxed">
                      {project.description || '未添加描述'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 mt-3 border-t border-[var(--color-rule)] dashboard-microcopy text-[10px] font-mono">
                    <div className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[var(--color-muted)]" />
                      <span>
                        {new Date(project.updatedAt).toLocaleDateString()}
                      </span>
                    </div>

                    <span className="text-[var(--color-ink-2)] group-hover:text-[var(--color-ink)] flex items-center gap-0.5 transition-colors">
                      <span>进入</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
          </div>
        </section>
      </main>

      {/* Create New Project Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 studio-modal-scrim animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-[var(--color-paper-2)] border border-[var(--color-rule)] rounded-xl p-5 shadow-md relative">
            <h2 className="text-sm font-semibold text-[var(--color-ink)] mb-1">新建无限画布工程</h2>
            <p className="text-xs text-[var(--color-muted)] mb-5">
              为您的创作空间指定一个项目名称与可选的描述。
            </p>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="text-xs text-[var(--color-ink-2)] font-medium">工程名称</label>
                <input
                  type="text"
                  autoFocus
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="例如：赛博朋克概念设计、产品广告图谱..."
                  className="mt-1.5 w-full bg-[var(--color-paper-3)] border border-[var(--color-rule)] rounded-lg px-3 py-2 text-xs text-[var(--color-ink)] placeholder-[var(--color-muted)] focus:outline-none focus:border-[var(--color-rule-2)] transition-colors"
                />
              </div>

              <div>
                <label className="text-xs text-[var(--color-ink-2)] font-medium">工程备注与目标 (选填)</label>
                <textarea
                  value={newProjectDesc}
                  onChange={(e) => setNewProjectDesc(e.target.value)}
                  placeholder="描述此画布的主要探索方向或创作目标..."
                  rows={3}
                  className="mt-1.5 w-full bg-[var(--color-paper-3)] border border-[var(--color-rule)] rounded-lg px-3 py-2 text-xs text-[var(--color-ink)] placeholder-[var(--color-muted)] focus:outline-none focus:border-[var(--color-rule-2)] transition-colors resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--color-rule)]">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3.5 py-1.5 rounded-lg text-xs text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-paper-3)] transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={isCreatingProject}
                  className="px-4 py-1.5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200 transition-colors active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
                >
                  {isCreatingProject ? '正在创建…' : '创建并进入画布'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Project Info Modal */}
      {coverEditor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={() => setCoverEditor(null)}>
          <section role="dialog" aria-modal="true" aria-label={`设置封面：${coverEditor.name}`} onClick={(event) => event.stopPropagation()} className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-2)] text-[var(--color-ink)] shadow-lg">
            <header className="flex items-center justify-between gap-3 border-b border-[var(--color-rule)] px-5 py-4">
              <div className="min-w-0"><h2 className="truncate text-sm font-semibold">设置工程封面</h2><p className="mt-1 truncate text-[11px] text-[var(--color-muted)]">{coverEditor.name}</p></div>
              <button type="button" onClick={() => setCoverEditor(null)} aria-label="关闭封面选择" className="studio-control-muted flex h-8 w-8 items-center justify-center rounded-md border"><X className="h-4 w-4" /></button>
            </header>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-rule)] px-5 py-3">
              <p className="text-[11px] text-[var(--color-muted)]">选择此工程的生成图片，或上传本地封面。</p>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => coverFileInputRef.current?.click()} className="studio-control-muted inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-[11px] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"><Upload className="h-3.5 w-3.5" />上传图片</button>
                <input ref={coverFileInputRef} type="file" accept="image/*" onChange={handleCoverUpload} className="sr-only" />
                <button type="button" onClick={() => void handleRestoreAutoCover()} className="studio-primary-action rounded-md px-3 py-2 text-[11px]">使用最近生成图</button>
              </div>
            </div>
            <div className="min-h-0 overflow-y-auto p-4">
              {coverEditor.choices.length ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {coverEditor.choices.map((choice) => (
                    <button key={choice.id} type="button" aria-label={`选为封面：${choice.title}`} onClick={() => void handleChooseCover(choice.imageUrl)} className={`group overflow-hidden rounded-lg border text-left transition-colors focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] ${coverEditor.currentUrl === choice.imageUrl ? 'border-[var(--color-selection)] ring-2 ring-[var(--color-selection-glow)]' : 'border-[var(--color-rule)] hover:border-[var(--color-rule-2)]'}`}>
                      <CanvasImage src={choice.imageUrl} alt="" className="aspect-video w-full bg-[var(--color-paper-3)] object-cover" />
                      <span className="block truncate px-2.5 py-2 text-[11px] text-[var(--color-ink-2)]">{choice.title}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex min-h-36 items-center justify-center text-center text-[11px] text-[var(--color-muted)]">此工程还没有生成图片，可以上传本地图片作为封面。</div>
              )}
            </div>
          </section>
        </div>
      )}

      {editProjectData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-[var(--color-paper-2)] border border-[var(--color-rule)] rounded-xl p-5 shadow-lg relative">
            <h2 className="text-sm font-semibold text-[var(--color-ink)] mb-1">修改工程信息</h2>
            <p className="text-xs text-[var(--color-muted)] mb-5">
              更新工程的显示名称与描述备注。
            </p>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div>
                <label className="text-xs text-[var(--color-ink-2)] font-medium">画布工程名称</label>
                <input
                  type="text"
                  autoFocus
                  value={editProjectData.name}
                  onChange={(e) => setEditProjectData({ ...editProjectData, name: e.target.value })}
                  className="mt-1.5 w-full bg-[var(--color-paper-3)] border border-[var(--color-rule)] rounded-lg px-3 py-2 text-xs text-[var(--color-ink)] placeholder-[var(--color-muted)] focus:outline-none focus:border-[var(--color-focus)] transition-colors"
                />
              </div>

              <div>
                <label className="text-xs text-[var(--color-ink-2)] font-medium">工程备注与目标 (选填)</label>
                <textarea
                  value={editProjectData.desc}
                  onChange={(e) => setEditProjectData({ ...editProjectData, desc: e.target.value })}
                  rows={3}
                  className="mt-1.5 w-full bg-[var(--color-paper-3)] border border-[var(--color-rule)] rounded-lg px-3 py-2 text-xs text-[var(--color-ink)] placeholder-[var(--color-muted)] focus:outline-none focus:border-[var(--color-focus)] transition-colors resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--color-rule)]">
                <button
                  type="button"
                  onClick={() => setEditProjectData(null)}
                  className="px-3.5 py-1.5 rounded-lg text-xs text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-paper-3)] transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200 transition-colors active:scale-[0.98]"
                >
                  保存修改
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
