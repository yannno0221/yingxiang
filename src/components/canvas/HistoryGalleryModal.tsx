import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, Images, Search, Star, Trash2, X } from 'lucide-react';
import { useCanvasStore } from '../../store/canvasStore';
import { useToast } from '../common/Toast';
import { ImageProcessor } from '../../services/imageProcessor';
import { ImageCacheService } from '../../services/imageCache';
import { NativeBackendBridge } from '../../services/nativeBackendBridge';
import { collectHistoryGalleryAssets, GeneratedOutputImage, HistoryGalleryAsset, HISTORY_GALLERY_DRAG_TYPE, mergeHistoryGalleryAssets } from '../../services/historyGallery';

interface HistoryGalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HistoryGalleryModal: React.FC<HistoryGalleryModalProps> = ({ isOpen, onClose }) => {
  const nodes = useCanvasStore((state) => state.nodes);
  const addNode = useCanvasStore((state) => state.addNode);
  const deleteGalleryAssets = useCanvasStore((state) => state.deleteGalleryAssets);
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewItem, setPreviewItem] = useState<HistoryGalleryAsset | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteConfirmAssets, setDeleteConfirmAssets] = useState<HistoryGalleryAsset[] | null>(null);
  const [outputImages, setOutputImages] = useState<GeneratedOutputImage[]>([]);
  const [isLoadingOutputs, setIsLoadingOutputs] = useState(false);

  const refreshOutputImages = useCallback(async () => {
    setIsLoadingOutputs(true);
    try {
      setOutputImages(await NativeBackendBridge.getHistoryImages(500));
    } finally {
      setIsLoadingOutputs(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) void refreshOutputImages();
  }, [isOpen, refreshOutputImages]);

  const projectAssets = useMemo(() => collectHistoryGalleryAssets(nodes), [nodes]);
  const allAssets = useMemo(() => mergeHistoryGalleryAssets(projectAssets, outputImages), [projectAssets, outputImages]);
  const filteredAssets = useMemo(() => allAssets.filter((item) => {
    if (onlyFavorites && !item.isFavorite) return false;
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLocaleLowerCase();
    return item.prompt.toLocaleLowerCase().includes(query) ||
      item.nodeTitle.toLocaleLowerCase().includes(query) ||
      (item.model || '').toLocaleLowerCase().includes(query);
  }), [allAssets, searchQuery, onlyFavorites]);

  if (!isOpen) return null;

  const getCanvasPosition = () => {
    const viewport = useCanvasStore.getState().viewport;
    return {
      x: (-viewport.x + 360) / (viewport.zoom || 1),
      y: (-viewport.y + 180) / (viewport.zoom || 1),
    };
  };

  const handleAddToCanvas = (item: HistoryGalleryAsset, position = getCanvasPosition()) => {
    addNode({
      x: position.x,
      y: position.y,
      prompt: item.prompt,
      title: `${item.nodeTitle.replace(/ \(.*\)/, '')} (图库引入)`,
      resultImageUrl: item.url,
    });
    toast('已将图片放置到画布', 'success');
  };

  const handleDragStart = (event: React.DragEvent, item: HistoryGalleryAsset) => {
    event.dataTransfer.effectAllowed = 'copy';
    event.dataTransfer.setData(HISTORY_GALLERY_DRAG_TYPE, JSON.stringify({
      url: item.url,
      prompt: item.prompt,
      title: item.nodeTitle.replace(/ \(.*\)/, ''),
    }));
    event.dataTransfer.setData('text/plain', item.url);
  };

  const handleDelete = (assets: HistoryGalleryAsset[]) => {
    if (assets.length) setDeleteConfirmAssets(assets);
  };

  const confirmDelete = async () => {
    const assets = deleteConfirmAssets || [];
    const outputAssets = assets.filter((asset) => asset.outputRelativePath);
    const deletion = outputAssets.length
      ? await NativeBackendBridge.deleteHistoryImages([...new Set(outputAssets.map((asset) => asset.outputRelativePath!))])
      : { success: true, deletedRelativePaths: [], failedRelativePaths: [] };
    const deletedPaths = new Set(deletion.deletedRelativePaths);
    const deletableAssets = assets.filter((asset) => !asset.outputRelativePath || deletedPaths.has(asset.outputRelativePath));
    const removedReferences = deletableAssets.length
      ? deleteGalleryAssets(deletableAssets.map((asset) => asset.url))
      : 0;
    const removedIds = new Set(deletableAssets.map((asset) => asset.id));
    setSelectedIds((current) => current.filter((id) => !removedIds.has(id)));
    if (previewItem && removedIds.has(previewItem.id)) setPreviewItem(null);
    setOutputImages((current) => current.filter((image) => !deletedPaths.has(image.relativePath)));
    setDeleteConfirmAssets(null);

    const removedCount = Math.max(removedReferences, deletableAssets.length);
    if (deletion.failedRelativePaths.length) {
      toast(removedCount
        ? `已删除 ${removedCount} 张，另有 ${deletion.failedRelativePaths.length} 张无法从输出文件夹删除`
        : '无法访问输出文件夹删除图片', 'error');
    } else {
      toast(removedCount ? `已删除 ${removedCount} 张历史图片` : '没有可删除的图片', removedCount ? 'success' : 'info');
    }
  };

  const handleToggleSelection = (item: HistoryGalleryAsset, event?: React.MouseEvent) => {
    event?.stopPropagation();
    setSelectedIds((current) => current.includes(item.id)
      ? current.filter((id) => id !== item.id)
      : [...current, item.id]);
  };

  const handleCopyPrompt = async (item: HistoryGalleryAsset, event?: React.MouseEvent) => {
    event?.stopPropagation();
    if (!item.prompt) return;
    try {
      await navigator.clipboard.writeText(item.prompt);
      setCopiedId(item.id);
      toast('提示词已复制', 'success');
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      toast('无法访问剪贴板', 'error');
    }
  };

  const selectedAssets = allAssets.filter((asset) => selectedIds.includes(asset.id));

  return (
    <>
      <button
        type="button"
        aria-label="关闭历史图库"
        onClick={onClose}
        className="fixed inset-0 z-40 cursor-default bg-black/25"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="画布历史图库"
        onClick={(event) => event.stopPropagation()}
        className="fixed left-3 top-[58px] bottom-3 z-50 flex w-[min(620px,calc(100vw-24px))] flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0b0d13]/[0.98] text-xs text-white shadow-2xl backdrop-blur-xl animate-in slide-in-from-left-3 duration-150"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Images className="h-4 w-4 shrink-0 text-neutral-300" />
            <div className="min-w-0">
              <h2 className="truncate text-[13px] font-semibold">历史图库</h2>
              <p className="mt-0.5 text-[10px] text-neutral-500">读取输出文件夹与当前画布；拖拽图片可放回画布</p>
            </div>
            <span className="shrink-0 rounded border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-neutral-400">
              {filteredAssets.length}/{allAssets.length}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" onClick={() => void refreshOutputImages()} aria-label="刷新图库" title="重新扫描输出文件夹" className="rounded-md px-2 py-1.5 text-[10px] text-neutral-400 hover:bg-white/10 hover:text-white">
              {isLoadingOutputs ? '扫描中…' : '刷新'}
            </button>
            <button type="button" onClick={onClose} aria-label="关闭" className="rounded-md p-1.5 text-neutral-400 hover:bg-white/10 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-2 border-b border-white/10 px-3 py-2.5">
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-neutral-500" />
              <input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="搜索提示词、模型或节点..."
                aria-label="搜索历史图库"
                className="w-full rounded-md border border-white/10 bg-white/[0.04] py-1.5 pl-8 pr-2 text-[11px] outline-none placeholder:text-neutral-600 focus:border-white/30"
              />
            </div>
            <button
              type="button"
              onClick={() => setOnlyFavorites((current) => !current)}
              aria-pressed={onlyFavorites}
              className={`flex shrink-0 items-center gap-1 rounded-md border px-2 py-1.5 text-[10px] ${onlyFavorites ? 'border-white bg-white text-black' : 'border-white/10 text-neutral-400 hover:text-white'}`}
              title="仅显示星标图片"
            >
              <Star className={`h-3 w-3 ${onlyFavorites ? 'fill-current' : ''}`} />
              星标
            </button>
          </div>
          {selectedIds.length > 0 && (
            <div className="flex items-center justify-between rounded-md border border-white/10 bg-white/[0.04] px-2 py-1.5">
              <span className="text-[10px] text-neutral-300">已选择 {selectedIds.length} 张</span>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setSelectedIds(filteredAssets.map((asset) => asset.id))} className="px-1.5 py-1 text-[10px] text-neutral-400 hover:text-white">全选当前结果</button>
                <button type="button" onClick={() => handleDelete(selectedAssets)} className="flex items-center gap-1 rounded border border-white/15 px-2 py-1 text-[10px] hover:bg-white hover:text-black">
                  <Trash2 className="h-3 w-3" />删除所选
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
          {filteredAssets.length ? (
            <div className="grid grid-cols-3 gap-2">
              {filteredAssets.map((item) => {
                const isSelected = selectedIds.includes(item.id);
                return (
                  <article
                    key={item.id}
                    draggable
                    onDragStart={(event) => handleDragStart(event, item)}
                    onClick={() => setPreviewItem(item)}
                    className={`group relative min-w-0 cursor-grab overflow-hidden rounded-md border bg-black/40 active:cursor-grabbing ${isSelected ? 'border-white/80 ring-1 ring-white/40' : 'border-white/10 hover:border-white/35'}`}
                    title="拖拽图片到画布；点击预览；勾选后可批量删除"
                  >
                    <div className="relative aspect-square bg-neutral-950">
                      <img
                        src={item.url}
                        alt={item.prompt || item.nodeTitle}
                        draggable={false}
                        loading="lazy"
                        className="h-full w-full select-none object-cover"
                        onError={async (event) => {
                          const image = event.currentTarget;
                          image.onerror = null;
                          image.src = await ImageCacheService.recoverImage(item.url, item.prompt);
                        }}
                      />
                      <button
                        type="button"
                        aria-label={isSelected ? '取消选择' : '选择图片'}
                        aria-pressed={isSelected}
                        onClick={(event) => handleToggleSelection(item, event)}
                        className={`absolute left-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded border ${isSelected ? 'border-white bg-white text-black' : 'border-white/40 bg-black/70 text-transparent opacity-70 hover:text-white'}`}
                      >
                        {isSelected && <Check className="h-3 w-3" />}
                      </button>
                      {item.isFavorite && <Star className="absolute right-1.5 top-1.5 h-3.5 w-3.5 fill-white text-white drop-shadow" />}
                      <div className="absolute inset-x-0 bottom-0 flex translate-y-full items-center justify-center gap-1 bg-black/75 p-1 transition-transform group-hover:translate-y-0 group-focus-within:translate-y-0">
                        <button type="button" aria-label="放置到画布" onClick={(event) => { event.stopPropagation(); handleAddToCanvas(item); }} className="rounded bg-white p-1 text-black hover:bg-neutral-200" title="放置到画布中央">
                          <Images className="h-3 w-3" />
                        </button>
                        <button type="button" aria-label="复制提示词" onClick={(event) => void handleCopyPrompt(item, event)} className="rounded border border-white/20 p-1 text-white hover:bg-white/10" title="复制提示词">
                          {copiedId === item.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        </button>
                        <button type="button" aria-label="下载图片" onClick={(event) => { event.stopPropagation(); ImageProcessor.download(item.url, `canvas_asset_${item.id}.png`); }} className="rounded border border-white/20 p-1 text-white hover:bg-white/10" title="下载图片">
                          <Download className="h-3 w-3" />
                        </button>
                        <button type="button" aria-label="删除图片" onClick={(event) => { event.stopPropagation(); handleDelete([item]); }} className="rounded border border-white/20 p-1 text-white hover:bg-white hover:text-black" title="删除图片">
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <div className="space-y-0.5 p-1.5">
                      <p className="truncate text-[9px] font-medium text-neutral-200">{item.nodeTitle}</p>
                      <p className="line-clamp-2 min-h-6 text-[9px] leading-3 text-neutral-500" title={item.prompt}>{item.prompt || '无提示词'}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="flex h-full min-h-40 items-center justify-center text-[11px] text-neutral-500">{isLoadingOutputs ? '正在扫描输出文件夹…' : '没有匹配的历史图片'}</div>
          )}
        </div>
      </aside>

      {deleteConfirmAssets && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center bg-black/65 p-4" onClick={() => setDeleteConfirmAssets(null)}>
          <div role="alertdialog" aria-modal="true" className="w-full max-w-sm rounded-lg border border-white/15 bg-[#0b0d13] p-4 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <h3 className="text-sm font-semibold">删除所选历史图片？</h3>
            <p className="mt-2 text-[11px] leading-relaxed text-neutral-400">{deleteConfirmAssets.some((asset) => asset.outputRelativePath) ? '将从输出文件夹永久删除所选物理图片，并移除当前画布中的相关引用。' : '将从当前画布的节点结果、变体和参考图中移除所选图片引用。'}</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteConfirmAssets(null)} className="rounded border border-white/15 px-3 py-1.5 text-[10px] text-neutral-300 hover:bg-white/10">取消</button>
              <button type="button" onClick={confirmDelete} className="rounded bg-white px-3 py-1.5 text-[10px] font-semibold text-black">确认删除</button>
            </div>
          </div>
        </div>
      )}

      {previewItem && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-6" onClick={() => setPreviewItem(null)}>
          <div className="relative flex max-h-[88vh] max-w-[88vw] flex-col overflow-hidden rounded-lg border border-white/15 bg-[#0b0d13]" onClick={(event) => event.stopPropagation()}>
            <button type="button" onClick={() => setPreviewItem(null)} aria-label="关闭预览" className="absolute right-2 top-2 z-10 rounded bg-black/70 p-1.5 text-white"><X className="h-4 w-4" /></button>
            <img src={previewItem.url} alt={previewItem.prompt} className="max-h-[72vh] max-w-[84vw] object-contain" onError={async (event) => { event.currentTarget.src = await ImageCacheService.recoverImage(previewItem.url, previewItem.prompt); }} />
            <div className="flex items-center justify-between gap-4 border-t border-white/10 p-3">
              <div className="min-w-0"><p className="truncate text-[11px] font-medium">{previewItem.nodeTitle}</p><p className="mt-1 line-clamp-2 text-[10px] text-neutral-400">{previewItem.prompt}</p></div>
              <button type="button" onClick={() => handleAddToCanvas(previewItem)} className="shrink-0 rounded bg-white px-2.5 py-1.5 text-[10px] font-semibold text-black">放置到画布</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
