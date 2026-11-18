import React, { useState, useMemo } from 'react';
import {
  X,
  Search,
  Download,
  Copy,
  Plus,
  Star,
  Check,
  Images,
  ExternalLink,
  Filter,
} from 'lucide-react';
import { useCanvasStore } from '../../store/canvasStore';
import { useToast } from '../common/Toast';
import { ImageProcessor } from '../../services/imageProcessor';
import { PlaceholderGenerator } from '../../services/placeholderGenerator';
import { ImageCacheService } from '../../services/imageCache';

interface HistoryGalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface GalleryAssetItem {
  id: string;
  url: string;
  prompt: string;
  nodeTitle: string;
  nodeId: string;
  model?: string;
  timestamp: number;
  isFavorite?: boolean;
}

export const HistoryGalleryModal: React.FC<HistoryGalleryModalProps> = ({
  isOpen,
  onClose,
  }) => {
  const nodes = useCanvasStore((s) => s.nodes);
  const addNode = useCanvasStore((s) => s.addNode);
  const { toast } = useToast();

  const [searchQuery, setSearchQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [previewItem, setPreviewItem] = useState<GalleryAssetItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Aggregate and deduplicate all assets across nodes, variations, and references
  const allAssets = useMemo(() => {
    const list: GalleryAssetItem[] = [];
    const seenUrls = new Set<string>();

    nodes.forEach((node) => {
      const data = node.data as any;
      if (!data) return;

      // 1. Result Image
      if (data.resultImageUrl && !seenUrls.has(data.resultImageUrl)) {
        seenUrls.add(data.resultImageUrl);
        list.push({
          id: `asset_${node.id}_res`,
          url: data.resultImageUrl,
          prompt: data.params?.prompt || data.title || '',
          nodeTitle: data.title || '生图节点',
          nodeId: node.id,
          model: data.params?.model,
          timestamp: data.completedAt || data.createdAt || 0,
          isFavorite: Boolean(data.isFavorite),
        });
      }

      // 2. Variations
      if (Array.isArray(data.variations)) {
        data.variations.forEach((v: any, idx: number) => {
          if (v.imageUrl && !seenUrls.has(v.imageUrl)) {
            seenUrls.add(v.imageUrl);
            list.push({
              id: `asset_${node.id}_var_${idx}`,
              url: v.imageUrl,
              prompt: v.prompt || data.params?.prompt || '',
              nodeTitle: `${data.title} (变体 V${idx + 1})`,
              nodeId: node.id,
              model: data.params?.model,
              timestamp: v.createdAt || 0,
              isFavorite: Boolean(data.isFavorite),
            });
          }
        });
      }

      // 3. Source Image (if imported or distinct)
      if (data.params?.sourceImageUrl && !seenUrls.has(data.params.sourceImageUrl)) {
        seenUrls.add(data.params.sourceImageUrl);
        list.push({
          id: `asset_${node.id}_src`,
          url: data.params.sourceImageUrl,
          prompt: data.params?.prompt || '上游源图参考',
          nodeTitle: `${data.title} (源图参考)`,
          nodeId: node.id,
          timestamp: data.createdAt || 0,
        });
      }
    });

    // Sort descending by timestamp
    return list.sort((a, b) => b.timestamp - a.timestamp);
  }, [nodes]);

  // Filtered list
  const filteredAssets = useMemo(() => {
    return allAssets.filter((item) => {
      if (onlyFavorites && !item.isFavorite) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        item.prompt.toLowerCase().includes(q) ||
        item.nodeTitle.toLowerCase().includes(q) ||
        (item.model && item.model.toLowerCase().includes(q))
      );
    });
  }, [allAssets, searchQuery, onlyFavorites]);

  if (!isOpen) return null;

  // Add selected image back onto canvas as a new node
  const handleAddToCanvas = (item: GalleryAssetItem) => {
    const vp = useCanvasStore.getState().viewport;
    const targetX = (-vp.x + 350 + Math.random() * 40) / (vp.zoom || 1);
    const targetY = (-vp.y + 180 + Math.random() * 40) / (vp.zoom || 1);

    addNode({
      x: targetX,
      y: targetY,
      prompt: item.prompt,
      title: `${item.nodeTitle.replace(/ \(.*\)/, '')} (图库引入)`,
      resultImageUrl: item.url,
    });

    toast('✨ 已将图库图片成功放置在画布中！', 'success');
  };

  // Copy prompt text
  const handleCopyPrompt = (item: GalleryAssetItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!item.prompt) return;
    navigator.clipboard.writeText(item.prompt);
    setCopiedId(item.id);
    toast('📋 提示词已复制到剪贴板', 'success');
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Download image
  const handleDownload = (item: GalleryAssetItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    ImageProcessor.download(item.url, `canvas_asset_${item.id}.png`);
    toast('📥 图片已开始下载', 'info');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in-0 duration-150 select-none">
      <div className="flex flex-col w-full max-w-5xl h-[85vh] bg-[#0c0f17] border border-white/15 rounded-2xl shadow-2xl overflow-hidden font-sans text-xs">
        {/* Header Strip */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-white/[0.02]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-white/10 text-white border border-white/15">
              <Images className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-white tracking-tight">画布历史图库</h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-slate-300">
                  {filteredAssets.length} / {allAssets.length} 资产
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                汇总当前画布中所有生成记录、历史演化变体与引入的参考图资产
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            title="关闭图库 (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="flex items-center justify-between px-6 py-3 border-b border-white/10 bg-black/40 gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="按提示词、模型名或节点标题筛选..."
              className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/40 transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setOnlyFavorites(!onlyFavorites)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border transition-all ${
                onlyFavorites
                  ? 'bg-white text-black border-white font-semibold'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-current' : ''}`} />
              <span>仅星标收藏</span>
            </button>
          </div>
        </div>

        {/* Gallery Grid Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {filteredAssets.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-500">
              <Images className="w-12 h-12 stroke-[1.2] mb-3 opacity-40" />
              <p className="text-sm font-medium text-slate-300">未找到符合条件的图库资产</p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm">
                在画布中生成图像或拖入本地图片后，系统将自动汇总于此，方便一键复用与回溯。
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {filteredAssets.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setPreviewItem(item)}
                  className="group relative rounded-xl overflow-hidden bg-black/60 border border-white/10 hover:border-white/50 transition-all duration-150 flex flex-col cursor-pointer shadow-lg hover:shadow-2xl"
                >
                  {/* Thumbnail Container */}
                  <div className="relative aspect-square w-full bg-black/80 overflow-hidden flex items-center justify-center">
                    <img
                      src={item.url}
                      alt={item.prompt}
                      className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                      onError={async (e) => {
                        const target = e.currentTarget;
                        target.onerror = null;
                        const recovered = await ImageCacheService.recoverImage(item.url, item.prompt);
                        target.src = recovered;
                      }}
                    />

                    {/* Top overlay badges */}
                    <div className="absolute top-2 left-2 right-2 flex items-center justify-between pointer-events-none">
                      {item.isFavorite && (
                        <div className="p-1 rounded-md bg-white text-black shadow-sm pointer-events-auto">
                          <Star className="w-3 h-3 fill-current" />
                        </div>
                      )}
                      {item.model && (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-black/70 backdrop-blur-md text-slate-300 border border-white/10 ml-auto truncate max-w-[100px]">
                          {item.model}
                        </span>
                      )}
                    </div>

                    {/* Hover quick action overlay */}
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-2 pointer-events-auto">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAddToCanvas(item);
                        }}
                        className="p-2 rounded-xl bg-white text-black hover:bg-neutral-200 shadow-md transition-colors"
                        title="放置到画布中央"
                      >
                        <Plus className="w-4 h-4 stroke-[2.5]" />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleCopyPrompt(item, e)}
                        className="p-2 rounded-xl bg-black/80 text-white hover:bg-black border border-white/20 transition-colors"
                        title="复制提示词"
                      >
                        {copiedId === item.id ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleDownload(item, e)}
                        className="p-2 rounded-xl bg-black/80 text-white hover:bg-black border border-white/20 transition-colors"
                        title="下载原图"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Card Description */}
                  <div className="p-2.5 bg-white/[0.02] border-t border-white/5 space-y-1">
                    <p className="text-[11px] font-medium text-slate-200 truncate">{item.nodeTitle}</p>
                    <p className="text-[10px] text-slate-400 line-clamp-2 leading-relaxed" title={item.prompt}>
                      {item.prompt || '无提示词记录'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Lightbox / Preview Modal Overlay */}
        {previewItem && (
          <div
            onClick={() => setPreviewItem(null)}
            className="fixed inset-0 z-60 flex items-center justify-center p-6 bg-black/90 backdrop-blur-xl animate-in fade-in-0 duration-150"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-4xl w-full max-h-[90vh] bg-[#11141c] border border-white/20 rounded-2xl overflow-hidden flex flex-col md:flex-row shadow-2xl"
            >
              {/* Image Preview Left */}
              <div className="flex-1 bg-black/90 flex items-center justify-center p-4 min-h-[300px]">
                <img
                  src={previewItem.url}
                  alt={previewItem.prompt}
                  className="max-w-full max-h-[75vh] object-contain rounded-lg"
                  onError={async (e) => {
                    const target = e.currentTarget;
                    target.onerror = null;
                    const recovered = await ImageCacheService.recoverImage(previewItem.url, previewItem.prompt);
                    target.src = recovered;
                  }}
                />
              </div>

              {/* Details & Actions Right */}
              <div className="w-full md:w-80 p-5 flex flex-col justify-between border-t md:border-t-0 md:border-l border-white/10 bg-[#0e111a]">
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-white/10">
                    <h3 className="font-semibold text-white truncate text-xs">{previewItem.nodeTitle}</h3>
                    <button
                      onClick={() => setPreviewItem(null)}
                      className="p-1 rounded-lg text-slate-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {previewItem.model && (
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase tracking-wider block mb-1">生图模型</span>
                      <span className="text-[11px] font-mono px-2 py-1 rounded bg-white/5 text-slate-200 border border-white/10 block">
                        {previewItem.model}
                      </span>
                    </div>
                  )}

                  <div>
                    <span className="text-[10px] text-slate-500 uppercase tracking-wider block mb-1">完整生图提示词</span>
                    <div className="p-2.5 rounded-lg bg-black/60 border border-white/10 max-h-48 overflow-y-auto text-xs text-slate-200 leading-relaxed font-sans select-text">
                      {previewItem.prompt || '无记录'}
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-4 border-t border-white/10">
                  <button
                    onClick={() => {
                      handleAddToCanvas(previewItem);
                      setPreviewItem(null);
                      onClose();
                    }}
                    className="w-full py-2.5 px-3 rounded-xl bg-white text-black font-semibold text-xs hover:bg-neutral-200 flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>在画布中新建此图节点</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleCopyPrompt(previewItem)}
                      className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs flex items-center justify-center gap-1 transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>复制提示词</span>
                    </button>
                    <button
                      onClick={() => handleDownload(previewItem)}
                      className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs flex items-center justify-center gap-1 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>下载原图</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
