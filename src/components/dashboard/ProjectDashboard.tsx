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
} from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useToast } from '../common/Toast';

export const ProjectDashboard: React.FC = () => {
  const projects = useProjectStore((s) => s.projects);
  const loadProjects = useProjectStore((s) => s.loadProjects);
  const createProject = useProjectStore((s) => s.createProject);
  const openProject = useProjectStore((s) => s.openProject);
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

  const filteredProjects = projects.filter((p) =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (p.description && p.description.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="relative min-h-screen w-full flex flex-col p-8 max-w-7xl mx-auto z-10 select-none">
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
                v1.0 Pro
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
      <div className="mt-8 space-y-6">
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
          {filteredProjects.map((project) => (
            <div
              key={project.id}
              onClick={() => openProject(project.id)}
              className="group relative rounded-3xl bg-slate-900/80 hover:bg-slate-900/95 border border-white/10 hover:border-indigo-500/50 backdrop-blur-xl overflow-hidden shadow-2xl flex flex-col cursor-pointer transition-all duration-300 hover:scale-[1.02] hover:shadow-indigo-500/10"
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

                {/* Node count pill */}
                <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-slate-950/80 backdrop-blur-md border border-white/10 text-[10px] font-mono text-slate-300 flex items-center gap-1.5 shadow-lg">
                  <Layers className="w-3 h-3 text-indigo-400" />
                  <span>{project.nodeCount || 0} 个节点</span>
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
                  <button
                    onClick={(e) => handleDelete(e, project.id, project.name)}
                    className="p-1.5 rounded-full bg-slate-950/80 hover:bg-rose-600 backdrop-blur-md border border-white/10 text-slate-400 hover:text-white transition-colors shadow-lg"
                    title="删除工程"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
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
                </div>

                <div className="flex items-center justify-between pt-3 mt-3 border-t border-white/5 text-[11px] text-slate-500">
                  <div className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>
                      {new Date(project.updatedAt).toLocaleDateString()} {new Date(project.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  <span className="text-indigo-400 group-hover:translate-x-1 transition-transform flex items-center gap-0.5">
                    进入画布 →
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Edit Project Modal */}
      {editProjectData && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleEditSubmit}
            className="w-full max-w-md rounded-3xl bg-slate-900 border border-white/20 p-6 space-y-4 shadow-2xl animate-fade-in"
          >
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <h3 className="font-semibold text-base text-slate-100 flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-amber-400" />
                <span>编辑工程信息</span>
              </h3>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-300 font-medium">工程名称</label>
              <input
                type="text"
                autoFocus
                value={editProjectData.name}
                onChange={(e) => setEditProjectData({ ...editProjectData, name: e.target.value })}
                placeholder="工程名称..."
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500 transition-all"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-300 font-medium">工程备注与目标 (选填)</label>
              <textarea
                value={editProjectData.desc}
                onChange={(e) => setEditProjectData({ ...editProjectData, desc: e.target.value })}
                placeholder="记录本次创作的主题构思、艺术流派或客户需求..."
                rows={3}
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500 transition-all resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3">
              <button
                type="button"
                onClick={() => setEditProjectData(null)}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-slate-400 font-medium transition-colors"
              >
                取消
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white shadow-lg shadow-amber-600/30 transition-all active:scale-95"
              >
                保存修改
              </button>
            </div>
          </form>
        </div>
      )}

      {/* New Project Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-md rounded-3xl bg-slate-900 border border-white/20 p-6 space-y-4 shadow-2xl animate-fade-in"
          >
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <h3 className="font-semibold text-base text-slate-100 flex items-center gap-2">
                <FolderPlus className="w-5 h-5 text-indigo-400" />
                <span>新建无限画布工程</span>
              </h3>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-300 font-medium">画布工程名称</label>
              <input
                type="text"
                autoFocus
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                placeholder="例如: 赛博概念海报系列 / 人设立绘演化..."
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-all"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-300 font-medium">工程备注与目标 (选填)</label>
              <textarea
                value={newProjectDesc}
                onChange={(e) => setNewProjectDesc(e.target.value)}
                placeholder="记录本次创作的主题构思、艺术流派或客户需求..."
                rows={3}
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-all resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-slate-400 font-medium transition-colors"
              >
                取消
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white shadow-lg shadow-indigo-600/30 transition-all active:scale-95"
              >
                立即创建并进入
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
