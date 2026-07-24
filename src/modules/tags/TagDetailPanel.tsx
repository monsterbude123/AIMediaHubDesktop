// src/modules/tags/TagDetailPanel.tsx
// RightPanel: 标签详情 (26-ui-redesign F3: B→A 升级)

import { X, Pencil, Trash2 } from 'lucide-react';
import { useTagStore } from '@shared/stores/tagStore';

function getDimensionName(dimensions: { id: string; name: string }[], id: string) {
  return dimensions.find((d) => d.id === id)?.name ?? id;
}

export default function TagDetailPanel() {
  const tags = useTagStore((s) => s.tags);
  const dimensions = useTagStore((s) => s.dimensions);
  const selectedTagId = useTagStore((s) => s.selectedTagId);

  const tag = tags.find((t) => t.id === selectedTagId) ?? null;

  if (!tag) {
    return (
      <div className="flex-1 flex items-center justify-center p-4">
        <p className="text-xs text-muted-foreground">请选择一个标签</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-border">
        <span className="text-xs font-semibold text-foreground">标签详情</span>
        <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent">
          <X className="w-3.5 h-3.5 text-muted-foreground" />
        </button>
      </div>
      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4" data-scroll-region="primary">
        {/* 基本信息 */}
        <div>
          <h4 className="text-[11px] text-muted-foreground mb-2">基本信息</h4>
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground w-20">标签名</span>
              <span
                className="text-foreground px-2 py-0.5 rounded-full text-[11px] font-medium"
                style={{ backgroundColor: `${tag.color}1A`, color: tag.color }}
              >
                {tag.name}
              </span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground w-20">所属维度</span>
              <span className="text-foreground">{getDimensionName(dimensions, tag.dimensionId)}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground w-20">关联资产</span>
              <span className="text-foreground">{tag.assetCount} 个</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground w-20">创建时间</span>
              <span className="text-foreground font-mono text-[11px]">{tag.createdAt}</span>
            </div>
          </div>
        </div>
        {/* 颜色 */}
        <div>
          <h4 className="text-[11px] text-muted-foreground mb-2">颜色</h4>
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded border border-border-subtle" style={{ backgroundColor: tag.color }} />
            <span className="text-xs text-muted-foreground font-mono">{tag.color}</span>
          </div>
        </div>
        {/* 自动规则 */}
        {tag.autoRule && (
          <div>
            <h4 className="text-[11px] text-muted-foreground mb-2">自动规则</h4>
            <div className="p-2 rounded bg-muted border border-border-subtle space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">名称</span>
                <span className="text-foreground">{tag.autoRule.name}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">触发</span>
                <span className="text-foreground">{tag.autoRule.trigger}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">动作</span>
                <span className="text-foreground">{tag.autoRule.action}</span>
              </div>
            </div>
          </div>
        )}
        {/* 操作 */}
        <div className="flex gap-2 pt-2 border-t border-border-subtle">
          <button className="flex-1 h-8 flex items-center justify-center gap-1 text-xs rounded-md border border-border hover:bg-accent">
            <Pencil className="w-3 h-3" />编辑
          </button>
          <button className="flex-1 h-8 flex items-center justify-center gap-1 text-xs rounded-md border border-border hover:bg-accent text-state-error">
            <Trash2 className="w-3 h-3" />删除
          </button>
        </div>
      </div>
    </div>
  );
}
