// ModelDetailRightPanel — 模型详情右侧面板
// 完全对齐原型: models.html L657-775

import { Copy, Star, Play, Download, Edit3, Trash2, FolderOpen } from 'lucide-react';

// ponytail: 占位详情面板，待接入 selectedModel 状态后完善
// 添加日期：2026-07-21
export default function ModelDetailRightPanel() {
  return (
    <div className="flex-1 overflow-y-auto min-h-0">
      {/* Preview Image Area */}
      <div className="h-48 mx-3 mt-3 rounded-md flex items-center justify-center relative bg-gradient-to-br from-blue-900/40 via-purple-900/40 to-pink-900/40">
        <span className="text-xs text-muted-foreground">预览图</span>
        <div className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded text-[9px] bg-black/50 text-white">
          示例图
        </div>
      </div>

      {/* Change #26: 状态指示 */}
      <div className="flex items-center gap-2 px-3 pt-3">
        <Play className="w-3.5 h-3.5 text-primary" />
        <span className="text-xs text-muted-foreground">状态</span>
        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-primary/15 text-primary">
          已激活
        </span>
      </div>

      {/* Example Images Gallery */}
      <div className="px-3 py-2">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-medium text-foreground">示例图 (6)</span>
        </div>
        <div className="flex gap-1">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="w-12 h-12 rounded bg-gradient-to-br from-slate-700 to-slate-800" />
          ))}
        </div>
      </div>

      {/* Version Selector */}
      <div className="px-3 py-2 border-t border-border">
        <span className="text-xs font-medium text-foreground">版本</span>
        <div className="flex items-center justify-between mt-1 px-2 py-1 rounded bg-input border border-border">
          <span className="text-xs text-foreground">v2.0 Turbo (最新)</span>
        </div>
        <div className="mt-1.5 space-y-0.5 text-[11px] text-muted-foreground">
          <div className="flex justify-between">
            <span>文件大小</span>
            <span className="font-mono text-foreground">6.47 GB</span>
          </div>
          <div className="flex justify-between">
            <span>格式</span>
            <span className="font-mono text-foreground">SafeTensor</span>
          </div>
        </div>
      </div>

      {/* Description */}
      <div className="px-3 py-2 border-t border-border">
        <span className="text-xs font-medium text-foreground">描述</span>
        <p className="text-xs mt-1 text-muted-foreground line-clamp-3">
          高质量写实风格大模型，适用于风景、人像、建筑等多种场景。
        </p>
      </div>

      {/* Trigger Words */}
      <div className="px-3 py-2 border-t border-border">
        <span className="text-xs font-medium text-foreground">触发词</span>
        <div className="flex items-start gap-1 mt-1 p-2 rounded bg-muted">
          <span className="text-[11px] font-mono flex-1 break-words text-foreground">
            dreamshaper, best quality, photorealistic
          </span>
          <button className="shrink-0 w-5 h-5 flex items-center justify-center rounded text-muted-foreground">
            <Copy className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Properties */}
      <div className="divide-y divide-border">
        <div className="px-3 py-2 flex justify-between items-center">
          <span className="text-xs text-muted-foreground">文件名</span>
          <span className="text-xs font-mono truncate max-w-[60%] text-right text-foreground">
            dreamshaperXL_v2.safetensors
          </span>
        </div>
        <div className="px-3 py-2 flex justify-between items-center">
          <span className="text-xs text-muted-foreground">类型</span>
          <span className="text-xs text-foreground">Checkpoint (SDXL)</span>
        </div>
        <div className="px-3 py-2 flex justify-between items-center">
          <span className="text-xs text-muted-foreground">大小</span>
          <span className="text-xs font-mono text-foreground">6.47 GB</span>
        </div>
        <div className="px-3 py-2 flex justify-between items-center">
          <span className="text-xs text-muted-foreground">评分</span>
          <div className="flex items-center gap-px">
            {[1, 2, 3, 4].map((i) => (
              <Star key={i} className="w-3 h-3 fill-current text-primary" />
            ))}
            <Star className="w-3 h-3 text-muted-foreground/30" />
            <span className="text-[10px] ml-1 font-mono text-muted-foreground">4/5</span>
          </div>
        </div>
      </div>

      {/* Actions — Change #26: 4 个操作按钮 */}
      <div className="px-3 py-3 flex flex-wrap gap-2 border-t border-border">
        <button className="flex items-center gap-1 px-3 h-7 rounded text-xs border border-border text-subtle-foreground hover:text-foreground">
          <Download className="w-3 h-3" />
          <span>下载</span>
        </button>
        <button className="flex items-center gap-1 px-3 h-7 rounded text-xs border border-border text-subtle-foreground hover:text-foreground">
          <Edit3 className="w-3 h-3" />
          <span>编辑</span>
        </button>
        <button className="flex items-center gap-1 px-3 h-7 rounded text-xs border border-state-error/30 text-state-error hover:bg-state-error/10">
          <Trash2 className="w-3 h-3" />
          <span>删除</span>
        </button>
        <button className="flex items-center gap-1 px-3 h-7 rounded text-xs border border-border text-subtle-foreground hover:text-foreground">
          <FolderOpen className="w-3 h-3" />
          <span>打开文件夹</span>
        </button>
      </div>

      {/* Tags */}
      <div className="px-3 py-2 flex flex-wrap gap-1.5 border-t border-border">
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] whitespace-nowrap bg-accent text-subtle-foreground">
          SDXL
        </span>
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] whitespace-nowrap bg-accent text-subtle-foreground">
          写实
        </span>
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] whitespace-nowrap bg-accent text-subtle-foreground">
          通用
        </span>
      </div>
    </div>
  );
}
