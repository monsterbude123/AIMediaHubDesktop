// ── DependencyGraph (D-G: 依赖图管理) ──
// 列表/图谱双视图 | D-G 3 枚举关系类型 | D-5 附属文件编辑 | D-11 model_type 单值说明
//
// L8 治本: listModels 返回 ModelView[],本地用 viewToModel 桥接为 @deprecated Model
// 警告: getModel 返回的 ModelView 黑名单 cm_info_path/preview_image_path/yaml_path
//   → 附属文件编辑 UI 永远显示空值,L9 重构此组件时需另加端点(本变更超 L8 范围)
//
// T17 P0 (2026-07-19): 样式合规化
//   - max-w-2xl → max-w-4xl
//   - text-muted-foreground / bg-muted / border-primary / text-primary
//     → 统一改为 text-slate-400 / bg-slate-800 / border-green-500 / text-green-400
//   - 删除"Phase B 接入"等过时注释

import { useState, useEffect, useCallback } from 'react';
import type {
  Model,
  ResolvedDependency,
  ReverseDependency,
  RelationType,
} from './types';
import {
  listResolvedDependencies,
  addModelDependency,
  removeModelDependency,
  listReverseDeps,
  listModels,
  patchAuxiliaryFiles,
  getModel,
  viewToModel,
} from './api-client';

// ── Props ──

interface DependencyGraphProps {
  modelId: number;
  modelName: string;
  onClose: () => void;
}

// ── Constants ──

const RELATION_TYPES: RelationType[] = ['requires', 'compatible_with', 'variant_of'];

const RELATION_LABELS: Record<RelationType, string> = {
  requires: '必需依赖',
  compatible_with: '兼容搭配',
  variant_of: '变体关系',
};

const RELATION_COLORS: Record<RelationType, string> = {
  requires: 'text-amber-400',
  compatible_with: 'text-cyan-400',
  variant_of: 'text-purple-400',
};

const RELATION_COLORS_GRAPH: Record<RelationType, string> = {
  requires: '#FF6B6B',
  compatible_with: '#4ECDC4',
  variant_of: '#A78BFA',
};

function formatFileSize(bytes: number | null): string {
  if (bytes == null) return '-';
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)}GB`;
}

// ── Component ──

export function DependencyGraph({
  modelId,
  modelName,
  onClose,
}: DependencyGraphProps) {
  // 视图模式
  const [viewMode, setViewMode] = useState<'list' | 'graph'>('list');

  // 依赖数据
  const [deps, setDeps] = useState<ResolvedDependency[]>([]);
  const [reverseDeps, setReverseDeps] = useState<ReverseDependency[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 添加依赖对话框
  const [addOpen, setAddOpen] = useState(false);
  const [addPresetRelation, setAddPresetRelation] = useState<RelationType>('requires');
  const [addSearch, setAddSearch] = useState('');
  const [addCandidates, setAddCandidates] = useState<Model[]>([]);
  const [addSelectedId, setAddSelectedId] = useState<number | null>(null);
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // 附属文件编辑
  const [auxFiles, setAuxFiles] = useState<{
    cm_info_path: string | null;
    preview_image_path: string | null;
    yaml_path: string | null;
  }>({ cm_info_path: null, preview_image_path: null, yaml_path: null });
  const [editingAuxField, setEditingAuxField] = useState<
    'cm_info_path' | 'preview_image_path' | 'yaml_path' | null
  >(null);
  const [auxEditValue, setAuxEditValue] = useState('');
  const [auxSubmitting, setAuxSubmitting] = useState(false);

  // ── 加载依赖 ──

  const loadDeps = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [resolved, rev, model] = await Promise.all([
        listResolvedDependencies(modelId),
        listReverseDeps(modelId),
        // L8: listModels 返回 ModelView[],桥接为 @deprecated Model
        listModels({}).then((r) => r.items.map(viewToModel)),
      ]);

      setDeps(resolved);

      // 解析反向依赖的模型名
      const modelMap = new Map<number, Model>();
      for (const m of model) modelMap.set(m.id, m);

      // 解析 getModel 来取 aux 文件 (L8: ModelView 黑名单 — 永远 null,L9 单独端点)
      try {
        const detail = await getModel(modelId);
        // ModelView 黑名单 cm_info_path 等字段 — viewToModel 桥接后为 null
        const legacy = viewToModel(detail);
        setAuxFiles({
          cm_info_path: legacy.cm_info_path,
          preview_image_path: legacy.preview_image_path,
          yaml_path: legacy.yaml_path,
        });
      } catch {
        // aux 文件加载失败不阻断
      }

      const resolvedRev: ReverseDependency[] = rev.items.map((r) => {
        const depModel = modelMap.get(r.model_id);
        return {
          ...r,
          model_name: depModel?.name ?? null,
          model_type: depModel?.model_type ?? null,
        };
      });
      setReverseDeps(resolvedRev);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载依赖失败');
    } finally {
      setLoading(false);
    }
  }, [modelId]);

  useEffect(() => {
    loadDeps();
  }, [loadDeps]);

  // ── 添加依赖 ──

  const openAddDialog = useCallback(
    async (preset: RelationType) => {
      setAddPresetRelation(preset);
      setAddOpen(true);
      setAddSearch('');
      setAddSelectedId(null);
      setAddError(null);
      try {
        const existingIds = new Set(deps.map((d) => d.depends_on_id));
        const all = await listModels({ page_size: 300 });
        // L8: listModels 返回 ModelView[],桥接为 @deprecated Model
        const items = all.items.map(viewToModel);
        setAddCandidates(
          items.filter(
            (m) => m.id !== modelId && !existingIds.has(m.id)
          )
        );
      } catch {
        setAddCandidates([]);
      }
    },
    [modelId, deps]
  );

  const handleAddSubmit = async () => {
    if (addSelectedId == null) return;
    setAddSubmitting(true);
    setAddError(null);
    try {
      await addModelDependency(modelId, {
        depends_on_id: addSelectedId,
        relation_type: addPresetRelation,
        is_required: addPresetRelation === 'requires',
      });
      setAddOpen(false);
      await loadDeps();
    } catch (e) {
      setAddError(e instanceof Error ? e.message : '添加失败');
    } finally {
      setAddSubmitting(false);
    }
  };

  // ── 删除依赖 ──

  const handleDelete = async (dependsOnId: number) => {
    try {
      await removeModelDependency(modelId, dependsOnId);
      await loadDeps();
    } catch (e) {
      // 删除失败静默（后端可能未实现 DELETE 端点）
      console.warn('removeModelDependency failed:', e);
    }
  };

  // ── 附属文件编辑 ──

  const openAuxEdit = (field: 'cm_info_path' | 'preview_image_path' | 'yaml_path') => {
    setEditingAuxField(field);
    setAuxEditValue(auxFiles[field] ?? '');
  };

  const handleAuxSave = async () => {
    if (!editingAuxField) return;
    setAuxSubmitting(true);
    try {
      const patch: Record<string, string> = {};
      patch[editingAuxField] = auxEditValue;
      const updated = await patchAuxiliaryFiles(modelId, patch);
      // L8: patchAuxiliaryFiles 返回 ModelView,黑名单字段为 null — viewToModel 桥接
      const legacy = viewToModel(updated);
      setAuxFiles({
        cm_info_path: legacy.cm_info_path,
        preview_image_path: legacy.preview_image_path,
        yaml_path: legacy.yaml_path,
      });
      setEditingAuxField(null);
    } catch {
      // 静默失败
    } finally {
      setAuxSubmitting(false);
    }
  };

  // ── 按 relation_type 分组 ──

  const grouped = {
    requires: deps.filter((d) => d.relation_type === 'requires'),
    compatible_with: deps.filter((d) => d.relation_type === 'compatible_with'),
    variant_of: deps.filter((d) => d.relation_type === 'variant_of'),
  };

  const addCandidatesFiltered = addSearch
    ? addCandidates.filter((m) =>
        m.name.toLowerCase().includes(addSearch.toLowerCase())
      )
    : addCandidates;

  // ── Render ──

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      data-testid="dependency-graph"
    >
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded border border-slate-800 bg-slate-900 p-4 text-slate-100 shadow-lg">
        {/* 标题栏 */}
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold">依赖关系管理</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-100 text-xl leading-none"
            data-testid="dependency-graph-close"
          >
            ×
          </button>
        </div>

        {/* 当前模型信息 */}
        <p className="mb-3 text-sm text-slate-400">
          当前模型: {modelName} (id={modelId})
        </p>

        {/* 视图切换 */}
        <div className="mb-3 flex gap-2">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`rounded px-3 py-1 text-sm transition-colors ${
              viewMode === 'list'
                ? 'border border-green-500/30 bg-green-500/10 text-green-400'
                : 'border border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
            }`}
            data-testid="dependency-graph-view-list"
          >
            列表视图
          </button>
          <button
            type="button"
            onClick={() => setViewMode('graph')}
            className={`rounded px-3 py-1 text-sm ${
              viewMode === 'graph'
                ? 'border border-green-500/30 bg-green-500/10 text-green-400'
                : 'border border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
            }`}
            data-testid="dependency-graph-view-graph"
          >
            图谱视图
          </button>
        </div>

        {/* 错误提示 */}
        {error && (
          <div className="mb-3 rounded bg-red-500/10 p-2 text-xs text-red-400" data-testid="dependency-graph-error">
            {error}
          </div>
        )}

        {/* 加载态 */}
        {loading && (
          <div className="flex items-center justify-center py-8" data-testid="dependency-graph-loading">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-green-500 border-t-transparent" />
            <span className="ml-2 text-sm text-slate-400">加载依赖...</span>
          </div>
        )}

        {/* 空状态 */}
        {!loading && !error && deps.length === 0 && (
          <div className="rounded border border-dashed border-slate-700 py-8 text-center" data-testid="dependency-graph-empty">
            <div className="mb-2 text-4xl text-slate-400">🔗</div>
            <p className="text-sm text-slate-400">暂无依赖关系</p>
            <p className="mb-3 text-xs text-slate-500">
              为这个模型添加依赖，让其他用户知道需要什么
            </p>
            <div className="flex justify-center gap-2">
              {RELATION_TYPES.map((rt) => (
                <button
                  key={rt}
                  type="button"
                  onClick={() => openAddDialog(rt)}
                  className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-slate-200 hover:bg-slate-700"
                  data-testid={`dependency-graph-add-empty-${rt}`}
                >
                  + 添加 {RELATION_LABELS[rt]}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 列表视图 */}
        {!loading && !error && deps.length > 0 && viewMode === 'list' && (
          <div data-testid="dependency-graph-list-view">
            {RELATION_TYPES.map((rt) => {
              const items = grouped[rt];
              if (items.length === 0) return null;
              return (
                <div key={rt} className="mb-4">
                  <div className={`mb-1 text-sm font-semibold ${RELATION_COLORS[rt]}`}>
                    {RELATION_LABELS[rt]}
                  </div>
                  <div className="mb-2 border-t" />
                  <table className="w-full text-xs" data-testid={`dependency-graph-section-${rt}`}>
                    <thead>
                      <tr className="text-left text-slate-500">
                        <th className="pb-1">模型名</th>
                        <th className="pb-1">类型</th>
                        <th className="pb-1">大小</th>
                        <th className="pb-1">状态</th>
                        <th className="pb-1">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((d) => (
                        <tr key={d.depends_on_id} className="border-t">
                          <td className="py-1">
                            {d.target_name ? (
                              <span>{d.target_name}</span>
                            ) : (
                              <span className="text-red-400">未知 (id={d.depends_on_id})</span>
                            )}
                          </td>
                          <td className="py-1 text-slate-400">
                            {d.target_model_type ?? '-'}
                          </td>
                          <td className="py-1 text-slate-400">
                            {formatFileSize(d.target_file_size)}
                          </td>
                          <td className="py-1">
                            {d.target_name ? (
                              <span className="text-green-400">已安装</span>
                            ) : (
                              <span className="text-red-400">缺失</span>
                            )}
                          </td>
                          <td className="py-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(d.depends_on_id)}
                              className="text-red-400 hover:text-red-700"
                              data-testid={`dependency-graph-delete-${d.depends_on_id}`}
                            >
                              ×
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <button
                    type="button"
                    onClick={() => openAddDialog(rt)}
                    className="mt-1 text-xs text-green-400 hover:underline"
                    data-testid={`dependency-graph-add-${rt}`}
                  >
                    + 添加 {RELATION_LABELS[rt]}
                  </button>
                </div>
              );
            })}

            {/* 反向依赖 */}
            {reverseDeps.length > 0 && (
              <div className="mb-4">
                <div className="mb-1 text-sm font-semibold text-green-400">
                  ← 被以下模型依赖（{reverseDeps.length} 个）
                </div>
                <div className="mb-2 border-t" />
                <table className="w-full text-xs" data-testid="dependency-graph-section-reverse">
                  <thead>
                    <tr className="text-left text-slate-400">
                      <th className="pb-1">模型名</th>
                      <th className="pb-1">类型</th>
                      <th className="pb-1">关系类型</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reverseDeps.map((r) => (
                      <tr key={r.id} className="border-t">
                        <td className="py-1">{r.model_name ?? `id=${r.model_id}`}</td>
                        <td className="py-1 text-slate-400">{r.model_type ?? '-'}</td>
                        <td className={RELATION_COLORS[r.relation_type]}>
                          {RELATION_LABELS[r.relation_type]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* 图谱视图 (卡片网格) */}
        {!loading && !error && deps.length > 0 && viewMode === 'graph' && (
          <div data-testid="dependency-graph-graph-view" className="mb-4">
            {/* 中心节点 */}
            <div className="mb-3 rounded border-2 border-green-500 bg-slate-800/30 p-2 text-center text-sm font-semibold">
              ★ {modelName} (id={modelId})
            </div>

            {/* 依赖卡片网格 */}
            <div className="grid grid-cols-2 gap-2">
              {RELATION_TYPES.flatMap((rt) =>
                grouped[rt].map((d) => (
                  <div
                    key={d.depends_on_id}
                    className="rounded border p-2 text-xs"
                    style={{
                      borderLeftColor: RELATION_COLORS_GRAPH[rt],
                      borderLeftWidth: 3,
                    }}
                    data-testid={`dependency-graph-card-${d.depends_on_id}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium truncate">
                        {d.target_name ?? `id=${d.depends_on_id}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDelete(d.depends_on_id)}
                        className="text-red-400 hover:text-red-700"
                        data-testid={`dependency-graph-delete-${d.depends_on_id}`}
                      >
                        ×
                      </button>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-slate-400">
                      <span>{d.target_model_type ?? '-'}</span>
                      <span>·</span>
                      <span>{formatFileSize(d.target_file_size)}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <span className={RELATION_COLORS[rt]}>
                        {RELATION_LABELS[rt]}
                      </span>
                      <span>·</span>
                      {d.target_name ? (
                        <span className="text-green-400">已安装</span>
                      ) : (
                        <span className="text-red-400">缺失</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* 图例 */}
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-400">
              {RELATION_TYPES.map((rt) => (
                <div key={rt} className="flex items-center gap-1">
                  <span
                    className="inline-block h-3 w-6 rounded"
                    style={{ backgroundColor: RELATION_COLORS_GRAPH[rt] }}
                  />
                  <span>{RELATION_LABELS[rt]}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 附属文件区域 (D-5) */}
        {!loading && (
          <div className="mb-3 border-t pt-3" data-testid="dependency-graph-auxiliary">
            <div className="mb-1 text-sm font-semibold text-slate-400">附属文件</div>
            {(['cm_info_path', 'preview_image_path', 'yaml_path'] as const).map((field) => {
              const labelMap: Record<string, string> = {
                cm_info_path: '.cm-info.json',
                preview_image_path: '.preview.png',
                yaml_path: '.yaml',
              };
              const val = auxFiles[field];
              return (
                <div key={field} className="flex items-center justify-between py-1 text-xs">
                  <span className="text-slate-400">{labelMap[field]}:</span>
                  {editingAuxField === field ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={auxEditValue}
                        onChange={(e) => setAuxEditValue(e.target.value)}
                        className="w-64 rounded border border-slate-700 bg-slate-950 px-1 py-0.5 text-xs text-slate-100"
                        data-testid={`dependency-graph-aux-input-${field}`}
                      />
                      <button
                        type="button"
                        onClick={handleAuxSave}
                        disabled={auxSubmitting}
                        className="rounded border border-green-500/30 bg-green-500/10 px-2 py-0.5 text-xs text-green-400"
                        data-testid={`dependency-graph-aux-save-${field}`}
                      >
                        {auxSubmitting ? '...' : '保存'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingAuxField(null)}
                        className="text-slate-400 hover:text-slate-200"
                      >
                        ×
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className={val ? 'text-green-400' : 'text-slate-500'}>
                        {val ? val.substring(val.length > 40 ? val.length - 40 : 0) : '⊘ 未关联'}
                      </span>
                      <button
                        type="button"
                        onClick={() => openAuxEdit(field)}
                        className="text-green-400 hover:underline"
                        data-testid={`dependency-graph-aux-edit-${field}`}
                      >
                        编辑
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* D-11 说明 */}
        {!loading && (
          <p className="mb-3 text-xs text-slate-400">
            D-11: 依赖图编辑不影响 model_type 单值
          </p>
        )}

        {/* 底部按钮 */}
        <div className="flex justify-end border-t border-slate-800 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-slate-700 bg-slate-800 px-3 py-1 text-sm text-slate-200 hover:bg-slate-700"
            data-testid="dependency-graph-footer-close"
          >
            关闭
          </button>
        </div>
      </div>

      {/* ── 添加依赖对话框 ── */}
      {addOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/30"
          data-testid="dependency-graph-add-dialog"
        >
          <div className="w-full max-w-md rounded border border-slate-800 bg-slate-900 p-4 text-slate-100 shadow-lg">
            <h4 className="mb-3 text-base font-semibold">添加依赖关系</h4>
            <p className="mb-3 text-xs text-slate-400">
              当前模型: {modelName} (id={modelId})
            </p>

            {/* 关系类型选择 (D-G 3 枚举) */}
            <div className="mb-3">
              <div className="mb-1 text-sm font-medium">依赖类型:</div>
              <div className="flex gap-3">
                {RELATION_TYPES.map((rt) => (
                  <label key={rt} className="flex items-center gap-1 text-sm">
                    <input
                      type="radio"
                      name="relation_type"
                      value={rt}
                      checked={addPresetRelation === rt}
                      onChange={() => setAddPresetRelation(rt)}
                      data-testid={`dependency-graph-add-relation-${rt}`}
                    />
                    <span className={RELATION_COLORS[rt]}>{RELATION_LABELS[rt]}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* 搜索目标模型 */}
            <div className="mb-3">
              <div className="mb-1 text-sm font-medium">选择目标模型</div>
              <input
                type="text"
                value={addSearch}
                onChange={(e) => setAddSearch(e.target.value)}
                placeholder="搜索模型..."
                className="w-full rounded border px-2 py-1 text-sm"
                data-testid="dependency-graph-add-search"
              />
            </div>

            {/* 候选列表 */}
            <div className="mb-3 max-h-40 overflow-y-auto rounded border text-xs">
              {addCandidatesFiltered.length === 0 ? (
                <div className="p-2 text-slate-500">无可用模型</div>
              ) : (
                addCandidatesFiltered.map((m) => (
                  <label
                    key={m.id}
                    className={`flex cursor-pointer items-center gap-2 p-2 hover:bg-slate-800 ${
                      addSelectedId === m.id ? 'bg-slate-800' : ''
                    }`}
                  >
                    <input
                      type="radio"
                      name="target_model"
                      value={m.id}
                      checked={addSelectedId === m.id}
                      onChange={() => setAddSelectedId(m.id)}
                      data-testid={`dependency-graph-add-candidate-${m.id}`}
                    />
                    <span>{m.name}</span>
                    <span className="text-slate-400">
                      ({m.model_type ?? '-'}, {formatFileSize(m.file_size)})
                    </span>
                  </label>
                ))
              )}
            </div>

            {/* 错误 */}
            {addError && (
              <div className="mb-3 rounded border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-400" data-testid="dependency-graph-add-error">
                {addError}
              </div>
            )}

            {/* D-11 说明 */}
            <p className="mb-3 text-xs text-slate-400">
              D-11: 添加依赖不修改 model_type 单值
            </p>

            {/* 按钮 */}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded border border-slate-700 px-3 py-1 text-sm text-slate-200 hover:bg-slate-800"
                data-testid="dependency-graph-add-cancel"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleAddSubmit}
                disabled={addSelectedId == null || addSubmitting}
                className="rounded border border-green-500/30 bg-green-500/10 px-3 py-1 text-sm text-green-400 hover:bg-green-500/20 disabled:opacity-50"
                data-testid="dependency-graph-add-submit"
              >
                {addSubmitting ? '提交中...' : '添加'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
