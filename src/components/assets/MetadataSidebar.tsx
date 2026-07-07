// src/components/assets/MetadataSidebar.tsx
// 技术元数据 + AIGC 参数侧边栏
// v3: 主题令牌对齐 (bg-card/text-foreground 等，禁用硬编码 slate-*)
// v3: Tab 切换 (属性 / 标签 / 历史)
// 对齐原型: docs/specs/changes/02-asset-management/prototypes/lightbox.md §2.2

import { useState } from 'react';
import type { AssetDetail, AigcMetaSummary } from '@/shared/types/asset';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { Copy, ChevronDown, ChevronRight, Info, Tag, Clock } from 'lucide-react';
import { toast } from 'sonner';

// ── Metadata Tab 类型 ──

type MetadataTabId = 'properties' | 'tags' | 'history';

interface MetadataSidebarProps {
  asset: AssetDetail | null;
  isLoading: boolean;
  className?: string;
}

// ── 文件大小格式化 ──

function formatSize(bytes?: number): string {
  if (bytes === undefined || bytes === null) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function formatDuration(seconds?: number): string {
  if (seconds === undefined || seconds === null) return '—';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function truncateHash(hash?: string): string {
  if (!hash) return '—';
  return hash.length > 12 ? hash.slice(0, 12) + '...' : hash;
}

// ── 字段行 ──

function MetaRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between items-start gap-2 py-1">
      <span className="text-xs text-muted-foreground shrink-0">{label}</span>
      <span className={cn('text-sm text-foreground text-right', mono && 'font-mono text-xs')}>
        {value}
      </span>
    </div>
  );
}

// ── 复制按钮 ──

function CopyButton({ text }: { text: string }) {
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('已复制');
    } catch {
      toast.error('复制失败');
    }
  };

  return (
    <button
      onClick={handleCopy}
      className="p-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
      title="复制"
    >
      <Copy className="w-3 h-3" />
    </button>
  );
}

// ── Tab 栏 ──

function MetadataTabBar({
  activeTab,
  onTabChange,
}: {
  activeTab: MetadataTabId;
  onTabChange: (tab: MetadataTabId) => void;
}) {
  const tabs: { id: MetadataTabId; label: string; icon: typeof Info }[] = [
    { id: 'properties', label: '属性', icon: Info },
    { id: 'tags', label: '标签', icon: Tag },
    { id: 'history', label: '历史', icon: Clock },
  ];

  return (
    <div className="flex border-b border-border">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={cn(
              'flex items-center gap-1 px-3 py-2 text-sm border-b-2 transition-colors',
              activeTab === tab.id
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon className="w-3.5 h-3.5" />
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

// ── Loading 骨架 ──

function SidebarSkeleton() {
  return (
    <div className="space-y-4 p-4">
      <Skeleton className="h-4 w-24" />
      <div className="space-y-2">
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-3 w-2/3" />
      </div>
      <Skeleton className="h-4 w-20 mt-4" />
      <div className="space-y-2">
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-5/6" />
        <Skeleton className="h-3 w-4/5" />
      </div>
    </div>
  );
}

// ── 属性 Tab ──

function PropertiesTab({ asset }: { asset: AssetDetail }) {
  const [workflowExpanded, setWorkflowExpanded] = useState(false);
  const meta = asset.technical_meta;
  const aigc = asset.aigc_meta;

  return (
    <div className="p-4 space-y-4">
      {/* 技术元数据 */}
      <SectionTitle>文件信息</SectionTitle>
      <MetaRow label="文件名" value={asset.file_name} />
      <MetaRow label="大小" value={formatSize(asset.file_size)} />
      <MetaRow label="格式" value={asset.file_ext ?? '—'} />
      {(meta?.width || meta?.height) && (
        <MetaRow label="尺寸" value={`${meta.width} × ${meta.height}`} />
      )}
      {meta?.duration !== undefined && (
        <MetaRow label="时长" value={formatDuration(meta.duration)} />
      )}
      {meta?.codec && <MetaRow label="编码" value={meta.codec} />}
      {meta?.fps !== undefined && <MetaRow label="FPS" value={`${meta.fps}`} />}
      {meta?.sample_rate !== undefined && (
        <MetaRow label="采样率" value={`${meta.sample_rate} Hz`} />
      )}
      {meta?.bitrate !== undefined && (
        <MetaRow label="比特率" value={`${meta.bitrate} kbps`} />
      )}
      {meta?.encoding && <MetaRow label="编码" value={meta.encoding} />}
      {meta?.line_count !== undefined && (
        <MetaRow label="行数" value={`${meta.line_count}`} />
      )}
      {asset.modified_time && (
        <MetaRow label="修改日期" value={asset.modified_time.slice(0, 10)} />
      )}
      {asset.file_hash && (
        <div className="flex justify-between items-start gap-2 py-1">
          <span className="text-xs text-muted-foreground shrink-0">SHA256</span>
          <div className="flex items-center gap-1">
            <span className="text-sm text-foreground text-right font-mono text-xs">
              {truncateHash(asset.file_hash)}
            </span>
            <CopyButton text={asset.file_hash} />
          </div>
        </div>
      )}

      {/* AIGC 参数 */}
      <div className="border-t border-border pt-4">
        <SectionTitle>AIGC 生成信息</SectionTitle>
        {aigc ? (
          <AigcSection
            aigc={aigc}
            workflowExpanded={workflowExpanded}
            onToggleWorkflow={() => setWorkflowExpanded(!workflowExpanded)}
          />
        ) : (
          <div className="text-center py-6">
            <p className="text-sm text-muted-foreground">此文件不含 AIGC 元数据</p>
            <p className="text-xs text-muted-foreground/60 mt-1">
              可能原因: 非 AI 生成文件 / 元数据已被移除 / 格式不支持
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── 标签 Tab (Phase 2 占位) ──

function TagsTab() {
  return (
    <div className="p-4">
      <SectionTitle>标签</SectionTitle>
      <div className="text-center py-8">
        <p className="text-sm text-muted-foreground/50 italic">
          🏷 标签功能将在 Phase 2
          <br />
          接入标签系统后实现
        </p>
      </div>
    </div>
  );
}

// ── 历史 Tab (Phase 2 占位) ──

function HistoryTab() {
  return (
    <div className="p-4">
      <SectionTitle>操作历史</SectionTitle>
      <div className="text-center py-8">
        <p className="text-sm text-muted-foreground/50 italic">
          📋 版本历史将在 Phase 2 实现
        </p>
      </div>
    </div>
  );
}

// ── 主组件 ──

export function MetadataSidebar({ asset, isLoading, className }: MetadataSidebarProps) {
  const [activeTab, setActiveTab] = useState<MetadataTabId>('properties');

  if (isLoading) {
    return (
      <div className={cn('w-80 bg-card border-l border-border overflow-y-auto', className)}>
        <MetadataTabBar activeTab="properties" onTabChange={() => {}} />
        <SidebarSkeleton />
      </div>
    );
  }

  if (!asset) {
    return (
      <div className={cn('w-80 bg-card border-l border-border overflow-y-auto', className)}>
        <div className="p-4 text-sm text-muted-foreground">无法加载元数据</div>
      </div>
    );
  }

  return (
    <div className={cn('w-80 bg-card border-l border-border overflow-y-auto', className)}>
      <MetadataTabBar activeTab={activeTab} onTabChange={setActiveTab} />

      {activeTab === 'properties' && <PropertiesTab asset={asset} />}
      {activeTab === 'tags' && <TagsTab />}
      {activeTab === 'history' && <HistoryTab />}
    </div>
  );
}

// ── AIGC 分区 ──

function AigcSection({
  aigc,
  workflowExpanded,
  onToggleWorkflow,
}: {
  aigc: AigcMetaSummary;
  workflowExpanded: boolean;
  onToggleWorkflow: () => void;
}) {
  return (
    <div className="space-y-3">
      {aigc.source_tool && <MetaRow label="来源工具" value={aigc.source_tool} />}
      {aigc.model_name && <MetaRow label="模型" value={aigc.model_name} />}

      {/* Prompt */}
      {aigc.prompt && (
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground">Prompt</span>
          <div className="bg-muted rounded p-2 text-sm text-foreground/80 leading-relaxed max-h-24 overflow-y-auto">
            {aigc.prompt}
          </div>
        </div>
      )}

      {/* Negative Prompt */}
      {aigc.negative_prompt && (
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground">Negative Prompt</span>
          <div className="bg-muted rounded p-2 text-sm text-foreground/80 leading-relaxed max-h-24 overflow-y-auto">
            {aigc.negative_prompt}
          </div>
        </div>
      )}

      {/* 参数网格 2x2 */}
      <div className="grid grid-cols-2 gap-2 text-sm">
        {aigc.steps !== undefined && (
          <div>
            <span className="text-xs text-muted-foreground">Steps</span>
            <p className="text-foreground">{aigc.steps}</p>
          </div>
        )}
        {aigc.sampler && (
          <div>
            <span className="text-xs text-muted-foreground">Sampler</span>
            <p className="text-foreground">{aigc.sampler}</p>
          </div>
        )}
        {aigc.cfg_scale !== undefined && (
          <div>
            <span className="text-xs text-muted-foreground">CFG</span>
            <p className="text-foreground">{aigc.cfg_scale}</p>
          </div>
        )}
        {aigc.seed !== undefined && (
          <div>
            <span className="text-xs text-muted-foreground">Seed</span>
            <p className="text-foreground">{aigc.seed}</p>
          </div>
        )}
      </div>

      {/* Workflow JSON (可折叠) */}
      {aigc.workflow_json && (
        <div className="space-y-1">
          <button
            onClick={onToggleWorkflow}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
          >
            {workflowExpanded ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronRight className="w-3 h-3" />
            )}
            Workflow JSON
          </button>
          {workflowExpanded && (
            <pre className="bg-muted rounded p-2 text-xs text-muted-foreground font-mono max-h-48 overflow-y-auto whitespace-pre-wrap">
              {(() => {
                try {
                  return JSON.stringify(JSON.parse(aigc.workflow_json!), null, 2);
                } catch {
                  return aigc.workflow_json;
                }
              })()}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}

// ── 分区标题 ──

function SectionTitle({ children }: { children: string }) {
  return (
    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
      {children}
    </h3>
  );
}
