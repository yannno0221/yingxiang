import React from 'react';
import { X, Keyboard, Sparkles } from 'lucide-react';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS = [
  {
    category: '画布漫游与视角',
    shortcuts: [
      { key: '空格 + 拖拽 / 鼠标中键', desc: '自由平移漫游无限画布' },
      { key: '鼠标滚轮', desc: '平滑缩放视口 (10% ~ 500%)' },
      { key: '双击空白处', desc: '在鼠标位置原地创建生图框' },
      { key: 'Ctrl + F / ⌘ + F', desc: '全局快速搜索并平滑聚焦节点' },
      { key: 'Ctrl + 0', desc: '重置视角至 100% 原始比例' },
    ],
  },
  {
    category: '节点空间操作',
    shortcuts: [
      { key: '右键点击', desc: '弹出上下文高阶操作菜单' },
      { key: 'Ctrl + G', desc: '将选中节点编组成智能画框容器 (Frame)' },
      { key: 'Ctrl + Shift + G', desc: '解散选中的画框编组 (保留内部节点)' },
      { key: 'Ctrl + Z / Ctrl + Y', desc: '全局撤销与重做画布操作快照' },
      { key: 'Ctrl + C / Ctrl + V', desc: '复制并粘贴所选节点数据' },
      { key: 'Ctrl + D', desc: '快速生成选中节点的微距副本' },
      { key: 'Delete / Backspace', desc: '删除当前选中的节点及其连线' },
      { key: 'Ctrl + Enter', desc: '立即触发当前输入框的生图任务' },
    ],
  },
  {
    category: '多模态 Agent 协同',
    shortcuts: [
      { key: 'Ctrl + J / ⌘ + J', desc: '展开或收折右侧灵感助手抽屉' },
      { key: '直接拖拽外部图片', desc: '从电脑将图片拖入画布，自动实例化节点' },
      { key: '点击卡片【填入画布】', desc: '选图自动拉出血统连线，未选图居中生成' },
    ],
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 select-none">
      <div className="w-full max-w-lg rounded-3xl bg-slate-900/95 border border-white/15 p-6 shadow-2xl animate-fade-in text-xs space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/10 text-white border border-white/20">
              <Keyboard className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-slate-100">高阶画布快捷键指南</h3>
              <p className="text-[11px] text-slate-400">掌握专业级键盘与鼠标空间交互流</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Shortcuts list */}
        <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
          {SHORTCUT_GROUPS.map((grp) => (
            <div key={grp.category} className="space-y-2">
              <h4 className="text-[11px] font-semibold text-neutral-300 uppercase tracking-wider">
                {grp.category}
              </h4>
              <div className="space-y-1.5">
                {grp.shortcuts.map((sc, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between py-1.5 px-3 rounded-xl bg-white/[0.03] border border-white/5"
                  >
                    <span className="text-slate-300">{sc.desc}</span>
                    <kbd className="px-2 py-0.5 rounded-lg bg-black/60 border border-white/20 text-white font-mono text-[11px]">
                      {sc.key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="pt-2 border-t border-white/10 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black font-semibold transition-all active:scale-95 shadow-sm"
          >
            了解并继续创作
          </button>
        </div>
      </div>
    </div>
  );
};
