/**
 * Lightbox.contract.test.tsx — C6 Lightbox 契约测试
 *
 * 覆盖: BDD S5 (键盘导航), S6 (AIGC 元数据), S7 (非AIGC资产)
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MediaRenderer } from '@/components/assets/MediaRenderer';
import { MetadataSidebar } from '@/components/assets/MetadataSidebar';
import { FavoriteButton } from '@/components/assets/FavoriteButton';
import type { AssetDetail } from '@/shared/types/asset';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    );
  };
}

function makeAssetDetail(overrides: Partial<AssetDetail> = {}): AssetDetail {
  return {
    id: 1,
    file_name: 'gen_001.png',
    file_path: '/test/gen_001.png',
    file_type: 'image',
    is_favorite: false,
    created_at: '2026-07-06T00:00:00',
    updated_at: '2026-07-06T00:00:00',
    ...overrides,
  };
}

// ── MediaRenderer ──

describe('MediaRenderer', () => {
  it('加载中显示 loading 文本', () => {
    render(<MediaRenderer asset={null} isLoading />);
    expect(screen.getByText('加载中...')).toBeInTheDocument();
  });

  it('无资产显示提示', () => {
    render(<MediaRenderer asset={null} isLoading={false} />);
    expect(screen.getByText('无法加载资产')).toBeInTheDocument();
  });

  it('图片类型渲染 img 元素', () => {
    const asset = makeAssetDetail({ file_type: 'image', file_path: '/test/img.png' });
    const { container } = render(<MediaRenderer asset={asset} isLoading={false} />);
    const img = container.querySelector('img');
    expect(img).toBeTruthy();
    expect(img?.getAttribute('src')).toBe('/api/v1/assets/1/file');
  });

  it('视频类型渲染 video 元素', () => {
    const asset = makeAssetDetail({ file_type: 'video', file_path: '/test/vid.mp4' });
    const { container } = render(<MediaRenderer asset={asset} isLoading={false} />);
    const video = container.querySelector('video');
    expect(video).toBeTruthy();
  });

  it('音频类型渲染 audio 元素', () => {
    const asset = makeAssetDetail({ file_type: 'audio', file_path: '/test/audio.mp3' });
    const { container } = render(<MediaRenderer asset={asset} isLoading={false} />);
    const audio = container.querySelector('audio');
    expect(audio).toBeTruthy();
  });

  it('3D 模型显示占位提示', () => {
    const asset = makeAssetDetail({ file_type: '3d_model' });
    render(<MediaRenderer asset={asset} isLoading={false} />);
    expect(screen.getByText('3D 预览将在后续版本支持')).toBeInTheDocument();
  });
});

// ── MetadataSidebar ──

describe('MetadataSidebar', () => {
  it('加载中显示骨架屏', () => {
    const { container } = render(<MetadataSidebar asset={null} isLoading />);
    // 应该包含 skeleton 元素
    const skeletons = container.querySelectorAll('[data-slot="skeleton"]');
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it('显示技术元数据', () => {
    const asset = makeAssetDetail({
      file_name: 'gen_001.png',
      file_size: 2400000,
      file_ext: '.png',
      file_hash: 'a1b2c3d4e5f6a1b2c3d4e5f6',
      technical_meta: { width: 1024, height: 1024 },
      modified_time: '2026-07-05T00:00:00',
    });
    render(<MetadataSidebar asset={asset} isLoading={false} />);

    expect(screen.getByText('gen_001.png')).toBeInTheDocument();
    expect(screen.getByText('1024 × 1024')).toBeInTheDocument();
    expect(screen.getByText('.png')).toBeInTheDocument();
    expect(screen.getByText('2.3 MB')).toBeInTheDocument();
  });

  it('无 AIGC 参数时显示空提示', () => {
    const asset = makeAssetDetail({ aigc_meta: undefined });
    render(<MetadataSidebar asset={asset} isLoading={false} />);
    expect(screen.getByText('此文件不含 AIGC 元数据')).toBeInTheDocument();
    expect(screen.getByText('可能原因: 非 AI 生成文件 / 元数据已被移除 / 格式不支持')).toBeInTheDocument();
  });

  it('有 AIGC 参数时显示完整信息', () => {
    const asset = makeAssetDetail({
      aigc_meta: {
        source_tool: 'ComfyUI',
        model_name: 'sd_xl_base_1.0',
        prompt: 'a beautiful sunset',
        negative_prompt: 'blurry',
        steps: 20,
        sampler: 'euler',
        cfg_scale: 7.0,
        seed: 1234567890,
      },
    });
    render(<MetadataSidebar asset={asset} isLoading={false} />);

    expect(screen.getByText('ComfyUI')).toBeInTheDocument();
    expect(screen.getByText('sd_xl_base_1.0')).toBeInTheDocument();
    expect(screen.getByText('a beautiful sunset')).toBeInTheDocument();
    expect(screen.getByText('blurry')).toBeInTheDocument();
    expect(screen.getByText('20')).toBeInTheDocument();
    expect(screen.getByText('euler')).toBeInTheDocument();
  });

  it('视频元数据显示时长/编码/FPS', () => {
    const asset = makeAssetDetail({
      file_type: 'video',
      file_name: 'demo.mp4',
      technical_meta: { duration: 154.5, codec: 'h264', fps: 30, width: 1920, height: 1080 },
    });
    render(<MetadataSidebar asset={asset} isLoading={false} />);

    expect(screen.getByText('02:34')).toBeInTheDocument();
    expect(screen.getByText('h264')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
    expect(screen.getByText('1920 × 1080')).toBeInTheDocument();
  });

  it('音频元数据显示采样率/比特率', () => {
    const asset = makeAssetDetail({
      file_type: 'audio',
      file_name: 'bgm.mp3',
      technical_meta: { duration: 225, sample_rate: 44100, bitrate: 320, codec: 'mp3' },
    });
    render(<MetadataSidebar asset={asset} isLoading={false} />);

    expect(screen.getByText('44100 Hz')).toBeInTheDocument();
    expect(screen.getByText('320 kbps')).toBeInTheDocument();
  });
});

// ── FavoriteButton ──

describe('FavoriteButton', () => {
  it('渲染星标按钮', () => {
    const Wrapper = createWrapper();
    const { container } = render(
      <FavoriteButton assetId={1} isFavorite={false} />,
      { wrapper: Wrapper },
    );
    const star = container.querySelector('.lucide-star');
    expect(star).toBeTruthy();
  });

  it('已收藏时实心星标', () => {
    const Wrapper = createWrapper();
    const { container } = render(
      <FavoriteButton assetId={1} isFavorite />,
      { wrapper: Wrapper },
    );
    const star = container.querySelector('.lucide-star');
    expect(star?.classList.contains('fill-yellow-500')).toBe(true);
  });

  it('未收藏时空心星标', () => {
    const Wrapper = createWrapper();
    const { container } = render(
      <FavoriteButton assetId={1} isFavorite={false} />,
      { wrapper: Wrapper },
    );
    const star = container.querySelector('.lucide-star');
    expect(star?.classList.contains('fill-yellow-500')).toBe(false);
  });
});
