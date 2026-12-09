import React, { useState, useEffect, useRef } from 'react';
import { CanvasImage } from '../common/CanvasImage';
import { useReactFlow } from '@xyflow/react';
import {
  Search,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  CornerDownLeft,
  X,
  Box,
  StickyNote,
  Star,
  Image as ImageIcon,
} from 'lucide-react';
import { BrandMark } from '../common/BrandMark';
import { useCanvasStore } from '../../store/canvasStore';
import { useToast } from '../common/Toast';

interface CanvasSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CanvasSearchModal: React.FC<CanvasSearchModalProps> = ({ isOpen, onClose }) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [filterType, setFilterType] = useState<'all' | 'favorites' | 'images' | 'frames' | 'notes'>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  const nodes = useCanvasStore((s) => s.nodes);
  const setSelectedNodeId = useCanvasStore((s) => s.setSelectedNodeId);
  const { setCenter } = useReactFlow();
  const { toast } = useToast();

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setFilterType('all');
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const filteredNodes = nodes.filter((n) => {
    // Type filter
    if (filterType === 'favorites' && !n.data?.isFavorite) return false;
    if (filterType === 'images' && n.type !== 'imageNode') return false;
    if (filterType === 'frames' && n.type !== 'groupFrameNode') return false;
    if (filterType === 'notes' && n.type !== 'stickyNoteNode') return false;

    if (!query.trim()) return true;
    const q = query.toLowerCase();
    const titleMatch = (n.data?.title as string || '').toLowerCase().includes(q);
    const promptMatch = (n.data?.params?.prompt as string || '').toLowerCase().includes(q);
    const contentMatch = (n.data?.content as string || '').toLowerCase().includes(q);
    const statusMatch = (n.data?.status as string || '').toLowerCase().includes(q);
    const ratioMatch = (n.data?.params?.aspectRatio as string || '').toLowerCase().includes(q);
    const isFrame = n.type === 'groupFrameNode';
    const isSticky = n.type === 'stickyNoteNode';
    const frameMatch = isFrame && ('画框'.includes(q) || 'frame'.includes(q));
    const stickyMatch = isSticky && ('便签'.includes(q) || 'note'.includes(q));
    return titleMatch || promptMatch || contentMatch || statusMatch || ratioMatch || frameMatch || stickyMatch;
  });

  const handleSelectNode = (nodeId: string) => {
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return;

    const width = (node.data?.width as number) || (node.style?.width as number) || 420;
    const height = (node.data?.height as number) || (node.style?.height as number) || 480;

    const centerX = node.position.x + width / 2;
    const centerY = node.position.y + height / 2;

    setCenter(centerX, centerY, { zoom: 0.95, duration: 600 });
    setSelectedNodeId(node.id);
    onClose();
    toast(`🎯 已定位至: 「${node.data?.title || '目标节点'}」`, 'success');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (filteredNodes.length > 0 ? (prev + 1) % filteredNodes.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filteredNodes.length > 0 ? (prev - 1 + filteredNodes.length) % filteredNodes.length : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredNodes[selectedIndex]) {
        handleSelectNode(filteredNodes[selectedIndex].id);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="搜索画布节点"
      className="studio-modal-scrim fixed inset-0 z-50 backdrop-blur-md flex items-start justify-center pt-6 px-4 select-none animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-[var(--r3)] bg-[var(--color-paper-2)] border border-[var(--color-rule)] overflow-hidden flex flex-col text-xs"
      >
        {/* Search Input Bar */}
        <div className="relative flex items-center px-4 py-3.5 border-b border-white/10 bg-slate-950/60">
          <Search className="w-4 h-4 text-neutral-300 shrink-0 mr-3" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="快速搜索节点标题、提示词、构图比例、状态... (支持 ↑↓ 切换，Enter 跳转)"
            className="w-full bg-transparent text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="p-1 rounded-md text-slate-400 hover:text-white mr-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 rounded bg-white/10 text-[10px] font-mono text-slate-400">
            ESC
          </kbd>
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-1.5 px-3 py-2 bg-slate-950/40 border-b border-white/5 overflow-x-auto">
          {[
            { id: 'all', label: '全部', icon: BrandMark },
            { id: 'favorites', label: '星标收藏', icon: Star, color: 'text-white' },
            { id: 'images', label: '生图节点', icon: ImageIcon, color: 'text-neutral-300' },
            { id: 'frames', label: '智能画框', icon: Box, color: 'text-neutral-300' },
            { id: 'notes', label: '灵感便签', icon: StickyNote, color: 'text-neutral-300' },
          ].map((item) => {
            const Icon = item.icon;
            const active = filterType === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setFilterType(item.id as any);
                  setSelectedIndex(0);
                }}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-medium transition-all ${
                  active
                    ? 'bg-white text-black font-semibold shadow-sm'
                    : 'bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white'
                }`}
              >
                <Icon className={`w-3 h-3 ${item.color && !active ? item.color : ''}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Results List */}
        <div className="max-h-[380px] overflow-y-auto divide-y divide-white/5 p-2">
          {filteredNodes.length === 0 ? (
            <div className="p-8 text-center text-slate-500 flex flex-col items-center gap-2">
              <BrandMark className="w-6 h-6 text-slate-600 opacity-60" />
              <span>未找到与「{query}」匹配的画布节点</span>
            </div>
          ) : (
            filteredNodes.map((n, idx) => {
              const isSelected = idx === selectedIndex;
              const isFrame = n.type === 'groupFrameNode';
              const isSticky = n.type === 'stickyNoteNode';
              const imgUrl = (n.data?.resultImageUrl as string) || (n.data?.params?.sourceImageUrl as string);
              const title = (n.data?.title as string) || (isFrame ? '智能画框' : isSticky ? '灵感便签' : '未命名节点');
              const prompt = (n.data?.params?.prompt as string) || (n.data?.content as string) || '';
              const ratio = (n.data?.params?.aspectRatio as string) || '1:1';
              const status = n.data?.status as string;

              return (
                <div
                  key={n.id}
                  onClick={() => handleSelectNode(n.id)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex items-center gap-3 p-2.5 rounded-2xl cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-white/[0.08] border border-white/60 text-white shadow-lg'
                      : 'hover:bg-white/5 border border-transparent text-slate-300'
                  }`}
                >
                  {/* Thumbnail or Icon */}
                  <div className="w-11 h-11 rounded-xl bg-slate-950/80 border border-white/10 overflow-hidden shrink-0 flex items-center justify-center">
                    {imgUrl ? (
                      <CanvasImage src={imgUrl} alt={title} className="w-full h-full object-cover" />
                    ) : isFrame ? (
                      <Box className="w-5 h-5 text-neutral-300" />
                    ) : isSticky ? (
                      <StickyNote className="w-5 h-5 text-neutral-300" />
                    ) : status === 'generating' ? (
                      <Loader2 className="w-5 h-5 text-neutral-300 animate-spin" />
                    ) : status === 'error' ? (
                      <AlertTriangle className="w-5 h-5 text-rose-400" />
                    ) : (
                      <Layers className="w-5 h-5 text-slate-500" />
                    )}
                  </div>

                  {/* Node Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-xs truncate">{title}</span>
                      {isFrame ? (
                        <span className="px-1.5 py-0.5 rounded text-[9px] bg-white/10 text-neutral-200 border border-white/20">
                          容器画框
                        </span>
                      ) : isSticky ? (
                        <span className="px-1.5 py-0.5 rounded text-[9px] bg-white/10 text-neutral-200 border border-white/20">
                          灵感便签
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded text-[9px] bg-white/10 text-slate-400 font-mono">
                          {ratio}
                        </span>
                      )}
                      {status === 'success' && (
                        <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                      )}
                      {Boolean(n.data?.isFavorite) && (
                        <Star className="w-3 h-3 text-white fill-current shrink-0" />
                      )}
                    </div>
                    {prompt && (
                      <p className="text-[11px] text-slate-400 truncate mt-0.5 font-normal">
                        {prompt}
                      </p>
                    )}
                  </div>

                  {/* Jump Action */}
                  <div className="flex items-center gap-1.5 shrink-0 pl-2">
                    {isSelected && (
                      <span className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white text-black text-[10px] font-semibold">
                        <span>跳转</span>
                        <CornerDownLeft className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer info */}
        <div className="flex items-center justify-between px-4 py-2 border-t border-white/10 bg-slate-950/40 text-[10px] text-slate-500">
          <span>共检索到 {filteredNodes.length} 个画布节点</span>
          <span>按 Enter 立即聚焦视口</span>
        </div>
      </div>
    </div>
  );
};
