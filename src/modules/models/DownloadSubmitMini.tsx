// ── DownloadSubmitMini (闭环 F: 1 字段极简弹窗) ──
// 21 接入: 提交后 useTaskPlatformStore.upsertTask({ moduleKind: 'model' })
//
// T21 (2026-07-19): 双模式支持
//   - URL 模式 (default): 现有 civitai URL 输入
//   - Hash 模式: sha256 / blake3 64 hex 输入 + 算法下拉
// 提交 payload 改为 discriminated union: DownloadPayload
//   - { mode: 'url', url, targetPath? }
//   - { mode: 'hash', hash, algorithm, targetPath? }
//
// T23-B (2026-07-19): 提交后反馈 (success/error 状态)
//   - 成功: 显示 task_id 前 8 位 + 「查看进度」跳到 #top-task-status-bar
//   - 失败: 显示错误信息, 表单仍可编辑
//   - onSubmit 签名变更: (payload) => Promise<string> 返回 task_id

import { useMemo, useState } from 'react';

export type HashAlgorithm = 'sha256' | 'blake3';

export type DownloadPayload =
  | { mode: 'url'; url: string; targetPath?: string }
  | { mode: 'hash'; hash: string; algorithm: HashAlgorithm; targetPath?: string };

interface DownloadSubmitMiniProps {
  /** 提交回调 — 返回 task_id (T23-B: UI 用前 8 位展示)
   *  允许 undefined 返回 — 失败/取消时 onSubmit 可能不返回 task_id */
  onSubmit: (payload: DownloadPayload) => string | undefined | Promise<string | undefined>;
  onClose: () => void;
}

type Tab = 'url' | 'hash';

type SubmitState =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'success'; taskId: string }
  | { kind: 'error'; message: string };

/** 64 字符十六进制校验 — sha256 与 blake3 都是 64 字符
 *  返回 null 表示合法,否则返回错误文案
 */
function validateHash(value: string): string | null {
  if (value.length === 0) return '请输入 64 字符 hash';
  if (value.length !== 64) return `长度需 64 字符,当前 ${value.length}`;
  if (!/^[0-9a-fA-F]+$/.test(value)) return '仅允许十六进制字符 (0-9, a-f, A-F)';
  return null;
}

export function DownloadSubmitMini({ onSubmit, onClose }: DownloadSubmitMiniProps) {
  const [tab, setTab] = useState<Tab>('url');

  // URL 模式
  const [url, setUrl] = useState('');

  // Hash 模式
  const [hash, setHash] = useState('');
  const [algorithm, setAlgorithm] = useState<HashAlgorithm>('sha256');

  // T23-B: 提交状态机 (idle / submitting / success / error)
  const [state, setState] = useState<SubmitState>({ kind: 'idle' });

  const hashError = useMemo(() => validateHash(hash), [hash]);
  const hashValid = hashError === null;

  const canSubmit =
    (tab === 'url' ? url.trim().length > 0 : hashValid) && state.kind !== 'submitting';

  const handleSubmit = async () => {
    if (!canSubmit) return;
    const payload: DownloadPayload =
      tab === 'url'
        ? { mode: 'url', url: url.trim() }
        : { mode: 'hash', hash, algorithm };

    setState({ kind: 'submitting' });
    try {
      const taskId = await onSubmit(payload);
      // 防御: 兼容 onSubmit 返回非字符串 (T22-B/C mock 可能返回 DownloadResponse)
      const finalId = typeof taskId === 'string' ? taskId : '';
      setState({ kind: 'success', taskId: finalId });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setState({ kind: 'error', message });
    }
  };

  // T23-B: success 状态 — 显示 task_id + 跳到进度条 + 手动关闭
  if (state.kind === 'success') {
    const shortId = state.taskId.length >= 8 ? state.taskId.slice(0, 8) : state.taskId;
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
        data-testid="download-submit-mini"
      >
        <div
          data-testid="download-feedback-success"
          className="w-full max-w-md rounded border border-green-500/30 bg-slate-900 p-4 text-slate-100 shadow-lg"
        >
          <h3 className="mb-2 text-lg font-semibold text-green-400">✓ 任务已加入队列</h3>
          <p
            className="mb-1 text-sm text-slate-300"
            data-testid="download-feedback-message"
          >
            任务已提交,后台正在处理
          </p>
          <p className="mb-3 text-xs text-slate-400">
            任务 ID:{' '}
            <span
              className="font-mono text-green-400"
              data-testid="download-feedback-task-id"
            >
              {shortId}
            </span>
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <a
              href="#top-task-status-bar"
              data-testid="download-feedback-view-progress"
              className="rounded border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-sm text-blue-400 hover:bg-blue-500/20"
              onClick={(e) => {
                // 阻止默认跳转 (测试环境无 hash target), 在浏览器中由浏览器处理
                if (typeof window !== 'undefined') {
                  e.preventDefault();
                  const el = document.getElementById('top-task-status-bar');
                  if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }
                  onClose();
                }
              }}
            >
              查看进度 →
            </a>
            <button
              type="button"
              onClick={onClose}
              data-testid="download-feedback-close"
              className="rounded border border-slate-700 bg-slate-800 px-3 py-1 text-sm text-slate-200 hover:border-slate-600"
            >
              关闭
            </button>
          </div>
        </div>
      </div>
    );
  }

  // T23-B: error 状态 (不进入 success, 保留表单) — 但下面表单已经包含此态
  // 因为表单一直在 mount, 我们只在表单底部展示错误条
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      data-testid="download-submit-mini"
    >
      <div className="w-full max-w-md rounded border border-slate-800 bg-slate-900 p-4 text-slate-100 shadow-lg">
        <h3 className="mb-2 text-lg font-semibold">⬇ 下载模型 (闭环 F)</h3>
        <p className="mb-3 text-xs text-slate-400">
          21 接入: 提交后 21 store upsertTask · 8 SSE model.* 事件 · 5 emoji + 4 批量按钮
        </p>

        {/* T23-B: 错误状态条 (仅 error 时显示) */}
        {state.kind === 'error' && (
          <div
            data-testid="download-feedback-error"
            className="mb-3 rounded border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-400"
            role="alert"
          >
            ⚠ 提交失败: {state.message}
          </div>
        )}

        {/* Tab 切换 */}
        <div
          className="mb-3 flex gap-1 border-b border-slate-800"
          role="tablist"
          data-testid="download-tab-list"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'url'}
            onClick={() => setTab('url')}
            className={`px-3 py-1 text-sm transition-colors ${
              tab === 'url'
                ? 'border-b-2 border-green-500 text-green-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            data-testid="download-tab-url"
          >
            🔗 URL 下载
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'hash'}
            onClick={() => setTab('hash')}
            className={`px-3 py-1 text-sm transition-colors ${
              tab === 'hash'
                ? 'border-b-2 border-green-500 text-green-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            data-testid="download-tab-hash"
          >
            # Hash 下载
          </button>
        </div>

        {/* URL 模式 */}
        {tab === 'url' && (
          <div data-testid="download-url-panel">
            <label className="mb-1 block text-xs text-slate-400">Civitai URL</label>
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://civitai.com/api/download/models/..."
              className="mb-2 w-full rounded border border-slate-700 bg-slate-800 p-1 text-sm text-slate-200 placeholder-slate-500 focus:border-green-500 focus:outline-none"
              data-testid="download-url-input"
            />
          </div>
        )}

        {/* Hash 模式 */}
        {tab === 'hash' && (
          <div data-testid="download-hash-panel">
            <label className="mb-1 block text-xs text-slate-400">Hash (64 hex)</label>
            <div className="relative">
              <input
                value={hash}
                onChange={(e) => setHash(e.target.value)}
                placeholder="83E41E6EB611F401696047925FEA73E605911FB15B45C41316DB5AAA5ECE5D38"
                className={`w-full rounded border bg-slate-800 p-1 pr-8 font-mono text-xs text-slate-200 placeholder-slate-500 focus:outline-none ${
                  hash.length === 0
                    ? 'border-slate-700 focus:border-green-500'
                    : hashValid
                      ? 'border-green-500/50 focus:border-green-500'
                      : 'border-red-500/50 focus:border-red-500'
                }`}
                data-testid="download-hash-input"
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
              />
              {/* 实时校验状态图标 */}
              {hash.length > 0 && (
                <span
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-sm"
                  data-testid="download-hash-status"
                  data-valid={hashValid ? 'true' : 'false'}
                >
                  {hashValid ? '✅' : '❌'}
                </span>
              )}
            </div>
            {/* 校验失败原因 */}
            {hash.length > 0 && !hashValid && (
              <p
                className="mt-1 text-xs text-red-400"
                data-testid="download-hash-error"
              >
                {hashError}
              </p>
            )}

            <label className="mb-1 mt-3 block text-xs text-slate-400">算法</label>
            <select
              value={algorithm}
              onChange={(e) => setAlgorithm(e.target.value as HashAlgorithm)}
              className="w-full rounded border border-slate-700 bg-slate-800 p-1 text-sm text-slate-200 focus:border-green-500 focus:outline-none"
              data-testid="download-algorithm-select"
            >
              <option value="sha256">SHA-256</option>
              <option value="blake3">BLAKE3</option>
            </select>
            <p className="mt-1 text-xs text-slate-500">
              mock-first: 仅记录 hash+algorithm,不入任务队列。
            </p>
          </div>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-slate-800 bg-slate-900 px-3 py-1 text-sm text-slate-200 hover:border-slate-700"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="rounded border border-green-500/30 bg-green-500/10 px-3 py-1 text-sm text-green-400 hover:bg-green-500/20 disabled:opacity-50"
            data-testid="download-submit"
          >
            {state.kind === 'submitting' ? '提交中…' : '提交'}
          </button>
        </div>
      </div>
    </div>
  );
}
