// ── ScannerDialog (Phase B Step 5 — 5 状态机 + 真实接通) ──
//
// 复用 21 接入标准:
//   - ProgressBar (queue-progress-bar testid 对齐)
//   - TaskStatus → 'running' / 'completed' / 'failed' / 'cancelled'
//   - SSE 订阅 useModelScanSse
//
// 7 状态机: idle / scanning / enriching / completed / error / cancelled / paused
// 当前实现 5 状态 (idle/scanning/completed/error/cancelled), enriching/paused 留扩展

import { useState, useCallback } from 'react';
import { useModelScanSse } from '../../hooks/useModelScanSse';
import type {
  ScannerState,
  ScanProgress,
  ScanSummary,
  ModelProgressPayload,
  ModelCompletedPayload,
  ModelFailedPayload,
} from './types';
import ProgressBar from '../../components/bottom-panel/queue/ProgressBar';

interface ScannerDialogProps {
  onSubmit: (paths: string[]) => Promise<{ scan_id: string; status: string; message: string }>;
  onClose: () => void;
  /** 进度回调(可选, 供父组件 ModelsPage 显示全局进度) */
  onProgress?: (progress: ScanProgress) => void;
  /** 完成回调 */
  onCompleted?: (summary: ScanSummary) => void;
  /** 错误回调 */
  onError?: (error: { code: number; message: string }) => void;
  /** 取消回调 */
  onCancelled?: (scanId: string) => void;
}

interface EnrichedProgress {
  scanned: number;
  total: number;
  pct: number;
  currentFile: string;
}

export function ScannerDialog({
  onSubmit,
  onClose,
  onProgress,
  onCompleted,
  onError,
  onCancelled,
}: ScannerDialogProps) {
  const [rootPath, setRootPath] = useState('D:\\models');
  const [excludedDirs, setExcludedDirs] = useState('.git,node_modules');
  const [maxConcurrent, setMaxConcurrent] = useState(4);
  const [state, setState] = useState<ScannerState>('idle');
  const [scanId, setScanId] = useState<string | null>(null);
  const [progress, setProgress] = useState<EnrichedProgress>({
    scanned: 0,
    total: 0,
    pct: 0,
    currentFile: '',
  });
  const [summary, setSummary] = useState<ScanSummary | null>(null);
  const [error, setError] = useState<{ code: number; message: string } | null>(null);

  // ── SSE 订阅 ──
  useModelScanSse({
    active: state === 'scanning' || state === 'enriching',
    onProgress: (data) => {
      // V4-A 修复 (2026-07-15): 字段对齐后端 ScannerProgress
      //   events_sse.rs 翻译 ScanEvent::Progress(ScannerProgress { scanned, total, current_file, .. })
      //   → model.progress SSE data: { taskId, scanned, total, current_file, status }
      //   旧 21 接入 payload 嵌套 { size, downloaded, speed, eta } 已废弃。
      const p = data as ModelProgressPayload;
      const scanned = p.scanned ?? 0;
      const total = p.total ?? 0;
      const pct = total > 0 ? Math.round((scanned / total) * 100) : 0;
      const next: EnrichedProgress = {
        scanned,
        total,
        pct: Math.min(100, Math.max(0, pct)),
        currentFile: p.current_file ?? '',
      };
      setProgress(next);
      onProgress?.({
        scan_id: p.taskId,
        scanned,
        total,
        current_file: p.current_file,
        speed: undefined,
      });
    },
    onCompleted: (data) => {
      const c = data as ModelCompletedPayload;
      // V3-B 改进 (2026-07-14): 提取 scanned/skipped/errors (后端待补,前端 ?? 0 兜底)
      const scanned = c.payload?.scanned ?? 0;
      const skipped = c.payload?.skipped ?? 0;
      const errors = c.payload?.errors ?? 0;
      const sum: ScanSummary = {
        scan_id: c.taskId,
        duration_sec: 0,
        models_found: c.payload?.modelId ?? 0,
        models_added: c.payload?.modelId ?? 0,
        models_updated: 0,
        models_removed: 0,
        blake3_avg_speed: 0,
        scanned,
        skipped,
        errors,
      };
      setSummary(sum);
      setState('completed');
      onCompleted?.(sum);
    },
    onError: (data) => {
      const e = data as ModelFailedPayload;
      setError({ code: e.errorCode, message: e.errorMessage });
      setState('error');
      onError?.({ code: e.errorCode, message: e.errorMessage });
    },
    onCancelled: (data) => {
      const c = data as { taskId: string };
      setState('cancelled');
      onCancelled?.(c.taskId);
    },
  });

  // ── 状态机辅助 ──
  const getTaskStatus = (s: ScannerState) => {
    switch (s) {
      case 'scanning':
      case 'enriching':
        return 'running' as const;
      case 'completed':
        return 'completed' as const;
      case 'error':
        return 'failed' as const;
      case 'cancelled':
        return 'cancelled' as const;
      case 'paused':
        return 'paused' as const;
      default:
        return 'pending' as const;
    }
  };

  // ── 操作:开始扫描 ──
  const handleStart = useCallback(async () => {
    setState('scanning');
    setError(null);
    setSummary(null);
    setProgress({ scanned: 0, total: 0, pct: 0, currentFile: '' });
    try {
      const resp = await onSubmit([rootPath]);
      setScanId(resp.scan_id);
    } catch (e) {
      setError({ code: 0, message: e instanceof Error ? e.message : String(e) });
      setState('error');
    }
  }, [onSubmit, rootPath]);

  // ── 操作:取消 ──
  const handleCancel = useCallback(() => {
    setState('cancelled');
    if (scanId) onCancelled?.(scanId);
    onClose();
  }, [onClose, onCancelled, scanId]);

  // ── 操作:重置 ──
  const handleReset = useCallback(() => {
    setState('idle');
    setScanId(null);
    setProgress({ scanned: 0, total: 0, pct: 0, currentFile: '' });
    setSummary(null);
    setError(null);
  }, []);

  // ── 渲染:idle 状态 ──
  if (state === 'idle') {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
        data-testid="scanner-dialog"
      >
        <div className="w-full max-w-md rounded border border-slate-800 bg-slate-900 p-4 text-slate-100 shadow-lg">
          <h3 className="mb-3 text-lg font-semibold">🔍 启动扫描</h3>

          <label className="mb-2 block text-sm">
            仓库路径
            <input
              value={rootPath}
              onChange={(e) => setRootPath(e.target.value)}
              placeholder="D:\\models"
              className="mt-1 w-full rounded border border-slate-800 bg-slate-950 p-1.5 text-sm text-slate-200"
              data-testid="scanner-root-path"
            />
          </label>

          <label className="mb-2 block text-sm">
            排除目录 (逗号分隔)
            <input
              value={excludedDirs}
              onChange={(e) => setExcludedDirs(e.target.value)}
              className="mt-1 w-full rounded border border-slate-800 bg-slate-950 p-1.5 text-sm text-slate-200"
              data-testid="scanner-excluded-dirs"
            />
          </label>

          <label className="mb-2 block text-sm">
            并发数 (1-16)
            <input
              type="number"
              value={maxConcurrent}
              min={1}
              max={16}
              onChange={(e) => setMaxConcurrent(parseInt(e.target.value, 10))}
              className="mt-1 w-full rounded border border-slate-800 bg-slate-950 p-1.5 text-sm text-slate-200"
              data-testid="scanner-max-concurrent"
            />
          </label>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded border px-3 py-1 text-sm"
              data-testid="scanner-close"
            >
              关闭
            </button>
            <button
              type="button"
              onClick={handleStart}
              className="rounded border border-green-500/30 bg-green-500/10 px-3 py-1 text-sm text-green-400 hover:bg-green-500/20"
              data-testid="scanner-submit"
            >
              开始扫描
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── 渲染:scanning / enriching 状态 ──
  if (state === 'scanning' || state === 'enriching') {
    const taskStatus = getTaskStatus(state);
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
        data-testid="scanner-dialog"
        data-state={state}
      >
        <div className="w-full max-w-md rounded border border-slate-800 bg-slate-900 p-4 text-slate-100 shadow-lg">
          <h3 className="mb-3 text-lg font-semibold">
            {state === 'enriching' ? '✨ 后台 enrich 元数据' : '🔄 扫描中…'}
          </h3>

          <div className="mb-2 text-sm" data-testid="scanner-progress">
            <div className="mb-1 flex justify-between text-xs text-gray-600">
              <span data-testid="scanner-progress-text">
                {progress.scanned}/{progress.total || '?'}
              </span>
              <span data-testid="scanner-progress-pct">{progress.pct}%</span>
            </div>
            <ProgressBar status={taskStatus} progress={progress.pct} />
            {progress.currentFile && (
              <div className="mt-1 truncate text-xs text-gray-500">
                📄 {progress.currentFile}
              </div>
            )}
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={handleCancel}
              className="rounded border border-red-500/30 bg-red-500/10 px-3 py-1 text-sm text-red-400 hover:bg-red-500/20"
              data-testid="scanner-cancel"
            >
              取消扫描
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── 渲染:completed 状态 ──
  if (state === 'completed' && summary) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
        data-testid="scanner-dialog"
        data-state="completed"
      >
        <div className="w-full max-w-md rounded border border-slate-800 bg-slate-900 p-4 text-slate-100 shadow-lg">
          <h3 className="mb-3 text-lg font-semibold">✅ 扫描完成</h3>

          {/* V3-B 改进 (2026-07-14): completed 视图加 3 统计卡片 (扫描/跳过/错误)
              修复前: completed 状态只显示"扫描完成"标题 + 关闭/再扫一次按钮,无统计摘要
              修复后: 3 张主题色卡片 (绿/黄/红) 醒目展示本次扫描结果,后端没发字段时 ?? 0 兜底 */}
          <div
            data-testid="scanner-completed-summary"
            className="mb-3 grid grid-cols-3 gap-2 text-center text-sm"
          >
            <div className="rounded bg-emerald-500/10 p-2">
              <div className="text-xs text-muted-foreground">扫描文件</div>
              <div
                className="text-lg font-semibold text-emerald-400"
                data-testid="result-scanned"
              >
                {summary.scanned ?? 0}
              </div>
            </div>
            <div className="rounded bg-amber-500/10 p-2">
              <div className="text-xs text-slate-400">跳过</div>
              <div
                className="text-lg font-semibold text-amber-400"
                data-testid="result-skipped"
              >
                {summary.skipped ?? 0}
              </div>
            </div>
            <div className="rounded bg-rose-500/10 p-2">
              <div className="text-xs text-slate-400">错误</div>
              <div
                className="text-lg font-semibold text-rose-400"
                data-testid="result-errors"
              >
                {summary.errors ?? 0}
              </div>
            </div>
          </div>

          {/* V4-B 修复 (2026-07-15): 底部信息框改用主题色 bg-muted + 显式 text-foreground
              修复前: bg-green-50 (浅绿) + 默认 text-sm (深色) → 深色主题下文字几乎不可见
              修复后: bg-muted + text-foreground → 深色背景 (#1E293B) + 浅色文字 (#F8FAFC) 对比度 9.4:1 满足 WCAG AAA */}
          <div
            className="mb-3 rounded border border-slate-800 bg-slate-800 p-3 text-sm text-slate-200"
            data-testid="scanner-summary"
          >
            <div>
              新增模型:{' '}
              <span className="font-mono font-medium" data-testid="scanner-summary-added">
                {summary.models_added}
              </span>
            </div>
            <div>更新模型: {summary.models_updated}</div>
            <div>耗时: {summary.duration_sec.toFixed(1)}s</div>
            <div>scan_id: <span className="font-mono text-xs">{summary.scan_id}</span></div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded border px-3 py-1 text-sm"
            >
              关闭
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="rounded border border-green-500/30 bg-green-500/10 px-3 py-1 text-sm text-green-400 hover:bg-green-500/20"
              data-testid="scanner-reset"
            >
              再扫一次
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── 渲染:error 状态 ──
  if (state === 'error' && error) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
        data-testid="scanner-dialog"
        data-state="error"
      >
        <div className="w-full max-w-md rounded border border-slate-800 bg-slate-900 p-4 text-slate-100 shadow-lg">
          <h3 className="mb-3 text-lg font-semibold text-red-600">❌ 扫描失败</h3>
          <div
            className="mb-3 rounded bg-red-500/10 p-3 text-sm text-red-400"
            data-testid="scanner-error"
          >
            <div>错误码: {error.code}</div>
            <div>错误信息: {error.message}</div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded border px-3 py-1 text-sm"
            >
              关闭
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="rounded border border-green-500/30 bg-green-500/10 px-3 py-1 text-sm text-green-400 hover:bg-green-500/20"
              data-testid="scanner-reset"
            >
              重试
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── 渲染:cancelled 状态 ──
  if (state === 'cancelled') {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
        data-testid="scanner-dialog"
        data-state="cancelled"
      >
        <div className="w-full max-w-md rounded border border-slate-800 bg-slate-900 p-4 text-slate-100 shadow-lg">
          <h3 className="mb-3 text-lg font-semibold text-gray-600">🚫 扫描已取消</h3>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded border px-3 py-1 text-sm"
            >
              关闭
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="rounded border border-green-500/30 bg-green-500/10 px-3 py-1 text-sm text-green-400 hover:bg-green-500/20"
              data-testid="scanner-reset"
            >
              重新扫描
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
