// AssetDetailRightPanel — 资产详情右侧面板
// 对齐原型: assets.html L536-603 + Change #26 增强

import { useState } from 'react';
import {
  Image,
  Plus,
  Download,
  Edit3,
  Trash2,
  ExternalLink,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';

// ponytail: 硬编码占位数据，待接入 selectedAsset store 后替换
// 触发条件: selectedAsset store 就绪后升级 | 添加日期: 2026-07-21
const MOCK_AIGC = {
  positivePrompt:
    'masterpiece, best quality, sunset over mountains, golden light, scenic landscape, 4K, ultra detailed',
  negativePrompt:
    'lowres, bad anatomy, bad hands, text, error, missing fingers, extra digit, fewer digits, cropped, worst quality, low quality',
  sampler: 'DPM++ 2M Karras',
  cfgScale: 7.5,
  seed: 3847291056,
  model: 'Stable Diffusion XL 1.0',
};

const MOCK_TAGS = ['风景', '自然', '夕阳', '4K'];

export default function AssetDetailRightPanel() {
  const [tags, setTags] = useState<string[]>(MOCK_TAGS);
  const [newTag, setNewTag] = useState('');
  const [showTagInput, setShowTagInput] = useState(false);

  const handleAddTag = () => {
    const trimmed = newTag.trim();
    if (trimmed && !tags.includes(trimmed)) {
      setTags([...tags, trimmed]);
      setNewTag('');
      setShowTagInput(false);
    }
  };

  const handleRemoveTag = (tag: string) => {
    setTags(tags.filter((t) => t !== tag));
  };

  return (
    <div className="flex-1 overflow-y-auto min-h-0 flex flex-col">
      {/* Preview */}
      <div className="p-3 shrink-0">
        <div className="h-40 rounded-md flex flex-col items-center justify-center gap-2 bg-muted">
          <Image className="w-10 h-10 text-muted-foreground" />
          <span className="text-xs text-muted-foreground">夕阳风景.png</span>
        </div>
      </div>

      {/* Basic Properties */}
      <div className="px-3">
        <div className="divide-y divide-border">
          <PropertyRow label="文件名" value="夕阳风景.png" />
          <PropertyRow label="类型" value="PNG 图像" />
          <PropertyRow label="尺寸" value="3840 x 2160" />
          <PropertyRow label="文件大小" value="4.2 MB" />
          <PropertyRow label="创建时间" value="2026-07-15 14:32" />
          <PropertyRow label="修改时间" value="2026-07-18 09:15" />
          <PropertyRow label="路径" value="D:\素材库\项目A\风景素材" truncate />
        </div>
      </div>

      <Separator className="my-3" />

      {/* ── AIGC 参数区 ── */}
      <div className="px-3 space-y-3">
        <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
          AIGC 参数
        </h3>

        <div className="space-y-2">
          <label className="block">
            <span className="text-[11px] text-muted-foreground">Positive Prompt</span>
            <Textarea
              className="mt-1 min-h-16 text-xs resize-none"
              readOnly
              value={MOCK_AIGC.positivePrompt}
              rows={3}
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-muted-foreground">Negative Prompt</span>
            <Textarea
              className="mt-1 min-h-16 text-xs resize-none"
              readOnly
              value={MOCK_AIGC.negativePrompt}
              rows={3}
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[11px] text-muted-foreground">Sampler</span>
              <Input
                className="mt-1 h-7 text-xs"
                readOnly
                value={MOCK_AIGC.sampler}
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-muted-foreground">CFG Scale</span>
              <Input
                className="mt-1 h-7 text-xs"
                type="number"
                readOnly
                value={MOCK_AIGC.cfgScale}
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[11px] text-muted-foreground">Seed</span>
              <Input
                className="mt-1 h-7 text-xs"
                type="number"
                readOnly
                value={MOCK_AIGC.seed}
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-muted-foreground">Model</span>
              <Input
                className="mt-1 h-7 text-xs"
                readOnly
                value={MOCK_AIGC.model}
              />
            </label>
          </div>
        </div>
      </div>

      <Separator className="my-3" />

      {/* ── 标签编辑区 ── */}
      <div className="px-3 space-y-2">
        <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
          标签
        </h3>

        <div className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] bg-primary-muted text-primary group/tag"
            >
              {tag}
              <button
                type="button"
                className="ml-0.5 opacity-60 hover:opacity-100 transition-opacity"
                onClick={() => handleRemoveTag(tag)}
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}
        </div>

        {showTagInput ? (
          <div className="flex items-center gap-1.5">
            <Input
              className="h-6 text-xs flex-1"
              placeholder="输入标签名..."
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddTag();
                if (e.key === 'Escape') {
                  setShowTagInput(false);
                  setNewTag('');
                }
              }}
              autoFocus
            />
            <Button
              size="icon-xs"
              variant="default"
              onClick={handleAddTag}
            >
              <Plus className="w-3 h-3" />
            </Button>
          </div>
        ) : (
          <Button
            size="xs"
            variant="outline"
            onClick={() => setShowTagInput(true)}
          >
            <Plus className="w-3 h-3" />
            添加标签
          </Button>
        )}
      </div>

      <Separator className="my-3" />

      {/* ── 操作按钮区 ── */}
      <div className="px-3 pb-3 space-y-2">
        <h3 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
          操作
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" variant="outline" className="w-full justify-start gap-2">
            <Download className="w-3.5 h-3.5" />
            导出
          </Button>
          <Button size="sm" variant="outline" className="w-full justify-start gap-2">
            <Edit3 className="w-3.5 h-3.5" />
            编辑
          </Button>
          <Button size="sm" variant="destructive" className="w-full justify-start gap-2">
            <Trash2 className="w-3.5 h-3.5" />
            删除
          </Button>
          <Button size="sm" variant="outline" className="w-full justify-start gap-2">
            <ExternalLink className="w-3.5 h-3.5" />
            在文件夹中查看
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ── helpers ── */

function PropertyRow({
  label,
  value,
  truncate: shouldTruncate = false,
}: {
  label: string;
  value: string;
  truncate?: boolean;
}) {
  return (
    <div className="flex items-start py-2 gap-2">
      <span className="w-20 shrink-0 text-[11px] text-muted-foreground">{label}</span>
      <span
        className={`text-xs flex-1 text-foreground ${shouldTruncate ? 'truncate' : ''}`}
      >
        {value}
      </span>
    </div>
  );
}
