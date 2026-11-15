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
  Laptop,
  Copy,
  Edit2,
  RefreshCw,
  Star,
  FileImage,
  StickyNote,
  GitBranch,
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
    toast('✨ 新画布工程创建成功！', 'success');
    openProject(id);
  };

  const handleClone = async (e: React.MouseEvent, id: string, name: string) => {
    e.stopPropagation();
    const newId = await cloneProject(id);
    if (newId) {
      toast(`📋 已成功克隆工程「${name}」为副本！`, 'success');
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
    toast('✨ 工程信息已成功更新！', 'success');
    setEditProjectData(null);
  };

  const handleDelete = async (e: React.MouseEvent, id: string, name: string) => {
    e.stopPropagation();
    if (confirm(`确定要彻底删除工程「${name}」吗？`)) {
      await deleteProject(id);
      toast('工程已从本地数据库移除', 'info');
    }
  };

  const handleOpenDemo = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    await openDemoProject();
    toast('🚀 已载入最新全特性官方演示画布！', 'success');
  };

  const handleResetDemo = async () => {
    await resetStarterProject();
    toast('🔄 演示工程数据已成功重置为最新全量版本！', 'info');
  };

  const filteredProjects = projects.filter((p) =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (p.description && p.description.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="relative min-h-screen w-full flex flex-col p-6 md:p-8 max-w-7xl mx-auto z-10 select-none">
      {/* Top Navbar */}
      <header className="flex items-center justify-between py-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-600 to-indigo-400 flex items-center justify-center shadow-lg shadow-indigo-600/30">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white flex items-center gap-2">
              <span>AI 无限画布桌面工作台</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                v1.2 Pro
              </span>
            </h1>
            <p className="text-xs text-slate-400">
              本地优先 · 空间化文生图与图生图演化 · MCP 宿主协同
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setSettingsOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-300 hover:text-white transition-all shadow-md"
          >
            <Settings className="w-4 h-4" />
            <span>换肤与设置</span>
          </button>

          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-all shadow-lg shadow-indigo-600/30 active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>新建画布</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="mt-6 space-y-6">
        {/* Featured Showcase Hero Banner (最新高级功能全景导览与直达) */}
        <div className="relative rounded-3xl p-6 bg-gradient-to-r from-indigo-950/80 via-purple-950/60 to-slate-900/90 border border-indigo-500/40 backdrop-blur-2xl shadow-2xl overflow-hidden">
          <div className="absolute -top-24 -right-24 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
          
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-indigo-500 to-pink-500 text-white text-[11px] font-bold tracking-wide shadow-md">
                  ✨ 全新升级 · v1.2 全景就绪
                </span>
                <h2 className="text-xl font-bold text-white tracking-tight">
                  空间化视觉探索全面进化
                </h2>
              </div>
              <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                搭载历史变体时光机、灵感便签注释、血统演化徽章、全画布 2x 海报印刷级导出、智能画框与 4K 动态视频壁纸！所有特性均已在演示工程中预装就绪。
              </p>

              {/* 6 大功能特性徽章 */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 pt-1">
                <div className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-[11px] text-indigo-200 flex items-center gap-1.5 shadow-sm">
                  <span>🎞️</span>
                  <span>变体轮播 V1/3</span>
                </div>
                <div className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-[11px] text-amber-200 flex items-center gap-1.5 shadow-sm">
                  <span>📝</span>
                  <span>灵感便签便利贴</span>
                </div>
                <div className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-[11px] text-emerald-200 flex items-center gap-1.5 shadow-sm">
                  <span>🌿</span>
                  <span>血统演化徽章</span>
                </div>
                <div className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-[11px] text-pink-200 flex items-center gap-1.5 shadow-sm">
                  <span>🖼️</span>
                  <span>2x 海报导出</span>
                </div>
                <div className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-[11px] text-purple-200 flex items-center gap-1.5 shadow-sm">
                  <span>📦</span>
                  <span>智能画框编组</span>
                </div>
                <div className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-[11px] text-sky-200 flex items-center gap-1.5 shadow-sm">
                  <span>🎬</span>
                  <span>动态视频壁纸</span>
                </div>
              </div>
            </div>

            {/* 核心直达按钮 */}
            <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
              <button
                onClick={() => handleOpenDemo()}
                className="px-5 py-3 rounded-2xl bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-600 hover:from-indigo-400 hover:via-purple-500 hover:to-pink-500 text-white font-bold text-xs shadow-xl shadow-indigo-600/30 flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 transition-all"
              >
                <Sparkles className="w-4 h-4 text-amber-200 animate-pulse" />
                <span>⚡ 立即体验最新全特性演示画布</span>
              </button>

              <button
                onClick={handleResetDemo}
                className="px-4 py-2 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-xs font-medium flex items-center justify-center gap-2 transition-all"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
                <span>重置并同步演示工程数据</span>
              </button>
            </div>
          </div>
        </div>

        {/* Search and Stats bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索画布工程..."
              className="w-full bg-slate-900/80 border border-white/10 rounded-2xl pl-10 pr-4 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-all backdrop-blur-xl"
            />
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-400">
            <span>总计 {projects.length} 个画布工程</span>
            <span>·</span>
            <span className="flex items-center gap-1 text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block shadow-[0_0_8px_#34d399]" />
              本地存储已就绪 (SQLite/IndexedDB)
            </span>
          </div>
        </div>

        {/* Project Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {/* New Project Quick Trigger Card */}
          <div
            onClick={() => setShowCreateModal(true)}
            className="group min-h-[250px] rounded-3xl border-2 border-dashed border-white/15 hover:border-indigo-500/60 bg-slate-900/30 hover:bg-indigo-950/20 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-all duration-300 hover:scale-[1.02]"
          >
            <div className="w-14 h-14 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 group-hover:scale-110 group-hover:bg-indigo-600 group-hover:text-white transition-all shadow-lg shadow-indigo-600/10 mb-4">
              <FolderPlus className="w-7 h-7" />
            </div>
            <h3 className="font-semibold text-slate-200 text-sm mb-1 group-hover:text-indigo-300 transition-colors">
              + 新建无限画布工程
            </h3>
            <p className="text-xs text-slate-500 max-w-[200px]">
              开启新的二维视觉创作空间，支持多节点拓扑连线与多模态出图
            </p>
          </div>

          {/* Existing Project Cards */}
          {filteredProjects.map((project) => {
            const isDemo = project.id === 'proj-starter-demo';
            return (
              <div
                key={project.id}
                onClick={() => (isDemo ? handleOpenDemo() : openProject(project.id))}
                className={`group relative rounded-3xl bg-slate-900/80 hover:bg-slate-900/95 border ${
                  isDemo
                    ? 'border-indigo-500/50 shadow-indigo-500/10 hover:border-indigo-400'
                    : 'border-white/10 hover:border-indigo-500/50'
                } backdrop-blur-xl overflow-hidden shadow-2xl flex flex-col cursor-pointer transition-all duration-300 hover:scale-[1.02]`}
              >
                {/* Thumbnail Container */}
                <div className="relative w-full h-40 bg-slate-950/80 overflow-hidden flex items-center justify-center">
                  {project.thumbnailUrl ? (
                    <img
                      src={project.thumbnailUrl}
                      alt={project.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-slate-600 gap-2">
                      <Layers className="w-8 h-8 opacity-40" />
                      <span className="text-[11px]">暂无缩略图 (新建工程)</span>
                    </div>
                  )}

                  {/* Node count & Demo pill */}
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <div className="px-2.5 py-1 rounded-full bg-slate-950/80 backdrop-blur-md border border-white/10 text-[10px] font-mono text-slate-300 flex items-center gap-1.5 shadow-lg">
                      <Layers className="w-3 h-3 text-indigo-400" />
                      <span>{project.nodeCount || 0} 个节点</span>
                    </div>
                    {isDemo && (
                      <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-indigo-500 text-white text-[9px] font-bold shadow-md">
                        🌟 官方示范
                      </span>
                    )}
                  </div>

                  {/* Action buttons: Clone, Edit, Delete */}
                  <div className="absolute top-3 right-3 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={(e) => handleClone(e, project.id, project.name)}
                      className="p-1.5 rounded-full bg-slate-950/80 hover:bg-indigo-600 backdrop-blur-md border border-white/10 text-slate-300 hover:text-white transition-colors shadow-lg"
                      title="克隆/复制此工程"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => handleOpenEdit(e, project.id, project.name, project.description)}
                      className="p-1.5 rounded-full bg-slate-950/80 hover:bg-amber-600 backdrop-blur-md border border-white/10 text-slate-300 hover:text-white transition-colors shadow-lg"
                      title="重命名与编辑信息"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    {!isDemo && (
                      <button
                        onClick={(e) => handleDelete(e, project.id, project.name)}
                        className="p-1.5 rounded-full bg-slate-950/80 hover:bg-rose-600 backdrop-blur-md border border-white/10 text-slate-400 hover:text-white transition-colors shadow-lg"
                        title="删除工程"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Card Footer Info */}
                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-semibold text-slate-100 text-sm group-hover:text-indigo-300 transition-colors truncate">
                      {project.name}
                    </h3>
                    <p className="text-xs text-slate-400 line-clamp-2 mt-1 leading-relaxed">
                      {project.description || '未填写描述'}
                    </p>

                    {/* Features Tags for Demo */}
                    {isDemo && (
                      <div className="flex flex-wrap gap-1 mt-2.5">
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                          🎞️ 变体 V1/3
                        </span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                          📝 便签
                        </span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30">
                          📦 画框
                        </span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          🌿 演化徽章
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 mt-3 border-t border-white/5 text-[11px] text-slate-500">
                    <div className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>
                        {new Date(project.updatedAt).toLocaleDateString()} {new Date(project.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <span className="text-indigo-400 group-hover:translate-x-1 transition-transform flex items-center gap-0.5">
                      <span>进入画布</span>
                      <ExternalLink className="w-3 h-3" />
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-white/10 rounded-3xl p-6 shadow-2xl relative">
            <h2 className="text-lg font-bold text-white mb-2">新建无限画布工程</h2>
            <p className="text-xs text-slate-400 mb-6">
              为您的新灵感设定一个项目名称，即可开始自由拖拽与生图。
            </p>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="text-xs text-slate-300 font-medium">工程名称</label>
                <input
                  type="text"
                  autoFocus
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="例如：赛博朋克概念设计、产品广告图谱..."
                  className="mt-1.5 w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
                />
              </div>

              <div>
                <label className="text-xs text-slate-300 font-medium">工程备注与目标 (选填)</label>
                <textarea
                  value={newProjectDesc}
                  onChange={(e) => setNewProjectDesc(e.target.value)}
                  placeholder="描述此画布的主要探索方向或创作目标..."
                  rows={3}
                  className="mt-1.5 w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white shadow-lg shadow-indigo-600/30 transition-all"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-white/10 rounded-3xl p-6 shadow-2xl relative">
            <h2 className="text-lg font-bold text-white mb-2">修改工程信息</h2>
            <p className="text-xs text-slate-400 mb-6">
              更新工程的显示名称与描述备注。
            </p>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div>
                <label className="text-xs text-slate-300 font-medium">画布工程名称</label>
                <input
                  type="text"
                  autoFocus
                  value={editProjectData.name}
                  onChange={(e) => setEditProjectData({ ...editProjectData, name: e.target.value })}
                  className="mt-1.5 w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
                />
              </div>

              <div>
                <label className="text-xs text-slate-300 font-medium">工程备注与目标 (选填)</label>
                <textarea
                  value={editProjectData.desc}
                  onChange={(e) => setEditProjectData({ ...editProjectData, desc: e.target.value })}
                  rows={3}
                  className="mt-1.5 w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setEditProjectData(null)}
                  className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white shadow-lg shadow-indigo-600/30 transition-all"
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
