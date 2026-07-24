// ── ArchiveDialog (闭环 E: 5 类归档对话框) ──
// 模式: archive | disk-usage | batch-archive | orphan-cleanup | soft-flag

import { useState } from 'react';

export type ArchiveMode =
  | 'archive'
  | 'disk-usage'
  | 'batch-archive'
  | 'orphan-cleanup'
  | 'soft-flag';

interface ArchiveDialogProps {
  mode: ArchiveMode;
  modelName?: string;
  modelId?: number;
  onConfirm: (result?: unknown) => void;
  onClose: () => void;
}

// ── Mock 数据 ──
const MOCK_DISK_USAGE = {
  hot: { size: '390.62 GB', count: 100 },
  cold: { size: '97.66 GB', count: 30 },
  external: { size: '4.88 GB', count: 5 },
  total: '1 TB',
  used: '488.28 GB',
  usedPct: 49,
};

const MOCK_ORPHANS = [
  { file_path: 'D:\\AIGC\\models\\hot\\old_model.safetensors', file_size: 2147483648, detected_at: '2026-07-10T08:12:00Z' },
  { file_path: 'D:\\AIGC\\models\\hot\\temp_download.part', file_size: 536870912, detected_at: '2026-07-12T14:30:00Z' },
];

// ── 子组件: 归档确认 ──
function ArchiveConfirm({
  modelName,
  onConfirm,
  onClose,
}: {
  modelName: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [targetStorage, setTargetStorage] = useState<'cold' | 'hot'>('cold');

  return (
    <>
      <h3 className="mb-3 text-lg font-semibold">❄ 归档到冷库 (闭环 E)</h3>
      <p className="mb-3 text-sm text-slate-400">
        模型: <span className="font-medium text-slate-200">{modelName}</span>
      </p>

      <div className="mb-3">
        <div className="text-sm font-medium">目标存储:</div>
        <label className="mr-3 text-sm">
          <input
            type="radio"
            name="target"
            value="cold"
            checked={targetStorage === 'cold'}
            onChange={() => setTargetStorage('cold')}
          />{' '}
          cold (冷库)
        </label>
        <label className="text-sm">
          <input
            type="radio"
            name="target"
            value="hot"
            checked={targetStorage === 'hot'}
            onChange={() => setTargetStorage('hot')}
          />{' '}
          hot (热库)
        </label>
      </div>

      <div className="mb-3 rounded bg-muted p-2 text-xs text-muted-foreground">
        <div>D-D 不写 link.txt · D-E 不创建 Junction</div>
        <div>同盘: instant rename · 跨盘: copy(.tmp) → rename → remove(source)</div>
      </div>

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded border border-slate-800 bg-slate-900 px-3 py-1 text-sm text-slate-200 hover:border-slate-700">
          取消
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="rounded border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-sm text-amber-400 hover:bg-amber-500/20"
          data-testid="archive-confirm"
        >
          确认归档
        </button>
      </div>
    </>
  );
}

// ── 子组件: 磁盘使用面板 ──
function DiskUsagePanel({ onClose }: { onClose: () => void }) {
  return (
    <>
      <h3 className="mb-3 text-lg font-semibold">💾 磁盘使用</h3>

      <div className="mb-4">
        <div className="mb-1 text-sm font-medium">
          模型总占用: {MOCK_DISK_USAGE.used} / {MOCK_DISK_USAGE.total} ({MOCK_DISK_USAGE.usedPct}%)
        </div>
        <div className="h-3 w-full overflow-hidden rounded border border-slate-800 bg-slate-950">
          <div
            className="h-full rounded bg-cyan-500 transition-all"
            style={{ width: `${MOCK_DISK_USAGE.usedPct}%` }}
          />
        </div>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-3">
        <div className="rounded border border-slate-800 bg-slate-900 p-2 text-center" data-testid="disk-hot">
          <div className="text-sm font-bold text-green-400">{MOCK_DISK_USAGE.hot.size}</div>
          <div className="text-xs text-slate-400">热库 ({MOCK_DISK_USAGE.hot.count} models)</div>
        </div>
        <div className="rounded border border-slate-800 bg-slate-900 p-2 text-center" data-testid="disk-cold">
          <div className="text-sm font-bold text-slate-500">{MOCK_DISK_USAGE.cold.size}</div>
          <div className="text-xs text-slate-400">冷库 ({MOCK_DISK_USAGE.cold.count} models)</div>
        </div>
        <div className="rounded border border-slate-800 bg-slate-900 p-2 text-center" data-testid="disk-external">
          <div className="text-sm font-bold text-amber-400">{MOCK_DISK_USAGE.external.size}</div>
          <div className="text-xs text-slate-400">外部 ({MOCK_DISK_USAGE.external.count} models)</div>
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded border border-slate-800 bg-slate-900 px-3 py-1 text-sm text-slate-200 hover:border-slate-700">
          关闭
        </button>
      </div>
    </>
  );
}

// ── 子组件: 批量归档 ──
function BatchArchive({
  onConfirm,
  onClose,
}: {
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <>
      <h3 className="mb-3 text-lg font-semibold">📦 批量归档</h3>
      <p className="mb-4 text-sm text-slate-400">
        请在模型列表中选择多个模型，确认后将批量归档至冷库。
      </p>
      <div className="mb-3 rounded border border-slate-800 bg-slate-800 p-2 text-xs text-slate-400">
        批量归档通过 21 batchUpdate 提交，进度在 BottomPanel 实时显示。
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded border border-slate-800 bg-slate-900 px-3 py-1 text-sm text-slate-200 hover:border-slate-700">
          取消
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="rounded border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-sm text-amber-400 hover:bg-amber-500/20"
          data-testid="batch-archive-confirm"
        >
          开始批量归档
        </button>
      </div>
    </>
  );
}

// ── 子组件: 孤儿清理 ──
function OrphanCleanup({
  onClose,
}: {
  onClose: () => void;
}) {
  const [scanning, setScanning] = useState(false);
  const [orphans, setOrphans] = useState<typeof MOCK_ORPHANS>([]);
  const [scanned, setScanned] = useState(false);

  const handleScan = () => {
    setScanning(true);
    setTimeout(() => {
      setOrphans(MOCK_ORPHANS);
      setScanning(false);
      setScanned(true);
    }, 800);
  };

  return (
    <>
      <h3 className="mb-3 text-lg font-semibold">🧹 孤儿文件清理</h3>
      <p className="mb-3 text-sm text-slate-400">
        扫描并清理数据库中没有对应记录的孤儿文件。
      </p>

      {!scanned && (
        <div className="mb-3">
          <button
            type="button"
            onClick={handleScan}
            disabled={scanning}
            className="rounded border border-green-500/30 bg-green-500/10 px-4 py-2 text-sm text-green-400 disabled:opacity-50"
            data-testid="scan-orphans-btn"
          >
            {scanning ? '扫描中…' : '开始扫描'}
          </button>
        </div>
      )}

      {scanned && orphans.length === 0 && (
        <div className="mb-4 rounded border border-slate-800 bg-slate-900 p-4 text-center">
          <div className="text-sm text-slate-400">✨ 没有孤立记录</div>
          <div className="mt-1 text-xs text-slate-500">
            所有模型文件都存在于文件系统中
          </div>
        </div>
      )}

      {orphans.length > 0 && (
        <div className="mb-3 max-h-48 overflow-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left text-slate-500">
                <th className="pb-1">文件路径</th>
                <th className="pb-1">大小</th>
              </tr>
            </thead>
            <tbody>
              {orphans.map((o, i) => (
                <tr key={i} className="border-b border-slate-800" data-testid={`orphan-row-${i}`}>
                  <td className="max-w-[300px] truncate py-1">{o.file_path}</td>
                  <td className="py-1">
                    {o.file_size ? `${(o.file_size / 1073741824).toFixed(2)} GB` : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              className="rounded border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs text-red-400 hover:bg-red-500/20"
              data-testid="cleanup-orphans-btn"
            >
              清理选中
            </button>
          </div>
        </div>
      )}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded border border-slate-800 bg-slate-900 px-3 py-1 text-sm text-slate-200 hover:border-slate-700">
          关闭
        </button>
      </div>
    </>
  );
}

// ── 主组件 ── 子组件: 软标记 ──
function SoftFlag({
  modelName,
  onConfirm,
  onClose,
}: {
  modelName: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <>
      <h3 className="mb-3 text-lg font-semibold">🏷 软标记</h3>
      <p className="mb-3 text-sm text-slate-400">
        模型: <span className="font-medium text-slate-200">{modelName}</span>
      </p>
      <div className="mb-4 rounded border border-amber-500/30 bg-amber-500/10 p-3">
        <div className="text-sm font-medium text-amber-400">确认软标记？</div>
        <div className="mt-1 text-xs text-amber-300">
          标记为 soft_deleted 后：
          <ul className="mt-1 list-inside list-disc">
            <li>文件保留在原位置（不移动、不删除）</li>
            <li>列表中灰显，默认过滤不展示</li>
            <li>可随时恢复为正常状态</li>
          </ul>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded border border-slate-800 bg-slate-900 px-3 py-1 text-sm text-slate-200 hover:border-slate-700">
          取消
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="rounded border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-sm text-amber-400 hover:bg-amber-500/20"
          data-testid="soft-flag-confirm"
        >
          确认标记
        </button>
      </div>
    </>
  );
}

// ── 主组件 ──
export function ArchiveDialog({
  mode,
  modelName = '',
  modelId: _modelId,
  onConfirm,
  onClose,
}: ArchiveDialogProps) {
  const renderContent = () => {
    switch (mode) {
      case 'archive':
        return (
          <ArchiveConfirm
            modelName={modelName}
            onConfirm={() => onConfirm()}
            onClose={onClose}
          />
        );
      case 'disk-usage':
        return <DiskUsagePanel onClose={onClose} />;
      case 'batch-archive':
        return (
          <BatchArchive
            onConfirm={() => onConfirm()}
            onClose={onClose}
          />
        );
      case 'orphan-cleanup':
        return <OrphanCleanup onClose={onClose} />;
      case 'soft-flag':
        return (
          <SoftFlag
            modelName={modelName}
            onConfirm={() => onConfirm()}
            onClose={onClose}
          />
        );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      data-testid={`archive-dialog-${mode}`}
    >
      <div className="w-full max-w-md rounded border border-slate-800 bg-slate-900 p-4 text-slate-100 shadow-lg">
        {renderContent()}
      </div>
    </div>
  );
}
