import React, { useState, useEffect } from 'react';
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
} from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useToast } from '../common/Toast';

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
    <div className="relative min-h-screen w-full flex flex-col p-6 md:p-10 max-w-7xl mx-auto z-10 select-none font-sans text-[var(--color-ink,#f1f5f9)]">
      {/* Top Console Shell Header */}
      <header className="flex items-center justify-between pb-6 border-b border-[var(--color-rule,rgba(255,255,255,0.1))]">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[var(--color-paper-2,#1e2330)] border border-[var(--color-rule,rgba(255,255,255,0.12))] flex items-center justify-center text-[var(--color-accent,#f59e0b)] shadow-sm">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-base font-semibold tracking-tight text-[var(--color-ink,#f1f5f9)]">
                AI 无限画布桌面工作台
              </h1>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[var(--color-paper-3,#131620)] border border-[var(--color-rule,rgba(255,255,255,0.1))] text-[var(--color-muted,#94a3b8)]">
                v1.2 PRO
              </span>
            </div>
            <p className="text-xs text-[var(--color-muted,#94a3b8)] mt-0.5">
              本地优先 · 空间化节点拓扑生图 · 全流程视觉资产流水线
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setSettingsOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-paper-2,#1e2330)] hover:bg-[var(--color-paper-3,#131620)] border border-[var(--color-rule,rgba(255,255,255,0.12))] text-xs font-medium text-[var(--color-ink-2,#e2e8f0)] hover:text-white transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--color-focus,#f59e0b)]"
            title="换肤与模型服务配置"
          >
            <Settings className="w-3.5 h-3.5 text-[var(--color-muted,#94a3b8)]" />
            <span>系统设置</span>
          </button>

          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--color-accent,#f59e0b)] hover:opacity-95 text-xs font-semibold text-[var(--color-accent-ink,#1a1306)] transition-opacity duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[var(--color-focus,#f59e0b)]"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>新建画布</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="mt-8 space-y-7">
        {/* Showcase Banner: Modern-Minimal Graphite Surface */}
        <div className="relative rounded-2xl p-6 bg-[var(--color-paper-2,#161a24)] border border-[var(--color-rule,rgba(255,255,255,0.1))] overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3.5">
              <div className="flex items-center gap-2.5">
                <span className="px-2 py-0.5 rounded-md bg-[var(--color-accent-soft,#2c2010)] border border-[var(--color-accent,#f59e0b)]/40 text-[var(--color-accent,#f59e0b)] text-[11px] font-semibold tracking-wide">
                  全景特性就绪
                </span>
                <h2 className="text-base font-semibold text-[var(--color-ink,#f1f5f9)] tracking-tight">
                  多维空间视觉探索套件
                </h2>
              </div>
              <p className="text-xs text-[var(--color-muted,#94a3b8)] max-w-2xl leading-relaxed">
                搭载历史变体时光机、线稿草图生成、语义提示词差异比对镜、主导色和弦提取、多资产 ZIP 离线画册导出与智能画框容器。
              </p>

              {/* 6 大特性线性标签 (No emojis, strictly Lucide linear icons) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 pt-0.5">
                <div className="px-2.5 py-1.5 rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.08))] text-[11px] text-[var(--color-ink-2,#cbd5e1)] flex items-center gap-2">
                  <Film className="w-3.5 h-3.5 text-[var(--color-cool,#38bdf8)] shrink-0" />
                  <span>历史变体机</span>
                </div>
                <div className="px-2.5 py-1.5 rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.08))] text-[11px] text-[var(--color-ink-2,#cbd5e1)] flex items-center gap-2">
                  <StickyNote className="w-3.5 h-3.5 text-[var(--color-accent,#f59e0b)] shrink-0" />
                  <span>灵感便签色板</span>
                </div>
                <div className="px-2.5 py-1.5 rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.08))] text-[11px] text-[var(--color-ink-2,#cbd5e1)] flex items-center gap-2">
                  <GitBranch className="w-3.5 h-3.5 text-[var(--color-ok,#10b981)] shrink-0" />
                  <span>父子血缘拓扑</span>
                </div>
                <div className="px-2.5 py-1.5 rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.08))] text-[11px] text-[var(--color-ink-2,#cbd5e1)] flex items-center gap-2">
                  <FileImage className="w-3.5 h-3.5 text-[var(--color-cool,#38bdf8)] shrink-0" />
                  <span>超清海报导出</span>
                </div>
                <div className="px-2.5 py-1.5 rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.08))] text-[11px] text-[var(--color-ink-2,#cbd5e1)] flex items-center gap-2">
                  <Layers className="w-3.5 h-3.5 text-[var(--color-muted,#94a3b8)] shrink-0" />
                  <span>智能画框编组</span>
                </div>
                <div className="px-2.5 py-1.5 rounded-lg bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.08))] text-[11px] text-[var(--color-ink-2,#cbd5e1)] flex items-center gap-2">
                  <Maximize2 className="w-3.5 h-3.5 text-[var(--color-accent,#f59e0b)] shrink-0" />
                  <span>ZIP 资产画册</span>
                </div>
              </div>
            </div>

            {/* Actions: Demo Entry & Reset */}
            <div className="flex flex-col sm:flex-row lg:flex-col gap-2 shrink-0">
              <button
                onClick={() => handleOpenDemo()}
                className="px-4 py-2.5 rounded-lg bg-[var(--color-ink,#f1f5f9)] hover:bg-white text-[var(--color-paper,#0b0d13)] font-semibold text-xs flex items-center justify-center gap-2 transition-colors duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[var(--color-focus,#f59e0b)] shadow-sm"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--color-paper,#0b0d13)]" />
                <span>载入官方全特性演示画布</span>
              </button>

              <button
                onClick={handleResetDemo}
                className="px-4 py-2 rounded-lg bg-[var(--color-paper-3,#11141c)] hover:bg-[var(--color-paper,#0b0d13)] border border-[var(--color-rule,rgba(255,255,255,0.1))] text-[var(--color-muted,#94a3b8)] hover:text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--color-focus,#f59e0b)]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>重置演示工程数据</span>
              </button>
            </div>
          </div>
        </div>

        {/* Filter bar & Metrics */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted,#94a3b8)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索工程标题或描述..."
              className="w-full bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.1))] rounded-lg pl-9 pr-3.5 py-1.5 text-xs text-[var(--color-ink,#f1f5f9)] placeholder-[var(--color-muted,#64748b)] focus:outline-none focus:border-[var(--color-rule-2,#64748b)] transition-colors duration-150"
            />
          </div>

          <div className="flex items-center gap-3 text-xs text-[var(--color-muted,#94a3b8)] font-mono">
            <span>总计 {projects.length} 项工程</span>
            <span>·</span>
            <span className="flex items-center gap-1.5 text-[var(--color-ok,#10b981)]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>本地数据库已就绪 (IndexedDB)</span>
            </span>
          </div>
        </div>

        {/* Project Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {/* New Project Quick Trigger Card */}
          <div
            onClick={() => setShowCreateModal(true)}
            className="group min-h-[240px] rounded-xl border border-dashed border-[var(--color-rule,rgba(255,255,255,0.15))] hover:border-[var(--color-accent,#f59e0b)] bg-[var(--color-paper-2,#161a24)]/50 hover:bg-[var(--color-paper-2,#161a24)] flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-colors duration-150"
          >
            <div className="w-12 h-12 rounded-xl bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.1))] flex items-center justify-center text-[var(--color-muted,#94a3b8)] group-hover:text-[var(--color-accent,#f59e0b)] group-hover:border-[var(--color-accent,#f59e0b)]/40 transition-colors duration-150 mb-3.5">
              <FolderPlus className="w-6 h-6" />
            </div>
            <h3 className="font-semibold text-[var(--color-ink,#f1f5f9)] text-xs mb-1 group-hover:text-[var(--color-accent,#f59e0b)] transition-colors">
              新建无限画布工程
            </h3>
            <p className="text-[11px] text-[var(--color-muted,#64748b)] max-w-[200px] leading-relaxed">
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
                className={`group relative rounded-xl bg-[var(--color-paper-2,#161a24)] border ${
                  isDemo
                    ? 'border-[var(--color-accent,#f59e0b)]/50 hover:border-[var(--color-accent,#f59e0b)]'
                    : 'border-[var(--color-rule,rgba(255,255,255,0.1))] hover:border-[var(--color-rule-2,rgba(255,255,255,0.25))]'
                } overflow-hidden flex flex-col cursor-pointer transition-colors duration-150`}
              >
                {/* Thumbnail Container */}
                <div className="relative w-full h-36 bg-[var(--color-paper-3,#11141c)] overflow-hidden flex items-center justify-center border-b border-[var(--color-rule,rgba(255,255,255,0.06))]">
                  {project.thumbnailUrl ? (
                    <img
                      src={project.thumbnailUrl}
                      alt={project.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-[var(--color-muted,#64748b)] gap-1.5">
                      <Layers className="w-6 h-6 opacity-40" />
                      <span className="text-[10px] font-mono">空白工程</span>
                    </div>
                  )}

                  {/* Node count & Demo pill */}
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    <div className="px-2 py-0.5 rounded bg-[var(--color-paper,#0b0d13)]/90 backdrop-blur-sm border border-[var(--color-rule,rgba(255,255,255,0.1))] text-[10px] font-mono text-[var(--color-ink-2,#cbd5e1)] flex items-center gap-1">
                      <Layers className="w-3 h-3 text-[var(--color-muted,#94a3b8)]" />
                      <span>{project.nodeCount || 0} 节点</span>
                    </div>
                    {isDemo && (
                      <span className="px-1.5 py-0.5 rounded bg-[var(--color-accent,#f59e0b)] text-[var(--color-accent-ink,#1a1306)] text-[9px] font-bold">
                        官方示范
                      </span>
                    )}
                  </div>

                  {/* Action buttons: Clone, Edit, Delete */}
                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                    <button
                      onClick={(e) => handleClone(e, project.id, project.name)}
                      className="p-1.5 rounded bg-[var(--color-paper,#0b0d13)]/90 hover:bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.15))] text-[var(--color-muted,#94a3b8)] hover:text-white transition-colors"
                      title="克隆工程"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => handleOpenEdit(e, project.id, project.name, project.description)}
                      className="p-1.5 rounded bg-[var(--color-paper,#0b0d13)]/90 hover:bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.15))] text-[var(--color-muted,#94a3b8)] hover:text-white transition-colors"
                      title="重命名"
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                    {!isDemo && (
                      <button
                        onClick={(e) => handleDelete(e, project.id, project.name)}
                        className="p-1.5 rounded bg-[var(--color-paper,#0b0d13)]/90 hover:bg-[var(--color-bad-soft,#3f1515)] border border-[var(--color-rule,rgba(255,255,255,0.15))] text-[var(--color-muted,#94a3b8)] hover:text-[var(--color-bad,#f87171)] transition-colors"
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
                    <h3 className="font-medium text-[var(--color-ink,#f1f5f9)] text-xs group-hover:text-[var(--color-accent,#f59e0b)] transition-colors truncate">
                      {project.name}
                    </h3>
                    <p className="text-[11px] text-[var(--color-muted,#94a3b8)] line-clamp-2 mt-1 leading-relaxed">
                      {project.description || '未添加描述'}
                    </p>

                    {/* Features Tags for Demo */}
                    {isDemo && (
                      <div className="flex flex-wrap gap-1 mt-2.5">
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-[var(--color-paper-3,#11141c)] text-[var(--color-cool,#38bdf8)] border border-[var(--color-rule,rgba(255,255,255,0.08))] font-mono">
                          变体时空机
                        </span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-[var(--color-paper-3,#11141c)] text-[var(--color-accent,#f59e0b)] border border-[var(--color-rule,rgba(255,255,255,0.08))] font-mono">
                          调色板和弦
                        </span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-[var(--color-paper-3,#11141c)] text-[var(--color-ok,#10b981)] border border-[var(--color-rule,rgba(255,255,255,0.08))] font-mono">
                          智能画框
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 mt-3 border-t border-[var(--color-rule,rgba(255,255,255,0.06))] text-[10px] text-[var(--color-muted,#64748b)] font-mono">
                    <div className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[var(--color-muted,#64748b)]" />
                      <span>
                        {new Date(project.updatedAt).toLocaleDateString()}
                      </span>
                    </div>

                    <span className="text-[var(--color-ink-2,#cbd5e1)] group-hover:text-[var(--color-accent,#f59e0b)] flex items-center gap-0.5 transition-colors">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-[var(--color-paper-2,#161a24)] border border-[var(--color-rule,rgba(255,255,255,0.15))] rounded-xl p-5 shadow-2xl relative">
            <h2 className="text-sm font-semibold text-[var(--color-ink,#f1f5f9)] mb-1">新建无限画布工程</h2>
            <p className="text-xs text-[var(--color-muted,#94a3b8)] mb-5">
              为您的创作空间指定一个项目名称与可选的描述。
            </p>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="text-xs text-[var(--color-ink-2,#cbd5e1)] font-medium">工程名称</label>
                <input
                  type="text"
                  autoFocus
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="例如：赛博朋克概念设计、产品广告图谱..."
                  className="mt-1.5 w-full bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.1))] rounded-lg px-3 py-2 text-xs text-[var(--color-ink,#f1f5f9)] placeholder-[var(--color-muted,#64748b)] focus:outline-none focus:border-[var(--color-rule-2,#94a3b8)] transition-colors"
                />
              </div>

              <div>
                <label className="text-xs text-[var(--color-ink-2,#cbd5e1)] font-medium">工程备注与目标 (选填)</label>
                <textarea
                  value={newProjectDesc}
                  onChange={(e) => setNewProjectDesc(e.target.value)}
                  placeholder="描述此画布的主要探索方向或创作目标..."
                  rows={3}
                  className="mt-1.5 w-full bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.1))] rounded-lg px-3 py-2 text-xs text-[var(--color-ink,#f1f5f9)] placeholder-[var(--color-muted,#64748b)] focus:outline-none focus:border-[var(--color-rule-2,#94a3b8)] transition-colors resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--color-rule,rgba(255,255,255,0.1))]">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3.5 py-1.5 rounded-lg text-xs text-[var(--color-muted,#94a3b8)] hover:text-white hover:bg-[var(--color-paper-3,#11141c)] transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-[var(--color-accent,#f59e0b)] text-[var(--color-accent-ink,#1a1306)] text-xs font-semibold hover:opacity-95 transition-opacity active:scale-[0.98]"
                >
                  创建并进入画布
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Project Info Modal */}
      {editProjectData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-[var(--color-paper-2,#161a24)] border border-[var(--color-rule,rgba(255,255,255,0.15))] rounded-xl p-5 shadow-2xl relative">
            <h2 className="text-sm font-semibold text-[var(--color-ink,#f1f5f9)] mb-1">修改工程信息</h2>
            <p className="text-xs text-[var(--color-muted,#94a3b8)] mb-5">
              更新工程的显示名称与描述备注。
            </p>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div>
                <label className="text-xs text-[var(--color-ink-2,#cbd5e1)] font-medium">画布工程名称</label>
                <input
                  type="text"
                  autoFocus
                  value={editProjectData.name}
                  onChange={(e) => setEditProjectData({ ...editProjectData, name: e.target.value })}
                  className="mt-1.5 w-full bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.1))] rounded-lg px-3 py-2 text-xs text-[var(--color-ink,#f1f5f9)] placeholder-[var(--color-muted,#64748b)] focus:outline-none focus:border-[var(--color-rule-2,#94a3b8)] transition-colors"
                />
              </div>

              <div>
                <label className="text-xs text-[var(--color-ink-2,#cbd5e1)] font-medium">工程备注与目标 (选填)</label>
                <textarea
                  value={editProjectData.desc}
                  onChange={(e) => setEditProjectData({ ...editProjectData, desc: e.target.value })}
                  rows={3}
                  className="mt-1.5 w-full bg-[var(--color-paper-3,#11141c)] border border-[var(--color-rule,rgba(255,255,255,0.1))] rounded-lg px-3 py-2 text-xs text-[var(--color-ink,#f1f5f9)] placeholder-[var(--color-muted,#64748b)] focus:outline-none focus:border-[var(--color-rule-2,#94a3b8)] transition-colors resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--color-rule,rgba(255,255,255,0.1))]">
                <button
                  type="button"
                  onClick={() => setEditProjectData(null)}
                  className="px-3.5 py-1.5 rounded-lg text-xs text-[var(--color-muted,#94a3b8)] hover:text-white hover:bg-[var(--color-paper-3,#11141c)] transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-[var(--color-accent,#f59e0b)] text-[var(--color-accent-ink,#1a1306)] text-xs font-semibold hover:opacity-95 transition-opacity active:scale-[0.98]"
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
