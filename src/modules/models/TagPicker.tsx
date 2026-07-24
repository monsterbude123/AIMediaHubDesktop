// ── TagPicker (闭环 C: 复用 04 useTagStore) ──

import { useState } from 'react';

interface TagPickerProps {
  modelId: number;
  onSubmit: (tagId: number) => void;
  onClose: () => void;
}

const MOCK_TAGS = [
  { id: 1, name: 'anime', color: '#FF6B6B' },
  { id: 2, name: 'realistic', color: '#4ECDC4' },
  { id: 3, name: 'sdxl', color: '#45B7D1' },
  { id: 4, name: 'flux', color: '#FFA07A' },
  { id: 5, name: 'portrait', color: '#98D8C8' },
];

export function TagPicker({ modelId, onSubmit, onClose }: TagPickerProps) {
  const [selected, setSelected] = useState<number | null>(null);
  const [search, setSearch] = useState('');

  const filtered = MOCK_TAGS.filter((t) => t.name.includes(search));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      data-testid="tag-picker"
    >
      <div className="w-full max-w-sm rounded border border-slate-800 bg-slate-900 p-4 text-slate-100 shadow-lg">
        <h3 className="mb-2 text-lg font-semibold">+ 添加标签 (model #{modelId})</h3>
        <p className="mb-2 text-xs text-slate-400">
          复用 04 tags 主表 (category_key=&#39;model_tag&#39;) (mock 数据)
        </p>

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="搜索标签…"
          className="mb-2 w-full rounded border border-slate-700 bg-slate-800 p-1 text-sm text-slate-200 placeholder-slate-500 focus:border-green-500 focus:outline-none"
        />

        <div className="max-h-48 overflow-auto">
          {filtered.map((tag) => (
            <div
              key={tag.id}
              onClick={() => setSelected(tag.id)}
              className={`cursor-pointer rounded p-1 text-slate-200 ${
                selected === tag.id
                  ? 'border border-cyan-500/30 bg-cyan-500/10'
                  : 'hover:bg-slate-800'
              }`}
              data-testid={`tag-option-${tag.id}`}
            >
              <span
                className="mr-1 inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: tag.color }}
              />
              {tag.name}
            </div>
          ))}
        </div>

        <div className="mt-3 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-slate-800 bg-slate-900 px-3 py-1 text-sm text-slate-200 hover:border-slate-700"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => selected !== null && onSubmit(selected)}
            disabled={selected === null}
            className="rounded border border-green-500/30 bg-green-500/10 px-3 py-1 text-sm text-green-400 hover:bg-green-500/20 disabled:opacity-50"
            data-testid="tag-submit"
          >
            添加
          </button>
        </div>
      </div>
    </div>
  );
}
