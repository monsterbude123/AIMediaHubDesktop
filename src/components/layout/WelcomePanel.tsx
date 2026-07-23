// src/components/layout/WelcomePanel.tsx
// 欢迎面板 — 无 Tab 时显示的首页
// Change #26 (ui-redesign): 快速操作 + 最近资产 + 系统状态

import { useCallback, useMemo } from 'react';
import {
  FolderPlus,
  Bot,
  Play,
  Puzzle,
  Server,
  Database,
  HardDrive,
  FileImage,
  FileVideo,
  FileAudio,
  File,
} from 'lucide-react';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { useHealth } from '@shared/hooks/useHealth';
import { useAssets } from '@shared/hooks/useAssets';
import { useStorageMounts } from '@shared/hooks/useStorageMounts';
import { useAiServiceStore } from '@shared/stores/aiServiceStore';

// ── 快速操作定义 ──

const quickActions = [
  { icon: FolderPlus, label: '导入资产', moduleId: 'assets' },
  { icon: Bot, label: '连接 AI 服务', moduleId: 'ai-services' },
  { icon: Play, label: '开始生成', moduleId: 'tasks' },
  { icon: Puzzle, label: '探索插件', moduleId: 'plugins' },
];

// ── 文件类型图标映射 ──

const fileTypeIconMap: Record<string, typeof FileImage> = {
  image: FileImage,
  video: FileVideo,
  audio: FileAudio,
};

function getFileIcon(fileType: string) {
  return fileTypeIconMap[fileType] ?? File;
}

// ── 组件 ──

export default function WelcomePanel() {
  const openModule = useWorkbenchStore((s) => s.openModule);

  // ── 数据源 ──
  const { health: healthData, loading: healthLoading } = useHealth();
  const { data: assetsData } = useAssets({
    page: 1,
    page_size: 5,
    sort_by: 'date',
    sort_order: 'desc',
  });
  const { data: mounts } = useStorageMounts();
  const comfyuiStatus = useAiServiceStore(
    (s) => s.providers.find((p) => p.type === 'comfyui')?.status ?? 'offline',
  );

  // ── 派生状态 ──
  const recentAssets = assetsData?.assets ?? [];
  const totalAssetCount = assetsData?.total ?? 0;

  const statusItems = useMemo(() => {
    const backendOk = healthData?.status === 'ok';
    const dbOk = healthData?.db_connected === true;
    const comfyOk = comfyuiStatus === 'online';
    const mountCount = mounts?.length ?? 0;

    return [
      { icon: Server, label: '后端服务', ok: backendOk, loading: healthLoading },
      { icon: Database, label: '数据库', ok: dbOk, loading: healthLoading },
      { icon: Play, label: 'ComfyUI', ok: comfyOk, loading: false },
      {
        icon: HardDrive,
        label: '磁盘',
        ok: mountCount > 0,
        loading: false,
        detail:
          mountCount > 0
            ? `${mountCount} 个挂载点 · ${totalAssetCount} 个资产`
            : '未配置',
      },
    ];
  }, [healthData, healthLoading, comfyuiStatus, mounts, totalAssetCount]);

  const handleAction = useCallback(
    (moduleId: string) => openModule(moduleId),
    [openModule],
  );

  return (
    <div className="flex-1 overflow-y-auto" data-scroll-region="primary">
      <div className="max-w-2xl mx-auto py-12 px-6">
        {/* ── Header ── */}
        <div className="mb-8">
          <h1 className="text-xl font-bold mb-1">欢迎来到 AIGC Media Hub</h1>
          <p className="text-sm text-muted-foreground">
            选择一个模块开始工作，或点击左侧图标栏
          </p>
        </div>

        {/* ── 快速操作 (grid-cols-2) ── */}
        <div className="grid grid-cols-2 gap-3 mb-8">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.label}
                onClick={() => handleAction(action.moduleId)}
                className="flex items-center gap-3 p-4 rounded-lg border border-border bg-card hover:bg-accent hover:border-primary/30 transition-colors text-left"
              >
                <Icon className="w-5 h-5 text-primary shrink-0" />
                <span className="text-sm font-medium">{action.label}</span>
              </button>
            );
          })}
        </div>

        {/* ── 最近资产 (grid-cols-5) ── */}
        <div className="mb-8">
          <h2 className="text-sm font-medium mb-3">最近资产</h2>
          {recentAssets.length > 0 ? (
            <div className="grid grid-cols-5 gap-3">
              {recentAssets.map((asset) => {
                const FileIcon = getFileIcon(asset.file_type);
                return (
                  <div
                    key={asset.id}
                    className="aspect-square rounded-lg border border-border bg-card flex flex-col items-center justify-center gap-1.5 hover:border-primary/30 transition-colors cursor-pointer"
                  >
                    <FileIcon className="w-6 h-6 text-muted-foreground" />
                    <span className="text-[10px] text-muted-foreground truncate w-full px-2 text-center">
                      {asset.file_name}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="h-20 rounded-lg border border-dashed border-border flex items-center justify-center">
              <p className="text-xs text-muted-foreground">暂无资产</p>
            </div>
          )}
        </div>

        {/* ── 系统状态 (4 指标卡片) ── */}
        <div>
          <h2 className="text-sm font-medium mb-3">系统状态</h2>
          <div className="grid grid-cols-4 gap-3">
            {statusItems.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="flex flex-col items-center gap-2 p-3 rounded-lg border border-border bg-card"
                >
                  <div className="relative">
                    <Icon className="w-5 h-5 text-muted-foreground" />
                    {!item.loading && (
                      <span
                        className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ${
                          item.ok ? 'bg-green-500' : 'bg-red-500'
                        }`}
                      />
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground text-center">
                    {item.detail ?? item.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
