// ── TagManagementDialog (闭环 C: 标签 CRUD + D-5 附属文件) ──

import { useState, useEffect, useCallback } from 'react';
import { addModelTag, removeModelTag, patchAuxiliaryFiles } from './api-client';

interface TagInfo {
  id: number;
  name: string;
  color: string;
}

interface TagManagementDialogProps {
  modelId: number;
  modelName: string;
  onClose: () => void;
  onTagChanged?: () => void;
}

const TAG_COLORS = [
  '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8',
  '#F7DC6F', '#BB8FCE', '#82E0AA', '#F1948A', '#85C1E9',
];

const MOCK_AVAILABLE_TAGS: TagInfo[] = [
  { id: 1, name: 'anime', color: '#FF6B6B' },
  { id: 2, name: 'realistic', color: '#4ECDC4' },
  { id: 3, name: 'sdxl', color: '#45B7D1' },
  { id: 4, name: 'flux', color: '#FFA07A' },
  { id: 5, name: 'portrait', color: '#98D8C8' },
  { id: 6, name: 'landscape', color: '#82E0AA' },
  { id: 7, name: 'nsfw', color: '#F1948A' },
  { id: 8, name: 'pony', color: '#BB8FCE' },
];

export function TagManagementDialog({
  modelId,
  modelName,
  onClose,
  onTagChanged,
}: TagManagementDialogProps) {
  const [modelTags, setModelTags] = useState<TagInfo[]>([]);
  const [search, setSearch] = useState('');
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState(TAG_COLORS[0]);
  const [activeTab, setActiveTab] = useState<'tags' | 'files'>('tags');
  const [auxFiles, setAuxFiles] = useState({
    cm_info_path: '',
    preview_image_path: '',
    yaml_path: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 模拟加载当前模型已有标签（mock：假设初始无标签）
  useEffect(() => {
    // 实际场景: GET /api/v1/models/:id/tags
    setModelTags([]);
  }, [modelId]);

  // 搜索过滤可用标签
  const filteredAvailable = MOCK_AVAILABLE_TAGS.filter(
    (t) =>
      t.name.toLowerCase().includes(search.toLowerCase()) &&
      !modelTags.some((mt) => mt.id === t.id)
  );

  const handleAddTag = useCallback(
    async (tagId: number) => {
      setError(null);
      try {
        await addModelTag(modelId, tagId);
        const tag = MOCK_AVAILABLE_TAGS.find((t) => t.id === tagId);
        if (tag) {
          setModelTags((prev) => [...prev, tag]);
        }
        onTagChanged?.();
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    },
    [modelId, onTagChanged]
  );

  const handleRemoveTag = useCallback(
    async (tagId: number) => {
      setError(null);
      try {
        await removeModelTag(modelId, tagId);
        setModelTags((prev) => prev.filter((t) => t.id !== tagId));
        onTagChanged?.();
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    },
    [modelId, onTagChanged]
  );

  const handleCreateTag = useCallback(async () => {
    setError(null);
    if (!newTagName.trim()) return;
    // 创建标签并自动添加（mock: 模拟新标签 ID）
    const mockNewId = Date.now();
    const created: TagInfo = {
      id: mockNewId,
      name: newTagName.trim(),
      color: newTagColor,
    };
    try {
      await addModelTag(modelId, mockNewId);
      setModelTags((prev) => [...prev, created]);
      setNewTagName('');
      onTagChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [modelId, newTagName, newTagColor, onTagChanged]);

  const handleSaveAuxFiles = useCallback(async () => {
    setError(null);
    setSaving(true);
    try {
      await patchAuxiliaryFiles(modelId, {
        cm_info_path: auxFiles.cm_info_path || undefined,
        preview_image_path: auxFiles.preview_image_path || undefined,
        yaml_path: auxFiles.yaml_path || undefined,
      });
      onTagChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }, [modelId, auxFiles, onTagChanged]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      data-testid="tag-management-dialog"
    >
      <div className="w-full max-w-lg rounded border border-slate-800 bg-slate-900 p-4 text-slate-100 shadow-lg">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold">标签管理 — {modelName}</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-100 text-xl leading-none"
          >
            ×
          </button>
        </div>

        {/* Tab 切换 — §10.2 主题色 green-500 (主) */}
        <div className="mb-3 flex border-b border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('tags')}
            className={`px-3 py-1.5 text-sm transition-colors ${
              activeTab === 'tags'
                ? 'border-b-2 border-green-500 font-medium text-green-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            data-testid="tab-tags"
          >
            标签
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('files')}
            className={`px-3 py-1.5 text-sm transition-colors ${
              activeTab === 'files'
                ? 'border-b-2 border-green-500 font-medium text-green-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            data-testid="tab-files"
          >
            附属文件
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-400" data-testid="tag-err">
            {error}
          </div>
        )}

        {activeTab === 'tags' && (
          <div>
            {/* 已添加标签 — §10.2 标签 chip 选中 bg-cyan-500/10 */}
            <div className="mb-3">
              <div className="mb-1 text-xs text-slate-400">
                已添加 ({modelTags.length})
              </div>
              <div className="flex flex-wrap gap-1.5 min-h-[2rem]">
                {modelTags.length === 0 && (
                  <span className="text-xs text-slate-500 italic">暂未添加标签</span>
                )}
                {modelTags.map((tag) => (
                  <span
                    key={tag.id}
                    className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-xs text-cyan-400"
                    data-testid={`tag-chip-${tag.id}`}
                  >
                    {tag.name}
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag.id)}
                      className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full opacity-50 hover:opacity-100"
                      data-testid={`tag-remove-${tag.id}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* 搜索并添加已有标签 — §10.2 输入框 bg-slate-800 border-slate-700 */}
            <div className="mb-2">
              <div className="mb-1 text-xs text-slate-400">搜索已有标签</div>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="输入关键词筛选…"
                className="mb-1 w-full rounded border border-slate-700 bg-slate-800 p-1.5 text-sm text-slate-200 placeholder-slate-500 focus:border-green-500 focus:outline-none"
                data-testid="tag-search"
              />
              <div className="max-h-32 overflow-auto rounded border border-slate-800">
                {filteredAvailable.length === 0 && (
                  <div className="p-2 text-xs text-slate-500">无匹配标签</div>
                )}
                {filteredAvailable.map((tag) => (
                  <div
                    key={tag.id}
                    onClick={() => handleAddTag(tag.id)}
                    className="flex cursor-pointer items-center gap-2 rounded p-1.5 text-sm text-slate-200 hover:bg-slate-800"
                    data-testid={`tag-option-${tag.id}`}
                  >
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: tag.color }}
                    />
                    {tag.name}
                    <span className="ml-auto text-xs text-slate-500">+ 添加</span>
                  </div>
                ))}
              </div>
            </div>

            {/* 创建新标签 — §10.2 主按钮 green + 次按钮 slate-800 */}
            <div className="rounded border border-slate-800 bg-slate-900 p-2">
              <div className="mb-1 text-xs text-slate-400">创建新标签</div>
              <div className="flex items-center gap-2">
                <input
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  placeholder="标签名称"
                  className="flex-1 rounded border border-slate-700 bg-slate-800 p-1.5 text-sm text-slate-200 placeholder-slate-500 focus:border-green-500 focus:outline-none"
                  data-testid="new-tag-name"
                />
                <div className="flex gap-0.5">
                  {TAG_COLORS.slice(0, 5).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewTagColor(c)}
                      className={`h-6 w-6 rounded-full border-2 ${
                        newTagColor === c ? 'border-green-500' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                      data-testid={`color-${c}`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleCreateTag}
                  disabled={!newTagName.trim()}
                  className="rounded border border-green-500/30 bg-green-500/10 px-3 py-1.5 text-sm text-green-400 hover:bg-green-500/20 disabled:opacity-50"
                  data-testid="create-tag-btn"
                >
                  创建
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'files' && (
          <div>
            <div className="mb-3 text-xs text-slate-400">
              D-5 附属文件路径编辑
            </div>
            <div className="space-y-3">
              <div>
                <label className="mb-0.5 block text-xs font-medium text-slate-300">cm_info_path</label>
                <input
                  value={auxFiles.cm_info_path}
                  onChange={(e) =>
                    setAuxFiles((prev) => ({ ...prev, cm_info_path: e.target.value }))
                  }
                  placeholder="/path/to/cm_info.json"
                  className="w-full rounded border border-slate-700 bg-slate-800 p-1.5 text-sm text-slate-200 placeholder-slate-500 focus:border-green-500 focus:outline-none"
                  data-testid="aux-cm-info-path"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-xs font-medium text-slate-300">preview_image_path</label>
                <input
                  value={auxFiles.preview_image_path}
                  onChange={(e) =>
                    setAuxFiles((prev) => ({ ...prev, preview_image_path: e.target.value }))
                  }
                  placeholder="/path/to/preview.png"
                  className="w-full rounded border border-slate-700 bg-slate-800 p-1.5 text-sm text-slate-200 placeholder-slate-500 focus:border-green-500 focus:outline-none"
                  data-testid="aux-preview-image-path"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-xs font-medium text-slate-300">yaml_path</label>
                <input
                  value={auxFiles.yaml_path}
                  onChange={(e) =>
                    setAuxFiles((prev) => ({ ...prev, yaml_path: e.target.value }))
                  }
                  placeholder="/path/to/model.yaml"
                  className="w-full rounded border border-slate-700 bg-slate-800 p-1.5 text-sm text-slate-200 placeholder-slate-500 focus:border-green-500 focus:outline-none"
                  data-testid="aux-yaml-path"
                />
              </div>
            </div>
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={handleSaveAuxFiles}
                disabled={saving}
                className="rounded border border-green-500/30 bg-green-500/10 px-3 py-1.5 text-sm text-green-400 hover:bg-green-500/20 disabled:opacity-50"
                data-testid="save-aux-files"
              >
                {saving ? '保存中…' : '保存'}
              </button>
            </div>
          </div>
        )}

        <div className="mt-3 flex justify-end border-t border-slate-800 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-slate-800 bg-slate-900 px-3 py-1 text-sm text-slate-200 hover:border-slate-700"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}
