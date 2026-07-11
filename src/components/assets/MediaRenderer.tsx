// src/components/assets/MediaRenderer.tsx
// 多类型媒体渲染器 — image/video/audio/text/3d

import type { AssetDetail } from '@/shared/types/asset';
import { Image, Music, Box, FileText } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useState } from 'react';

interface MediaRendererProps {
  asset: AssetDetail | null;
  isLoading: boolean;
  /** G1: 用于 Space 快捷键控制播放/暂停的外部 ref */
  mediaRef?: React.MutableRefObject<HTMLVideoElement | HTMLAudioElement | null>;
}

export function MediaRenderer({ asset, isLoading, mediaRef }: MediaRendererProps) {
  const [mediaError, setMediaError] = useState(false);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center w-full h-full">
        <div className="flex flex-col items-center gap-4">
          <Skeleton className="w-16 h-16 rounded-full" />
          <p className="text-sm text-slate-500">加载中...</p>
        </div>
      </div>
    );
  }

  if (!asset) {
    return (
      <div className="flex items-center justify-center w-full h-full">
        <p className="text-sm text-slate-500">无法加载资产</p>
      </div>
    );
  }

  if (mediaError) {
    return (
      <div className="flex flex-col items-center justify-center w-full h-full gap-3">
        <Image className="w-12 h-12 text-slate-600" />
        <p className="text-sm text-slate-500">无法加载媒体</p>
        <button
          onClick={() => setMediaError(false)}
          className="text-xs text-green-400 hover:text-green-300"
        >
          重试
        </button>
      </div>
    );
  }

  const fileUrl = `/api/v1/assets/${asset.id}/file`;

  switch (asset.file_type) {
    case 'image':
      return (
        <img
          src={fileUrl}
          alt={asset.file_name}
          className="max-w-[90vw] max-h-[85vh] object-contain"
          onError={() => setMediaError(true)}
        />
      );

    case 'video':
      return (
        <div className="max-w-[90vw] max-h-[85vh]">
          <video
            ref={(el) => {
              if (mediaRef) mediaRef.current = el;
            }}
            src={fileUrl}
            controls
            className="max-w-full max-h-[85vh]"
            onError={() => setMediaError(true)}
          >
            不支持的视频格式
          </video>
        </div>
      );

    case 'audio':
      return (
        <div className="flex flex-col items-center gap-6 max-w-lg w-full">
          <div className="w-32 h-32 rounded-full bg-slate-800 flex items-center justify-center">
            <Music className="w-16 h-16 text-slate-600" />
          </div>
          <div className="w-full">
            <audio
              ref={(el) => {
                if (mediaRef) mediaRef.current = el;
              }}
              src={fileUrl}
              controls
              className="w-full"
              onError={() => setMediaError(true)}
            >
              不支持的音频格式
            </audio>
          </div>
        </div>
      );

    case 'text':
      return <TextPreview fileUrl={fileUrl} />;

    case '3d_model':
      return (
        <div className="flex flex-col items-center gap-4">
          <div className="w-32 h-32 rounded-lg bg-slate-800 flex items-center justify-center">
            <Box className="w-16 h-16 text-slate-600" />
          </div>
          <p className="text-sm text-slate-500">3D 预览将在后续版本支持</p>
        </div>
      );

    default:
      return (
        <div className="flex items-center justify-center">
          <FileText className="w-16 h-16 text-slate-600" />
        </div>
      );
  }
}

// ── 文本预览（内嵌组件） ──

function TextPreview({ fileUrl }: { fileUrl: string }) {
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useState(() => {
    fetch(fileUrl)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load');
        return res.text();
      })
      .then((text) => {
        if (text.length > 1_000_000) {
          setError(true);
          return;
        }
        setContent(text);
      })
      .catch(() => setError(true));
  });

  if (error) {
    return (
      <div className="flex flex-col items-center gap-2">
        <FileText className="w-12 h-12 text-slate-600" />
        <p className="text-sm text-slate-500">文件过大，无法预览</p>
      </div>
    );
  }

  if (content === null) {
    return <Skeleton className="w-96 h-64" />;
  }

  return (
    <pre className="max-w-[90vw] max-h-[85vh] overflow-auto p-4 bg-slate-950 rounded-lg text-sm text-slate-300 font-mono whitespace-pre-wrap">
      {content}
    </pre>
  );
}
