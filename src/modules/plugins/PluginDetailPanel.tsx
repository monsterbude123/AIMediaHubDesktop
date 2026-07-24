// src/modules/plugins/PluginDetailPanel.tsx
// RightPanel: 插件详情面板 (26-ui-redesign)
// 对齐原型: plugins.html L580-675

import { useState } from 'react';
import { Maximize2, X, Database } from 'lucide-react';

interface ChangelogEntry {
  version: string;
  description: string;
  latest?: boolean;
}

const MOCK_CHANGELOG: ChangelogEntry[] = [
  { version: 'v2.1.0', description: '新增 WebP 格式支持', latest: true },
  { version: 'v2.0.0', description: '重构提取引擎，性能提升 3x' },
  { version: 'v1.5.2', description: '修复 Midjourney v6 参数解析错误' },
];

const PERMISSIONS = ['assets:read', 'assets:write', 'metadata:read'] as const;

export default function PluginDetailPanel() {
  const [enabled, setEnabled] = useState(true);

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="h-10 shrink-0 flex items-center justify-between px-3 border-b border-border">
        <span className="text-xs font-semibold text-foreground">插件详情</span>
        <div className="flex items-center gap-1">
          <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent">
            <Maximize2 className="w-3.5 h-3.5 text-muted-foreground" />
          </button>
          <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent">
            <X className="w-3.5 h-3.5 text-muted-foreground" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4" data-scroll-region="detail">
        {/* Plugin Identity */}
        <div className="flex items-center gap-3 mb-4">
          <div className="w-16 h-16 rounded-xl flex items-center justify-center shrink-0 bg-gradient-to-br from-primary to-state-info">
            <Database className="w-7 h-7 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-base font-semibold truncate text-foreground">metadata-extractor</h3>
            <span className="text-xs text-muted-foreground">v2.1.0</span>
          </div>
        </div>

        {/* Properties */}
        <div className="flex flex-col gap-2 mb-4 p-3 rounded-lg bg-muted border border-border">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">作者</span>
            <span className="text-xs text-foreground">AIGC Team</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">许可证</span>
            <span className="text-xs text-foreground">MIT</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">安装时间</span>
            <span className="text-xs text-foreground">2026-06-01</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">最后更新</span>
            <span className="text-xs text-foreground">2026-07-15</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">权限</span>
            <div className="flex items-center gap-1 flex-wrap justify-end">
              {PERMISSIONS.map((perm) => (
                <span
                  key={perm}
                  className="text-[10px] px-1.5 py-0.5 rounded whitespace-nowrap bg-primary/15 text-primary"
                >
                  {perm}
                </span>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">依赖</span>
            <span className="text-xs text-muted-foreground">无</span>
          </div>
        </div>

        {/* Description */}
        <div className="mb-4">
          <h4 className="text-xs font-semibold mb-2 text-foreground">描述</h4>
          <p className="text-xs leading-relaxed text-muted-foreground">
            自动从图片 EXIF 和 PNGInfo 中提取 AIGC 生成参数，支持 Stable Diffusion、Midjourney、DALL-E 等主流生成工具的元数据格式。提取结果自动关联到资产详情页，方便检索和筛选。
          </p>
        </div>

        {/* Changelog */}
        <div className="mb-4">
          <h4 className="text-xs font-semibold mb-2 text-foreground">变更日志</h4>
          <div className="flex flex-col gap-2">
            {MOCK_CHANGELOG.map((entry) => (
              <div key={entry.version} className="flex items-start gap-2">
                <span className={`text-[10px] px-1.5 py-0.5 rounded shrink-0 whitespace-nowrap ${
                  entry.latest
                    ? 'bg-primary/15 text-primary'
                    : 'bg-subtle text-muted-foreground'
                }`}>{entry.version}</span>
                <span className="text-xs text-muted-foreground">{entry.description}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 pt-3 border-t border-border">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">启用</span>
            <button
              onClick={() => setEnabled(!enabled)}
              className={`w-8 h-4 rounded-full relative cursor-pointer transition-colors ${
                enabled ? 'bg-primary' : 'bg-border-strong'
              }`}
            >
              <div className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${
                enabled ? 'right-0.5' : 'left-0.5'
              }`} />
            </button>
          </div>
          <div className="flex-1" />
          <button className="text-xs px-3 py-1.5 rounded border border-border text-muted-foreground hover:bg-accent transition-colors">
            设置
          </button>
          <button className="text-xs px-3 py-1.5 rounded text-state-error hover:bg-state-error/10 transition-colors">
            卸载
          </button>
        </div>
      </div>
    </div>
  );
}
