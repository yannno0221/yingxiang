import React, { useRef, useState } from 'react';
import { BookOpen, Download, FileUp, Pencil, Plus, Power, Save, Trash2, X } from 'lucide-react';
import { AgentSkill } from '../../types';
import { useSettingsStore } from '../../store/settingsStore';
import { useToast } from '../common/Toast';
import { exportAgentSkillZip, importAgentSkillFiles, importAgentSkillZip, validateAgentSkillName, type SkillImportFile } from '../../services/agentSkills';
import { NativeBackendBridge, type NativeSkillFile, type SkillPickerMode } from '../../services/nativeBackendBridge';

interface AgentSkillsModalProps {
  onClose: () => void;
}

type SkillDraft = Pick<AgentSkill, 'name' | 'description' | 'instructions'>;

const emptyDraft: SkillDraft = { name: '', description: '', instructions: '' };

function createSkillId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `skill-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const AgentSkillsModal: React.FC<AgentSkillsModalProps> = ({ onClose }) => {
  const skills = useSettingsStore((state) => state.agentSkills || []);
  const updateSettings = useSettingsStore((state) => state.updateSettings);
  const { toast } = useToast();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<SkillDraft>(emptyDraft);
  const markdownInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const zipInput = useRef<HTMLInputElement>(null);

  const startNewSkill = () => {
    setEditingId(null);
    setDraft(emptyDraft);
  };

  const editSkill = (skill: AgentSkill) => {
    setEditingId(skill.id);
    setDraft({ name: skill.name, description: skill.description, instructions: skill.instructions });
  };

  const saveSkill = () => {
    const name = draft.name.trim();
    const instructions = draft.instructions.trim();
    if (!validateAgentSkillName(name)) {
      toast('技能名称需使用小写字母、数字和单个连字符（例如 image-review）', 'error');
      return;
    }
    if (!draft.description.trim() || draft.description.trim().length > 1024 || !instructions) {
      toast('请填写 1–1024 个字符的描述和技能指引', 'error');
      return;
    }

    const now = Date.now();
    const existing = skills.find((skill) => skill.id === editingId);
    const nextSkill: AgentSkill = {
      id: existing?.id || createSkillId(),
      name,
      description: draft.description.trim(),
      instructions,
      frontmatter: existing?.frontmatter,
      resources: existing?.resources || [],
      enabled: existing?.enabled ?? true,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    const nextSkills = existing
      ? skills.map((skill) => skill.id === existing.id ? nextSkill : skill)
      : [nextSkill, ...skills];
    void updateSettings({ agentSkills: nextSkills });
    setEditingId(null);
    setDraft(emptyDraft);
    toast(existing ? '技能已更新' : '技能已添加', 'success');
  };

  const toggleSkill = (id: string) => {
    const nextSkills = skills.map((skill) => skill.id === id
      ? { ...skill, enabled: !skill.enabled, updatedAt: Date.now() }
      : skill);
    void updateSettings({ agentSkills: nextSkills });
  };

  const removeSkill = (id: string) => {
    const removed = skills.find((skill) => skill.id === id);
    void updateSettings({ agentSkills: skills.filter((skill) => skill.id !== id) });
    if (editingId === id) startNewSkill();
    toast(removed ? `已删除技能「${removed.name}」` : '技能已删除', 'info');
  };

  const persistImportedSkill = (imported: AgentSkill) => {
    const nextSkills = [imported, ...skills.filter((skill) => skill.name !== imported.name)];
    void updateSettings({ agentSkills: nextSkills });
    toast(`已导入技能「${imported.name}」及 ${imported.resources?.length || 0} 个资源文件`, 'success');
  };

  const importSkillFiles = async (files: SkillImportFile[]) => {
    if (!files.length) return;
    try {
      const imported = await importAgentSkillFiles(files);
      persistImportedSkill(imported);
    } catch (error) {
      toast(error instanceof Error ? error.message : '无法读取该技能包', 'error');
    }
  };

  const importNativeSelection = async (mode: SkillPickerMode) => {
    try {
      const selection = await NativeBackendBridge.selectSkillFiles(mode);
      if (!selection?.length) return;
      const files: SkillImportFile[] = selection.map((entry: NativeSkillFile) => {
        if (entry.base64.length > 22 * 1024 * 1024) throw new Error('单个技能资源超过 16 MiB 限制。');
        const binary = atob(entry.base64);
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
        const lower = entry.path.toLowerCase();
        const type = lower.endsWith('.json') ? 'application/json'
          : /\.(md|txt|ya?ml|csv|xml|toml|ini|py|js|jsx|mjs|cjs|ts|tsx|sh|bat|cmd|ps1)$/i.test(lower) ? 'text/plain'
          : 'application/octet-stream';
        const name = entry.path.split('/').pop() || 'resource';
        return { path: entry.path, file: new File([bytes], name, { type }) };
      });
      await importSkillFiles(files);
    } catch (error) {
      toast(error instanceof Error ? error.message : '无法读取该技能包', 'error');
    }
  };

  const handlePickFiles = () => {
    if (NativeBackendBridge.hasSkillPicker) void importNativeSelection('files');
    else markdownInput.current?.click();
  };

  const handlePickFolder = () => {
    if (NativeBackendBridge.hasSkillPicker) void importNativeSelection('folder');
    else folderInput.current?.click();
  };

  const importMarkdown = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) await importSkillFiles([{ path: file.name, file }]);
  };

  const importFolder = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    event.target.value = '';
    if (files) await importSkillFiles(Array.from(files).map((file) => ({ path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name, file })));
  };

  const importZip = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      persistImportedSkill(await importAgentSkillZip(file));
    } catch (error) {
      toast(error instanceof Error ? error.message : '无法读取该 ZIP 技能包', 'error');
    }
  };

  const exportSkill = async (skill: AgentSkill) => {
    try {
      const blob = await exportAgentSkillZip(skill);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${skill.name}.zip`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast('已导出完整技能 ZIP 包', 'success');
    } catch {
      toast('导出技能包失败', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-label="助手技能管理" className="flex max-h-[min(780px,92vh)] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0b0d13] text-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="rounded-md border border-white/15 bg-white/[0.06] p-2"><BookOpen className="h-4 w-4" /></div>
            <div>
              <h2 className="text-sm font-semibold">助手技能</h2>
              <p className="mt-0.5 text-[11px] text-neutral-500">管理符合 Agent Skills 规范的技能包 · 已启用 {skills.filter((skill) => skill.enabled).length}/{skills.length}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭技能管理" className="rounded-md p-2 text-neutral-400 hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>
        </header>

        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
          <p className="text-[11px] text-neutral-500">支持 SKILL.md、完整文件夹和 ZIP；references/ 文本会作为参考上下文，资源可随 ZIP 导出。</p>
          <div className="flex shrink-0 items-center gap-2">
            <input ref={markdownInput} type="file" accept=".md,text/markdown" className="hidden" onChange={(event) => void importMarkdown(event)} />
            <input ref={folderInput} type="file" multiple className="hidden" {...({ webkitdirectory: '', directory: '' } as any)} onChange={(event) => void importFolder(event)} />
            <input ref={zipInput} type="file" accept=".zip,application/zip" className="hidden" onChange={(event) => void importZip(event)} />
            <button type="button" onClick={handlePickFiles} className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-1.5 text-[10px] text-neutral-300 hover:bg-white/10"><FileUp className="h-3 w-3" />导入文件</button>
            <button type="button" onClick={handlePickFolder} className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-1.5 text-[10px] text-neutral-300 hover:bg-white/10">导入文件夹</button>
            <button type="button" onClick={() => zipInput.current?.click()} className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-1.5 text-[10px] text-neutral-300 hover:bg-white/10">导入 ZIP</button>
            <button type="button" onClick={startNewSkill} className="inline-flex items-center gap-1.5 rounded-md bg-white px-2.5 py-1.5 text-[10px] font-semibold text-black hover:bg-neutral-200"><Plus className="h-3 w-3" />新建技能</button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 gap-0 md:grid-cols-[0.9fr_1.1fr]">
          <div className="min-h-48 overflow-y-auto border-b border-white/10 p-3 md:border-b-0 md:border-r">
            {skills.length ? skills.map((skill) => (
              <article key={skill.id} className={`mb-2 rounded-lg border p-3 ${editingId === skill.id ? 'border-white/50 bg-white/[0.06]' : 'border-white/10 bg-white/[0.02]'}`}>
                <div className="flex items-start gap-2.5">
                  <button type="button" aria-label={`${skill.enabled ? '停用' : '启用'}技能 ${skill.name}`} aria-pressed={skill.enabled} onClick={() => toggleSkill(skill.id)} title={skill.enabled ? '点击停用' : '点击启用'} className={`mt-0.5 rounded border p-1.5 ${skill.enabled ? 'border-white bg-white text-black' : 'border-white/15 text-neutral-500 hover:text-white'}`}><Power className="h-3 w-3" /></button>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-xs font-medium">{skill.name}</h3>
                    <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-neutral-500">{skill.description || skill.instructions}</p>
                    <p className="mt-2 font-mono text-[9px] uppercase tracking-wider text-neutral-600">{skill.enabled ? 'Enabled' : 'Disabled'}</p>
                  </div>
                </div>
                <div className="mt-2 flex justify-end gap-1 border-t border-white/[0.06] pt-2">
                  <button type="button" aria-label={`编辑技能 ${skill.name}`} onClick={() => editSkill(skill)} className="rounded p-1.5 text-neutral-400 hover:bg-white/10 hover:text-white"><Pencil className="h-3 w-3" /></button>
                  <button type="button" aria-label={`导出技能 ${skill.name}`} onClick={() => exportSkill(skill)} className="rounded p-1.5 text-neutral-400 hover:bg-white/10 hover:text-white"><Download className="h-3 w-3" /></button>
                  <button type="button" aria-label={`删除技能 ${skill.name}`} onClick={() => removeSkill(skill.id)} className="rounded p-1.5 text-neutral-400 hover:bg-white/10 hover:text-white"><Trash2 className="h-3 w-3" /></button>
                </div>
              </article>
            )) : <div className="flex h-full min-h-48 flex-col items-center justify-center text-center"><BookOpen className="mb-3 h-5 w-5 text-neutral-600" /><p className="text-xs text-neutral-400">还没有自定义技能</p><p className="mt-1 max-w-52 text-[10px] leading-relaxed text-neutral-600">导入已有的 SKILL.md，或新建一份任务指引。</p></div>}
          </div>

          <div className="min-h-0 overflow-y-auto p-4">
            <div className="mb-4 flex items-center justify-between"><div><h3 className="text-xs font-semibold">{editingId ? '编辑技能' : '新建技能'}</h3><p className="mt-1 text-[10px] text-neutral-500">技能使用 Agent Skills 目录结构；仅注入指引与 references/ 文本，不执行随包脚本。</p></div>{editingId && <button type="button" onClick={startNewSkill} className="text-[10px] text-neutral-500 hover:text-white">取消编辑</button>}</div>
            <label className="mb-3 block text-[10px] text-neutral-400">名称<input value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} placeholder="例如：image-review" className="mt-1.5 w-full rounded-md border border-white/10 bg-black/35 px-3 py-2 text-xs text-white outline-none placeholder:text-neutral-700 focus:border-white/35" /></label>
            <label className="mb-3 block text-[10px] text-neutral-400">描述<input value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} placeholder="必填，最多 1024 字；说明技能适用场景" className="mt-1.5 w-full rounded-md border border-white/10 bg-black/35 px-3 py-2 text-xs text-white outline-none placeholder:text-neutral-700 focus:border-white/35" /></label>
            <label className="block text-[10px] text-neutral-400">技能指引<textarea value={draft.instructions} onChange={(event) => setDraft((current) => ({ ...current, instructions: event.target.value }))} placeholder="写下助手应该遵循的流程、注意事项和输出格式…" rows={12} className="mt-1.5 w-full resize-y rounded-md border border-white/10 bg-black/35 px-3 py-2.5 font-mono text-[11px] leading-relaxed text-white outline-none placeholder:font-sans placeholder:text-neutral-700 focus:border-white/35" /></label>
            <button type="button" onClick={saveSkill} className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-2 text-[10px] font-semibold text-black hover:bg-neutral-200"><Save className="h-3 w-3" />{editingId ? '保存修改' : '添加技能'}</button>
          </div>
        </div>
      </section>
    </div>
  );
};
