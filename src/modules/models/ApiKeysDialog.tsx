// ── ApiKeysDialog (L6 治本 — C1: Civitai/HF/ModelScope API Key 配置) ──
//
// 提供 3 个 provider 的 API Key CRUD:
//   - GET /api/v1/models/api-keys       — 列出 3 个 provider 状态(masked)
//   - POST /api/v1/models/api-keys      — upsert 一个 provider 的 key
//   - DELETE /api/v1/models/api-keys/{provider} — 删除
//
// ponytail: 纯 UI 组件,fetch 在父组件,本组件受控 | 触发条件: provider 列表变更时
// 添加日期: 2026-07-17

import { useState, useEffect } from 'react';
import { listApiKeys, upsertApiKey, deleteApiKey, type ApiKeyInfo } from './api-client';

export interface ApiKeysDialogProps {
  onClose: () => void;
}

const PROVIDER_LABELS: Record<string, string> = {
  civitai: 'Civitai',
  huggingface: 'HuggingFace',
  modelscope: 'ModelScope',
};

const PROVIDER_DESCRIPTIONS: Record<string, string> = {
  civitai: '用于下载 Civitai 模型、查询模型元数据、评分等',
  huggingface: '用于下载 HuggingFace 仓库模型、查询模型卡片等',
  modelscope: '用于下载 ModelScope 模型、查询模型信息等',
};

export function ApiKeysDialog({ onClose }: ApiKeysDialogProps) {
  const [keys, setKeys] = useState<ApiKeyInfo[]>([]);
  const [editingProvider, setEditingProvider] = useState<string | null>(null);
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savingProvider, setSavingProvider] = useState<string | null>(null);

  const loadKeys = async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await listApiKeys();
      setKeys(items);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadKeys();
  }, []);

  const handleSave = async (provider: string) => {
    if (!inputValue.trim()) return;
    setSavingProvider(provider);
    setError(null);
    try {
      await upsertApiKey(provider, inputValue.trim());
      setInputValue('');
      setEditingProvider(null);
      await loadKeys();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSavingProvider(null);
    }
  };

  const handleDelete = async (provider: string) => {
    if (!confirm(`确认删除 ${PROVIDER_LABELS[provider]} API Key?`)) return;
    setError(null);
    try {
      await deleteApiKey(provider);
      await loadKeys();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      data-testid="api-keys-dialog"
    >
      <div className="w-[480px] max-w-[90vw] rounded border border-slate-800 bg-slate-900 shadow-xl">
        {/* 标题栏 */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <h2 className="text-base font-semibold text-slate-100">API Key 管理</h2>
          <button
            onClick={onClose}
            className="text-sm text-slate-500 hover:text-slate-200"
            data-testid="api-keys-close"
            aria-label="关闭"
          >
            ✕
          </button>
        </div>

        <div className="p-4">
          {error && (
            <div
              className="mb-3 rounded border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-300"
              data-testid="api-keys-error"
            >
              ⚠ {error}
            </div>
          )}

          {loading && keys.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">加载中…</div>
          ) : (
            <div className="space-y-3">
              {keys.map((info) => {
                const isEditing = editingProvider === info.provider;
                return (
                  <div
                    key={info.provider}
                    className="rounded border border-slate-800 bg-slate-950 p-3"
                    data-testid={`api-key-row-${info.provider}`}
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium text-slate-100">
                          {PROVIDER_LABELS[info.provider] ?? info.provider}
                        </div>
                        <div className="text-xs text-slate-500">
                          {PROVIDER_DESCRIPTIONS[info.provider] ?? ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        {info.configured ? (
                          <span
                            className={`rounded px-1.5 py-0.5 ${
                              info.source === 'user'
                                ? 'bg-green-500/10 text-green-400'
                                : 'bg-amber-500/10 text-amber-400'
                            }`}
                            data-testid={`api-key-source-${info.provider}`}
                          >
                            {info.source === 'user' ? '已配置' : '环境变量'}
                          </span>
                        ) : (
                          <span
                            className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-500"
                            data-testid={`api-key-source-${info.provider}`}
                          >
                            未配置
                          </span>
                        )}
                      </div>
                    </div>

                    {info.configured && !isEditing && (
                      <div className="mt-2 flex items-center gap-2">
                        <code
                          className="flex-1 truncate rounded bg-slate-800 px-2 py-1 font-mono text-xs text-slate-300"
                          data-testid={`api-key-masked-${info.provider}`}
                        >
                          {info.masked_key ?? '****'}
                        </code>
                        <button
                          onClick={() => {
                            setEditingProvider(info.provider);
                            setInputValue('');
                          }}
                          className="rounded border border-slate-700 px-2 py-0.5 text-xs text-slate-300 hover:border-slate-500"
                          data-testid={`api-key-edit-${info.provider}`}
                        >
                          更新
                        </button>
                        {info.source === 'user' && (
                          <button
                            onClick={() => handleDelete(info.provider)}
                            className="rounded border border-red-500/30 px-2 py-0.5 text-xs text-red-400 hover:bg-red-500/10"
                            data-testid={`api-key-delete-${info.provider}`}
                          >
                            删除
                          </button>
                        )}
                      </div>
                    )}

                    {(!info.configured || isEditing) && (
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          type="password"
                          value={inputValue}
                          onChange={(e) => setInputValue(e.target.value)}
                          placeholder="输入 API Key…"
                          className="flex-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-slate-200 placeholder-slate-500 focus:border-green-500/50 focus:outline-none"
                          data-testid={`api-key-input-${info.provider}`}
                        />
                        <button
                          onClick={() => handleSave(info.provider)}
                          disabled={!inputValue.trim() || savingProvider === info.provider}
                          className="rounded border border-green-500/30 bg-green-500/10 px-2 py-0.5 text-xs text-green-400 hover:bg-green-500/20 disabled:opacity-50"
                          data-testid={`api-key-save-${info.provider}`}
                        >
                          {savingProvider === info.provider ? '保存中…' : '保存'}
                        </button>
                        {isEditing && (
                          <button
                            onClick={() => {
                              setEditingProvider(null);
                              setInputValue('');
                            }}
                            className="rounded border border-slate-700 px-2 py-0.5 text-xs text-slate-400 hover:border-slate-500"
                          >
                            取消
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-4 text-xs text-slate-500">
            API Key 仅存储在本地数据库 (system_settings 表) 或读取环境变量{' '}
            <code className="rounded bg-slate-800 px-1 font-mono">
              DEFAULT_{'{PROVIDER}'}_KEY
            </code>
            ,不会上传到任何服务器。
          </div>
        </div>
      </div>
    </div>
  );
}
