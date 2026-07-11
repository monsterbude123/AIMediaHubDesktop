// src/components/assets/AssetLightbox.tsx
// 全屏预览 — 键盘导航 + MediaRenderer + MetadataSidebar + 快捷键提示面板
// v3: 主题令牌对齐 (bg-card/text-foreground 等，禁用硬编码 slate-*)
// G1-G3 修复: Space 播放/暂停, F 收藏, ? 快捷键面板
// 对齐原型: docs/specs/changes/02-asset-management/prototypes/lightbox.md
// z-index: z-[100] 全屏遮罩，z-[110] MetadataSidebar

import { useEffect, useCallback, useState, useRef } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAssetStore } from '@/shared/stores/assetStore';
import { useAssetDetail } from '@/shared/hooks/useAssetDetail';
import { useQueryClient } from '@tanstack/react-query';
import { MediaRenderer } from './MediaRenderer';
import { MetadataSidebar } from './MetadataSidebar';
import { FavoriteButton } from './FavoriteButton';
import { apiClient } from '@/shared/api-client';
import { cn } from '@/lib/utils';

export function AssetLightbox() {
  const lightboxAssetId = useAssetStore((s) => s.lightboxAssetId);
  const lightboxAssetIds = useAssetStore((s) => s.lightboxAssetIds);
  const closeLightbox = useAssetStore((s) => s.closeLightbox);
  const navigateLightbox = useAssetStore((s) => s.navigateLightbox);

  const { data: asset, isLoading, isError, refetch } = useAssetDetail(lightboxAssetId);
  const queryClient = useQueryClient();

  // ── G3: ? 快捷键提示面板 ──
  const [showShortcuts, setShowShortcuts] = useState(false);

  // ── G1: 视频/音频播放引用 ──
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);

  const currentIndex =
    lightboxAssetId !== null ? lightboxAssetIds.indexOf(lightboxAssetId) : -1;
  const isFirst = currentIndex <= 0;
  const isLast = currentIndex >= lightboxAssetIds.length - 1;

  // ── 键盘导航 (G1/G2/G3 快捷键) ──
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (lightboxAssetId === null) return;

      // G3: ? 切换快捷键面板
      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setShowShortcuts((prev) => !prev);
        return;
      }

      // 如果快捷键面板打开，Esc 关闭面板而非 Lightbox
      if (showShortcuts) {
        if (e.key === 'Escape') {
          setShowShortcuts(false);
        }
        return;
      }

      switch (e.key) {
        case 'Escape':
          closeLightbox();
          break;
        case 'ArrowLeft':
          if (!isFirst) navigateLightbox('prev');
          break;
        case 'ArrowRight':
          if (!isLast) navigateLightbox('next');
          break;
        // G1: Space 播放/暂停（视频、音频）
        case ' ': {
          e.preventDefault();
          const media = mediaRef.current;
          if (media) {
            if (media.paused) {
              media.play().catch(() => {});
            } else {
              media.pause();
            }
          }
          break;
        }
        // G2: F 切换收藏
        case 'f':
        case 'F': {
          if (asset) {
            e.preventDefault();
            apiClient
              .patch(`/assets/${asset.id}/favorite`, {
                is_favorite: !asset.is_favorite,
              })
              .then(() => {
                queryClient.invalidateQueries({ queryKey: ['asset', asset.id] });
                queryClient.invalidateQueries({ queryKey: ['assets'] });
              })
              .catch(() => {});
          }
          break;
        }
      }
    },
    [lightboxAssetId, asset, isFirst, isLast, showShortcuts, closeLightbox, navigateLightbox, queryClient],
  );

  useEffect(() => {
    if (lightboxAssetId !== null) {
      document.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [lightboxAssetId, handleKeyDown]);

  if (lightboxAssetId === null) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-background/95 backdrop-blur-sm flex">
      {/* ── 预览区 ── */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* 顶部工具栏 — 主题令牌 */}
        <div className="absolute top-0 left-0 right-0 h-12 px-4 flex items-center gap-4 bg-gradient-to-b from-background/60 to-transparent z-[110]">
          <button
            onClick={closeLightbox}
            className="text-muted-foreground hover:text-foreground text-sm flex items-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" />
            返回画廊
          </button>

          <span className="text-sm text-foreground truncate flex-1">
            {asset?.file_name ?? '加载中...'}
          </span>

          {asset && (
            <FavoriteButton
              assetId={asset.id}
              isFavorite={asset.is_favorite}
              size="sm"
            />
          )}

          {/* G3: ? 快捷键按钮 */}
          <button
            onClick={() => setShowShortcuts((prev) => !prev)}
            className="p-1 text-muted-foreground hover:text-foreground text-xs"
            title="快捷键 (?)"
          >
            ?
          </button>

          <button
            onClick={closeLightbox}
            className="p-1 text-muted-foreground hover:text-destructive"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 主预览区 */}
        <div className="flex-1 flex items-center justify-center relative">
          {/* 左箭头 */}
          <button
            onClick={() => navigateLightbox('prev')}
            disabled={isFirst}
            className={cn(
              'absolute left-4 w-12 h-12 rounded-full flex items-center justify-center transition-colors z-[110]',
              isFirst
                ? 'text-muted-foreground/30 cursor-not-allowed'
                : 'text-foreground bg-card/80 hover:bg-card',
            )}
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          {/* 内容 */}
          {isError ? (
            <div className="flex flex-col items-center gap-3">
              <p className="text-sm text-muted-foreground">加载失败</p>
              <button
                onClick={() => refetch()}
                className="text-xs text-primary hover:text-primary/80"
              >
                重试
              </button>
            </div>
          ) : (
            <MediaRenderer asset={asset ?? null} isLoading={isLoading} mediaRef={mediaRef} />
          )}

          {/* 右箭头 */}
          <button
            onClick={() => navigateLightbox('next')}
            disabled={isLast}
            className={cn(
              'absolute right-4 w-12 h-12 rounded-full flex items-center justify-center transition-colors z-[110]',
              isLast
                ? 'text-muted-foreground/30 cursor-not-allowed'
                : 'text-foreground bg-card/80 hover:bg-card',
            )}
          >
            <ChevronRight className="w-6 h-6" />
          </button>

          {/* 计数器 */}
          <div className="absolute bottom-16 left-1/2 -translate-x-1/2 text-xs text-muted-foreground">
            {currentIndex + 1}/{lightboxAssetIds.length}
          </div>
        </div>

        {/* 底部操作栏 */}
        <div className="absolute bottom-16 left-0 right-0 flex justify-center gap-4 z-[110]">
          <button
            onClick={() => {
              if (asset) {
                navigator.clipboard.writeText(asset.file_path).catch(() => {});
              }
            }}
            className="px-3 py-1.5 text-xs bg-card/80 hover:bg-card text-foreground rounded-md
                       border border-border transition-colors"
          >
            复制路径
          </button>
        </div>

        {/* 底部缩略图导航条 */}
        <div className="absolute bottom-0 left-0 right-0 h-16 flex items-center justify-center gap-2 bg-background/60 z-[110]">
          {lightboxAssetIds.slice(
            Math.max(0, currentIndex - 3),
            Math.min(lightboxAssetIds.length, currentIndex + 4),
          ).map((id, _i) => {
            const idx = lightboxAssetIds.indexOf(id);
            const isActive = id === lightboxAssetId;
            return (
              <button
                key={id}
                onClick={() => {
                  if (id !== lightboxAssetId) {
                    useAssetStore.getState().openLightbox(id, lightboxAssetIds);
                  }
                }}
                className={cn(
                  'w-10 h-10 rounded border-2 transition-colors',
                  isActive
                    ? 'border-primary ring-2 ring-primary/30'
                    : 'border-border hover:border-primary/50',
                )}
                title={`第 ${idx + 1} 项`}
              >
                <div className="w-full h-full bg-muted rounded flex items-center justify-center text-[10px] text-muted-foreground">
                  {idx + 1}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── MetadataSidebar ── */}
      <MetadataSidebar asset={asset ?? null} isLoading={isLoading} />

      {/* ── G3: 快捷键提示面板 ── */}
      {showShortcuts && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50">
          <div className="bg-card border border-border rounded-xl p-6 min-w-[320px] shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-foreground">⌨ 快捷键</h3>
              <button
                onClick={() => setShowShortcuts(false)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">← →</span>
                <span className="text-foreground">切换上一个/下一个资产</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Space</span>
                <span className="text-foreground">播放/暂停（视频、音频）</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">F</span>
                <span className="text-foreground">切换收藏</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Esc</span>
                <span className="text-foreground">关闭</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
