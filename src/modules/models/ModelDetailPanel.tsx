// ── ModelDetailPanel (T18 P0 全面 UI/UX 优化 + 去重视觉强化 — 2026-07-19) ──
//
// T17 P0 变更清单:
//   1. 8-12px padding + hover:bg-slate-800/50 表格行高亮
//   2. hash 显示 font-mono + 16 位 + Copy 按钮 (lucide Copy icon)
//   3. cm_info_path/preview_image_path/yaml_path 3 input → 1 个 "附属文件" 按钮 + AuxiliaryFilesDialog
//   4. 删除 MOCK_CAPABILITIES_BY_TYPE / MOCK_QUALITY_SCORES / MOCK_DEPENDENCIES / MOCK_TAGS
//   5. 删除 "Phase B 接入" / "真实 xx 在 Phase B 接入" 等过时注释
//
// T18 P0 变更清单 (用户反馈: "模型管理的去重如何处理的,我目前没有看见这个" + "详情页太拥挤了,可以做宽一点"):
//   1. 标题 truncate + title + min-w-0/flex-1
//   2. 操作按钮: 横向 flex-row gap-1 (之前是竖排风险 → 显式锁定)
//   3. Tab 栏: 7 Tab 等分 grid grid-cols-7
//   4. 基础 Tab 字段: 2 列 grid (label/value)
//   5. 友好空状态: 能力/质量/依赖/标签 Tab 用 lucide icon + 提示 + 副文案
//   6. 重复项卡片: hash 在 duplicateGroups 中 → 顶部显示黄色边框卡 + "查看重复 →" 按钮
//
// ponytail: 纯展示组件 + 弹窗触发 | 触发条件: 字段增减时调整 TAB + DTO 字段
// 添加日期: 2026-07-19

import { useState, useMemo } from 'react';
import { Copy, Check, Inbox, FileQuestion, Network, Tag, ChevronDown, ChevronUp } from 'lucide-react';
import type { Model, ModelType, DuplicateGroup } from './types';
import TopTaskStatusBar from '../../components/bottom-panel/queue/TopTaskStatusBar';
import TaskPlatformView from '../../components/bottom-panel/queue/TaskPlatformView';
import { AuxiliaryFilesDialog, type AuxiliaryFiles } from './AuxiliaryFilesDialog';

interface ModelDetailPanelProps {
  model: Model;
  onPatchModel: (patch: Partial<Model>) => Promise<void>;
  onPatchAux: (files: { cm_info_path?: string; preview_image_path?: string; yaml_path?: string }) => Promise<void>;
  onOpenTagManagement: () => void;
  onOpenDependencyGraph: () => void;
  onArchive: () => void;
  onRestore: () => void;
  /** L6: 联网同步元数据回调 (C2) */
  onSyncMetadata?: () => void;
  /** T18: 重复组(仅当本模型 hash 在某组中时由父组件传入) */
  duplicateGroups?: DuplicateGroup[];
}

const VALID_MODEL_TYPES: ModelType[] = [
  'checkpoint',
  'lora',
  'vae',
  'tts',
  'llm',
  'embedding',
  'upscaler',
  'controlnet',
  'ipadapter',
];

// T20 P0: 详情页改为全屏 Drawer (100% 宽) 后,单字简称失去意义,恢复全称
const TABS: Array<{ key: string; full: string }> = [
  { key: '基础', full: '基础信息' },
  { key: '能力', full: '能力标签' },
  { key: '质量', full: '质量评分' },
  { key: '依赖', full: '依赖关系' },
  { key: '标签', full: '标签' },
  { key: '任务', full: '任务' },
  { key: 'JSON', full: 'JSON 视图' },
];
type Tab = (typeof TABS)[number]['key'];

/** 格式化 file_size 为人类可读 */
function formatBytes(n: number | null | undefined): string {
  if (n == null) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(2)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

/** Hash 截断 16 位 + Copy 按钮 */
function HashCell({ hash, algo }: { hash: string | null; algo: string | null }) {
  const [copied, setCopied] = useState(false);
  if (!hash) {
    return <span className="text-slate-500 text-xs">—</span>;
  }
  const display = hash.length > 16 ? hash.slice(0, 16) : hash;
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // 静默失败
    }
  };
  return (
    <div className="inline-flex items-center gap-1.5">
      <span className="text-xs text-slate-500">{algo ?? ''}</span>
      <code
        className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-slate-200"
        data-testid="hash-cell"
        title={hash}
      >
        {display}
        {hash.length > 16 && '…'}
      </code>
      <button
        type="button"
        onClick={handleCopy}
        className="rounded p-0.5 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
        title={copied ? '已复制' : '复制 hash'}
        data-testid="hash-copy-btn"
        aria-label="复制 hash"
      >
        {copied ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />}
      </button>
    </div>
  );
}

export function ModelDetailPanel({
  model,
  onPatchModel,
  onPatchAux,
  onOpenTagManagement,
  onOpenDependencyGraph,
  onArchive,
  onRestore,
  onSyncMetadata,
  duplicateGroups,
}: ModelDetailPanelProps) {
  const [activeTab, setActiveTab] = useState<Tab>('基础');
  const [editingType, setEditingType] = useState(false);
  const [tempType, setTempType] = useState<ModelType | ''>(model.model_type ?? '');
  const [auxDialogOpen, setAuxDialogOpen] = useState(false);
  const [dupExpanded, setDupExpanded] = useState(false);

  const handleSaveType = async () => {
    if (tempType && tempType !== model.model_type) {
      await onPatchModel({ model_type: tempType });
    }
    setEditingType(false);
  };

  const handleSaveAux = async (files: AuxiliaryFiles) => {
    await onPatchAux({
      cm_info_path: files.cm_info_path ?? undefined,
      preview_image_path: files.preview_image_path ?? undefined,
      yaml_path: files.yaml_path ?? undefined,
    });
  };

  // L6 治本: JSON Tab 显示用户友好视图(DTO 过滤),不暴露内部字段
  const jsonView = useMemo(
    () => ({
      id: model.id,
      name: model.name,
      model_type: model.model_type,
      model_family: model.model_family,
      framework: model.framework,
      storage: model.storage,
      lifecycle_state: model.lifecycle_state,
      is_archived: model.is_archived,
      is_favorite: model.is_favorite,
      rating: model.rating,
      description: model.description,
      file_size: model.file_size,
      cm_info_path: model.cm_info_path,
      preview_image_path: model.preview_image_path,
      yaml_path: model.yaml_path,
      blake3_hash: model.blake3_hash,
      sha256_hash: model.sha256_hash,
      created_at: model.created_at,
      updated_at: model.updated_at,
      note: '本视图只暴露用户友好字段。JSON Tab 不返回 file_path/hash_algorithm/aigc_meta/raw_json 等内部实现细节。',
    }),
    [model]
  );

  // 附属文件 3 字段当前状态 (用于按钮旁的小标记)
  const auxSummary = useMemo(() => {
    const total = ['cm_info_path', 'preview_image_path', 'yaml_path'] as const;
    const set = total.filter((k) => model[k] != null && model[k] !== '').length;
    return `${set}/${total.length}`;
  }, [model]);

  // T18: 找本模型 hash 所属的重复组 (hash 通过 hash_prefix 前 12 位匹配)
  const currentHashPrefix = useMemo(() => {
    if (model.blake3_hash && model.blake3_hash.length >= 12) return model.blake3_hash.slice(0, 12);
    if (model.sha256_hash && model.sha256_hash.length >= 12) return model.sha256_hash.slice(0, 12);
    return null;
  }, [model]);

  const myDuplicateGroup = useMemo(() => {
    if (!duplicateGroups || !currentHashPrefix) return null;
    return duplicateGroups.find((g) => g.hash_prefix === currentHashPrefix) ?? null;
  }, [duplicateGroups, currentHashPrefix]);

  return (
    <div className="flex h-full flex-col" data-testid="model-detail">
      {/* 标题 + 操作 — T18: 标题 truncate + 按钮显式 flex-row gap-1 */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 p-3">
        <div
          className="min-w-0 flex-1"
          data-testid="model-detail-title-wrapper"
        >
          <h3
            className="truncate text-base font-semibold text-slate-100"
            title={model.name}
          >
            {model.name}
          </h3>
          <div className="text-xs text-slate-500">id: {model.id} · {model.lifecycle_state}</div>
        </div>
        <div
          className="flex shrink-0 flex-row gap-1"
          data-testid="model-detail-actions"
        >
          <button
            type="button"
            onClick={() => onSyncMetadata?.()}
            className="rounded border border-purple-500/30 bg-purple-500/10 px-2 py-1 text-xs text-purple-400 transition-colors duration-200 hover:bg-purple-500/20"
            data-testid="btn-sync-metadata"
            title="从 Civitai 联网拉取最新元数据"
          >
            同步
          </button>
          <button
            type="button"
            onClick={onOpenDependencyGraph}
            className="rounded bg-cyan-500 px-2 py-1 text-xs text-white transition-colors duration-200 hover:bg-cyan-600"
            data-testid="btn-manage-deps"
            title="管理依赖关系"
          >
            依赖
          </button>
          {model.is_archived ? (
            <button
              type="button"
              onClick={onRestore}
              className="rounded bg-yellow-500 px-2 py-1 text-xs text-white transition-colors duration-200 hover:bg-yellow-600"
              data-testid="btn-restore"
              title="恢复模型到热库"
            >
              恢复
            </button>
          ) : (
            <button
              type="button"
              onClick={onArchive}
              className="rounded bg-slate-700 px-2 py-1 text-xs text-white transition-colors duration-200 hover:bg-slate-600"
              data-testid="btn-archive"
              title="归档到冷库"
            >
              归档
            </button>
          )}
        </div>
      </div>

      {/* 21 活跃任务状态栏 (按 model.id 过滤) */}
      <TopTaskStatusBar moduleKind="model" />

      {/* Tab 栏 — T20: 全屏 Drawer 下恢复全称, 7 Tab 等分 */}
      <div
        className="grid grid-cols-7 border-b border-slate-800"
        data-testid="model-detail-tab-bar"
      >
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key as Tab)}
            title={tab.full}
            className={`px-3 py-2 text-xs transition-colors duration-200 ${
              activeTab === tab.key
                ? 'border-b-2 border-green-500 font-medium text-green-400'
                : 'text-slate-500 hover:text-slate-300'
            }`}
            data-testid={`tab-${tab.key}`}
          >
            {tab.full}
          </button>
        ))}
      </div>

      {/* Tab 内容 — T18: 8-12px padding, 2 列 grid for 基础 Tab, 友好空状态 */}
      <div className="flex-1 overflow-auto p-3 text-sm">
        {activeTab === '基础' && (
          <div className="space-y-2" data-testid="tab-content-base">
            {/* T18: 重复项卡片 — myDuplicateGroup 存在时显示 */}
            {myDuplicateGroup && (
              <div
                className="rounded border-2 border-amber-500 bg-amber-500/10 p-2.5"
                data-testid="duplicate-group-card"
              >
                <div className="mb-1 flex items-center gap-2">
                  <span className="text-base">📋</span>
                  <div className="flex-1 text-xs font-medium text-amber-300">
                    该模型存在 {myDuplicateGroup.count - 1} 个重复
                  </div>
                  <button
                    type="button"
                    onClick={() => setDupExpanded((v) => !v)}
                    className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/20 px-2 py-0.5 text-xs text-amber-200 transition-colors duration-200 hover:bg-amber-500/30"
                    data-testid="btn-view-duplicates"
                  >
                    {dupExpanded ? '收起' : '查看重复 →'}
                    {dupExpanded ? <ChevronUp size={10} aria-hidden /> : <ChevronDown size={10} aria-hidden />}
                  </button>
                </div>
                <div className="text-[11px] text-amber-400/80">
                  hash 前缀: <code className="font-mono">{myDuplicateGroup.hash_prefix}</code> ·
                  共享 {formatBytes(myDuplicateGroup.total_size_bytes)}
                </div>
                {dupExpanded && (
                  <div className="mt-2 space-y-1 border-t border-amber-500/30 pt-2">
                    {myDuplicateGroup.models
                      .filter((m) => m.id !== model.id)
                      .map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between rounded bg-slate-900/60 px-2 py-1 text-xs"
                          data-testid={`duplicate-model-${m.id}`}
                        >
                          <div className="min-w-0 flex-1 truncate">
                            <span className="text-slate-200">{m.name}</span>
                            <span className="ml-1 text-[10px] text-slate-500">
                              {m.is_favorite ? '⭐ ' : ''}
                              {m.rating ? `★${m.rating} ` : ''}
                            </span>
                          </div>
                          <div className="shrink-0 text-[10px] text-slate-500">
                            {formatBytes(m.file_size)}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            )}

            <div className="text-xs text-slate-500 break-all" data-testid="base-file-path">
              <span className="font-medium text-slate-300">路径:</span> {model.file_path || '—'}
            </div>

            {/* T18: 基础 Tab 字段 2 列 grid (label/value) */}
            <div
              className="grid grid-cols-2 gap-x-3 gap-y-1.5"
              data-testid="base-fields-grid"
            >
              <div className="text-xs">
                <span className="text-slate-500">大小:</span>
                <span className="ml-1 text-slate-200" data-testid="base-file-size">
                  {formatBytes(model.file_size)}
                </span>
              </div>
              <div className="text-xs">
                <span className="text-slate-500">家族:</span>
                <span className="ml-1 text-slate-200">{model.model_family ?? '—'}</span>
              </div>
              <div className="text-xs">
                <span className="text-slate-500">框架:</span>
                <span className="ml-1 text-slate-200">{model.framework ?? '—'}</span>
              </div>
              <div className="text-xs">
                <span className="text-slate-500">存储:</span>
                <span className="ml-1 text-slate-200">{model.storage}</span>
                {model.is_archived && <span className="ml-1 text-xs text-amber-400">📦 archived</span>}
              </div>
              <div className="col-span-2 text-xs">
                <span className="text-slate-500">Hash:</span>{' '}
                {model.blake3_hash ? (
                  <HashCell hash={model.blake3_hash} algo="blake3" />
                ) : model.sha256_hash ? (
                  <HashCell hash={model.sha256_hash} algo="sha256" />
                ) : (
                  <span className="text-slate-500">—</span>
                )}
              </div>
            </div>

            {/* D-11: model_type 单值编辑 */}
            <div className="mt-3 border-t border-slate-800 pt-2">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">model_type (D-11 单值):</span>
                {!editingType && (
                  <button
                    type="button"
                    onClick={() => setEditingType(true)}
                    className="text-xs text-green-400 transition-colors duration-200 hover:text-green-300"
                  >
                    编辑
                  </button>
                )}
              </div>
              {editingType ? (
                <div className="flex gap-2">
                  <select
                    value={tempType}
                    onChange={(e) => setTempType(e.target.value as ModelType)}
                    className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
                    data-testid="model-type-select"
                  >
                    <option value="">-- 选择 --</option>
                    {VALID_MODEL_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleSaveType}
                    className="rounded border border-green-500/30 bg-green-500/10 px-2 py-1 text-xs text-green-400 transition-colors duration-200 hover:bg-green-500/20"
                  >
                    保存
                  </button>
                </div>
              ) : (
                <span className="text-xs">{model.model_type ?? '(未设置)'}</span>
              )}
            </div>

            {/* D-5 附属文件 — T17: 1 个按钮 + 弹窗 */}
            <div className="mt-3 border-t border-slate-800 pt-2">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">附属文件 (D-5):</span>
                <button
                  type="button"
                  onClick={() => setAuxDialogOpen(true)}
                  className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-xs text-slate-200 transition-colors duration-200 hover:border-green-500/50 hover:text-green-400"
                  data-testid="btn-open-auxiliary-files"
                  title="编辑附属文件路径"
                >
                  📎 附属文件 ({auxSummary})
                </button>
              </div>
              <div className="text-[11px] text-slate-500">
                cm_info_path / preview_image_path / yaml_path
              </div>
            </div>
          </div>
        )}

        {activeTab === '能力' && (
          <div data-testid="tab-content-capabilities">
            <div className="mb-2 text-xs text-slate-500">D-F 14 capability 枚举</div>
            {/* T18: 友好空状态 (icon + 提示 + 副文案) */}
            <div
              className="flex flex-col items-center justify-center py-8 text-center"
              data-testid="capabilities-empty"
            >
              <Inbox className="mb-2 text-slate-600" size={32} aria-hidden />
              <p className="text-sm text-slate-400">暂无能力数据</p>
              <p className="mt-1 text-xs text-slate-500">能力数据由扫描时自动识别</p>
            </div>
          </div>
        )}

        {activeTab === '质量' && (
          <div data-testid="tab-content-quality">
            <div className="mb-2 text-xs text-slate-500">D-H 7 quality dimension</div>
            {/* T18: 友好空状态 */}
            <div
              className="flex flex-col items-center justify-center py-8 text-center"
              data-testid="quality-empty"
            >
              <FileQuestion className="mb-2 text-slate-600" size={32} aria-hidden />
              <p className="text-sm text-slate-400">暂无质量评分</p>
              <p className="mt-1 text-xs text-slate-500">质量评分由后端打分服务生成</p>
            </div>
          </div>
        )}

        {activeTab === '依赖' && (
          <div data-testid="tab-content-dependencies">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs text-slate-500">D-G 3 relation_type · 反向依赖</span>
              <button
                type="button"
                onClick={onOpenDependencyGraph}
                className="rounded bg-cyan-500 px-2 py-1 text-xs text-white transition-colors duration-200 hover:bg-cyan-600"
                data-testid="btn-open-dependency-graph"
              >
                🔗 打开依赖图管理
              </button>
            </div>
            {/* T18: 友好空状态 */}
            <div
              className="flex flex-col items-center justify-center py-8 text-center"
              data-testid="dependencies-empty"
            >
              <Network className="mb-2 text-slate-600" size={32} aria-hidden />
              <p className="text-sm text-slate-400">暂无依赖关系</p>
              <p className="mt-1 text-xs text-slate-500">使用上方"打开依赖图管理"添加依赖</p>
            </div>
          </div>
        )}

        {activeTab === '标签' && (
          <div data-testid="tab-content-tags">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs text-slate-500">手动 + 自动标签</span>
              <button
                type="button"
                onClick={onOpenTagManagement}
                className="rounded border border-green-500/30 bg-green-500/10 px-2 py-1 text-xs text-green-400 transition-colors duration-200 hover:bg-green-500/20"
                data-testid="btn-open-tag-management"
              >
                + 管理标签
              </button>
            </div>
            {/* T18: 友好空状态 */}
            <div
              className="flex flex-col items-center justify-center py-8 text-center"
              data-testid="tags-empty"
            >
              <Tag className="mb-2 text-slate-600" size={32} aria-hidden />
              <p className="text-sm text-slate-400">暂无标签</p>
              <p className="mt-1 text-xs text-slate-500">点击"+ 管理标签"添加</p>
            </div>
          </div>
        )}

        {activeTab === '任务' && (
          <div data-testid="tab-content-tasks" className="flex-1 overflow-auto">
            <div className="mb-2 text-xs text-slate-500">V2 21 TaskPlatformView — 当前模型相关任务</div>
            <TaskPlatformView moduleKind="model" filterId={String(model.id)} compact />
          </div>
        )}

        {activeTab === 'JSON' && (
          <div data-testid="tab-content-json">
            <div className="mb-2 text-xs text-slate-500">
              用户友好 JSON 视图 (内部字段已通过 DTO 过滤 — file_path/hash_algorithm/aigc_meta 等不会显示)
            </div>
            <pre
              className="max-h-96 overflow-auto rounded bg-slate-800 p-2 font-mono text-xs text-slate-200"
              data-testid="json-viewer"
            >
              {JSON.stringify(jsonView, null, 2)}
            </pre>
          </div>
        )}
      </div>

      {/* 附属文件编辑弹窗 */}
      <AuxiliaryFilesDialog
        open={auxDialogOpen}
        initial={{
          cm_info_path: model.cm_info_path,
          preview_image_path: model.preview_image_path,
          yaml_path: model.yaml_path,
        }}
        onSave={handleSaveAux}
        onClose={() => setAuxDialogOpen(false)}
      />
    </div>
  );
}
