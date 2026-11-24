import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  Layers,
  Clock,
  Trash2,
  FolderPlus,
  Sparkles,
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

export const ProjectDashboard: React.FC = () => {
  const projects = useProjectStore((s) => s.projects);
  const loadProjects = useProjectStore((s) => s.loadProjects);
  const createProject = useProjectStore((s) => s.createProject);
  const openProject = useProjectStore((s) => s.openProject);
  const openDemoProject = useProjectStore((s) => s.openDemoProject);
  const resetStarterProject = useProjectStore((s) => s.resetStarterProject);
  const deleteProject = useProjectStore((s) => s.deleteProject);
  const cloneProject = useProjectStore((s) => s.cloneProject);
  const renameProject = useProjectStore((s) => s.renameProject);
  const setSettingsOpen = useSettingsStore((s) => s.setSettingsOpen);

  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectDesc, setNewProjectDesc] = useState('');
  const [editProjectData, setEditProjectData] = useState<{ id: string; name: string; desc: string } | null>(null);
  const [coverEditor, setCoverEditor] = useState<{ id: string; name: string; choices: ProjectCoverChoice[]; currentUrl?: string } | null>(null);
  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    loadProjects();
  }, []);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim()) {
      toast('请输入工程名称', 'error');
      return;
    }
    const id = await createProject(newProjectName.trim(), newProjectDesc.trim());
    setShowCreateModal(false);
    setNewProjectName('');
    setNewProjectDesc('');
    toast('新画布工程创建成功', 'success');
    openProject(id);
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
    await useProjectStore.getState().updateProjectMeta(coverEditor.id, { thumbnailUrl: imageUrl, thumbnailSource: 'manual' });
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

  const handleOpenDemo = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    await openDemoProject();
    toast('已载入最新全特性官方演示画布', 'success');
  };

  const handleResetDemo = async () => {
    await resetStarterProject();
    toast('演示工程数据已重置为最新全量版本', 'info');
  };

  const filteredProjects = projects.filter((p) =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (p.description && p.description.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="relative min-h-screen w-full flex flex-col p-6 md:p-10 max-w-7xl mx-auto z-10 select-none font-sans text-[var(--color-ink)]">
      {/* Top Console Shell Header */}
      <header className="flex items-center justify-between pb-6 border-b border-[var(--color-rule)]">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[var(--color-paper-2)] border border-[var(--color-rule)] flex items-center justify-center text-white shadow-sm">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-base font-semibold tracking-tight text-[var(--color-ink)]">
                AI 无限画布桌面工作台
              </h1>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-muted)]">
                v1.2 PRO
              </span>
            </div>
            <p className="text-xs text-[var(--color-muted)] mt-0.5">
              本地优先
空间化节点拓扑生图
全流程视觉资产流水线
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <ThemeToggleButton />
          <button
            onClick={() => setSettingsOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-paper-2)] hover:bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-xs font-medium text-[var(--color-ink-2)] hover:text-white transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-white"
            title="换肤与模型服务配置"
          >
            <Settings className="w-3.5 h-3.5 text-[var(--color-muted)]" />
            <span>系统设置</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="mt-8 space-y-7">
        {/* Filter bar & Metrics */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索工程标题或描述..."
              className="w-full bg-[var(--color-paper-3)] border border-[var(--color-field-border)] rounded-lg pl-9 pr-3.5 py-1.5 text-xs text-[var(--color-ink)] placeholder-[var(--color-muted)] focus:outline-none focus:border-white/40 transition-colors duration-150"
            />
          </div>

          <div className="flex items-center gap-3 text-xs text-[var(--color-muted)] font-mono">
            <span>总计 {projects.length} 项工程</span>
            <span>·</span>
            <span className="flex items-center gap-1.5 text-slate-400">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>本地数据库已就绪 (IndexedDB)</span>
            </span>
          </div>
        </div>

        {/* Project Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {/* New Project Quick Trigger Card */}
          <div
            onClick={() => setShowCreateModal(true)}
            className="group min-h-[240px] rounded-xl border border-dashed border-[var(--color-rule)] hover:border-white/50 bg-[var(--color-paper-2)]/50 hover:bg-[var(--color-paper-2)] flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-colors duration-150"
          >
            <h3 className="mb-2 flex items-center gap-2 font-semibold text-[var(--color-ink)] text-xs group-hover:text-white transition-colors">
              <Plus className="h-4 w-4 text-[var(--color-muted)]" />新建无限画布工程
            </h3>
            <p className="text-[11px] text-[var(--color-muted)] max-w-[200px] leading-relaxed">
              开启全新无边界视觉创作空间，支持多节点拓扑连线与参数探索
            </p>
          </div>

          {/* Existing Project Cards */}
          {filteredProjects.map((project) => {
            const isDemo = project.id === 'proj-starter-demo';
            return (
              <div
                key={project.id}
                onClick={() => (isDemo ? handleOpenDemo() : openProject(project.id))}
                className={`group relative rounded-xl bg-[var(--color-paper-2)] border ${
                  isDemo
                    ? 'border-white/20 hover:border-white/50'
                    : 'border-[var(--color-rule)] hover:border-white/30'
                } overflow-hidden flex flex-col cursor-pointer transition-colors duration-150`}
              >
                {/* Thumbnail Container */}
                <div className="relative w-full h-36 bg-[var(--color-paper-3)] overflow-hidden flex items-center justify-center border-b border-[var(--color-rule)]">
                  {project.thumbnailUrl ? (
                    <img
                      src={project.thumbnailUrl}
                      alt={project.name}
                      className="w-full h-full object-cover motion-safe:transition-opacity duration-200"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-[var(--color-muted)] gap-1.5">
                      <Layers className="w-6 h-6 opacity-40" />
                      <span className="text-[10px] font-mono">空白工程</span>
                    </div>
                  )}

                  {/* Node count & Demo pill */}
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    <div className="px-2 py-0.5 rounded bg-[var(--color-paper)]/90 backdrop-blur-sm border border-[var(--color-rule)] text-[10px] font-mono text-[var(--color-ink-2)] flex items-center gap-1">
                      <Layers className="w-3 h-3 text-[var(--color-muted)]" />
                      <span>{project.nodeCount || 0} 节点</span>
                    </div>
                    {isDemo && (
                      <span className="px-1.5 py-0.5 rounded bg-white text-black text-[10px] font-bold shadow-sm">
                        官方示范
                      </span>
                    )}
                  </div>

                  {/* Action buttons: Clone, Edit, Delete */}
                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity duration-150">
                    <button
                      type="button"
                      aria-label={`设置封面 ${project.name}`}
                      title="设置工程封面"
                      onClick={(event) => void handleOpenCoverEditor(event, project.id, project.name)}
                      className="p-1.5 rounded bg-[var(--color-paper)]/90 hover:bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-muted)] hover:text-[var(--color-ink)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
                    >
                      <FileImage className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => handleClone(e, project.id, project.name)}
                      className="p-1.5 rounded bg-[var(--color-paper)]/90 hover:bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-muted)] hover:text-white transition-colors"
                      title="克隆工程"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => handleOpenEdit(e, project.id, project.name, project.description)}
                      className="p-1.5 rounded bg-[var(--color-paper)]/90 hover:bg-[var(--color-paper-3)] border border-[var(--color-rule)] text-[var(--color-muted)] hover:text-white transition-colors"
                      title="重命名"
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                    {!isDemo && (
                      <button
                        onClick={(e) => handleDelete(e, project.id, project.name)}
                        className="p-1.5 rounded bg-[var(--color-paper)]/90 hover:bg-[var(--color-bad-soft)] border border-[var(--color-rule)] text-[var(--color-muted)] hover:text-[var(--color-bad)] transition-colors"
                        title="删除工程"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Card Footer Info */}
                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-medium text-[var(--color-ink)] text-xs group-hover:text-white transition-colors truncate">
                      {project.name}
                    </h3>
                    <p className="text-[11px] text-[var(--color-muted)] line-clamp-2 mt-1 leading-relaxed">
                      {project.description || '未添加描述'}
                    </p>

                    {/* Features Tags for Demo */}
                    {isDemo && (
                      <div className="flex flex-wrap gap-1 mt-2.5">
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-paper-3)] text-[var(--color-cool)] border border-[var(--color-rule)] font-mono">
                          变体时空机
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-paper-3)] text-neutral-300 border border-[var(--color-rule)] font-mono">
                          调色板和弦
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-paper-3)] text-[var(--color-ok)] border border-[var(--color-rule)] font-mono">
                          智能画框
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 mt-3 border-t border-[var(--color-rule)] text-[10px] text-[var(--color-muted)] font-mono">
                    <div className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[var(--color-muted)]" />
                      <span>
                        {new Date(project.updatedAt).toLocaleDateString()}
                      </span>
                    </div>

                    <span className="text-[var(--color-ink-2)] group-hover:text-white flex items-center gap-0.5 transition-colors">
                      <span>进入</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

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
                  className="px-3.5 py-1.5 rounded-lg text-xs text-[var(--color-muted)] hover:text-white hover:bg-[var(--color-paper-3)] transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200 transition-colors active:scale-[0.98]"
                >
                  创建并进入画布
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Project Info Modal */}
      {coverEditor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={() => setCoverEditor(null)}>
          <section role="dialog" aria-modal="true" aria-label={`设置封面：${coverEditor.name}`} onClick={(event) => event.stopPropagation()} className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-2)] text-[var(--color-ink)] shadow-2xl">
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
                      <img src={choice.imageUrl} alt="" className="aspect-video w-full bg-[var(--color-paper-3)] object-cover" />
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-[var(--color-paper-2)] border border-[var(--color-rule)] rounded-xl p-5 shadow-2xl relative">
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
                  className="mt-1.5 w-full bg-[var(--color-paper-3)] border border-[var(--color-rule)] rounded-lg px-3 py-2 text-xs text-[var(--color-ink)] placeholder-[var(--color-muted)] focus:outline-none focus:border-white/40 transition-colors"
                />
              </div>

              <div>
                <label className="text-xs text-[var(--color-ink-2)] font-medium">工程备注与目标 (选填)</label>
                <textarea
                  value={editProjectData.desc}
                  onChange={(e) => setEditProjectData({ ...editProjectData, desc: e.target.value })}
                  rows={3}
                  className="mt-1.5 w-full bg-[var(--color-paper-3)] border border-[var(--color-rule)] rounded-lg px-3 py-2 text-xs text-[var(--color-ink)] placeholder-[var(--color-muted)] focus:outline-none focus:border-white/40 transition-colors resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--color-rule)]">
                <button
                  type="button"
                  onClick={() => setEditProjectData(null)}
                  className="px-3.5 py-1.5 rounded-lg text-xs text-[var(--color-muted)] hover:text-white hover:bg-[var(--color-paper-3)] transition-colors"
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
