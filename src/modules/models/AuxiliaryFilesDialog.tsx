// ── AuxiliaryFilesDialog (T17 P0) ──
// ModelDetailPanel 的附属文件 3 字段 (cm_info_path / preview_image_path / yaml_path) 编辑弹窗
// 替代原内联 3 input 排版, 提升 UI/UX 一致性
// 契约: 返回的 paths 通过 onSave 回调一次性提交, 父组件调 patchAuxiliaryFiles
//
// ponytail: 纯表单 dialog,无业务副作用 | 触发条件: 字段增减时调整 fields 数组
// 添加日期: 2026-07-19

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export interface AuxiliaryFiles {
  cm_info_path: string | null;
  preview_image_path: string | null;
  yaml_path: string | null;
}

interface AuxiliaryFilesDialogProps {
  open: boolean;
  initial: AuxiliaryFiles;
  onSave: (files: AuxiliaryFiles) => Promise<void> | void;
  onClose: () => void;
}

const FIELDS: Array<{ key: keyof AuxiliaryFiles; label: string; placeholder: string; hint: string }> = [
  {
    key: 'cm_info_path',
    label: '.cm-info.json',
    placeholder: 'C:\\models\\sdxl_base\\sdxl_base.cm-info.json',
    hint: 'Civitai 元数据 JSON 路径, 同级目录',
  },
  {
    key: 'preview_image_path',
    label: '.preview.{png,jpg,webp}',
    placeholder: 'C:\\models\\sdxl_base\\sdxl_base.preview.png',
    hint: '预览图, 同级目录',
  },
  {
    key: 'yaml_path',
    label: '.yaml',
    placeholder: 'C:\\models\\sdxl_base\\sdxl_base.yaml',
    hint: 'ComfyUI 工作流定义, 同级目录',
  },
];

export function AuxiliaryFilesDialog({ open, initial, onSave, onClose }: AuxiliaryFilesDialogProps) {
  const [values, setValues] = useState<AuxiliaryFiles>(initial);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setValues(initial);
      setError(null);
      setSubmitting(false);
    }
  }, [open, initial]);

  if (!open) return null;

  const handleChange = (key: keyof AuxiliaryFiles, v: string) => {
    setValues((prev) => ({ ...prev, [key]: v.trim() === '' ? null : v }));
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await onSave(values);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      data-testid="auxiliary-files-dialog"
    >
      <div className="w-full max-w-lg rounded border border-slate-800 bg-slate-900 p-4 text-slate-100 shadow-lg">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-semibold">附属文件</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-100 text-xl leading-none"
            data-testid="auxiliary-files-close"
          >
            <X size={18} aria-hidden />
          </button>
        </div>
        <p className="mb-3 text-xs text-slate-400">
          设置模型相关的附属文件路径。空路径会清除该字段。
        </p>

        <div className="space-y-3">
          {FIELDS.map((f) => (
            <label key={f.key} className="block">
              <div className="mb-1 text-xs font-medium text-slate-300">{f.label}</div>
              <input
                type="text"
                value={values[f.key] ?? ''}
                onChange={(e) => handleChange(f.key, e.target.value)}
                placeholder={f.placeholder}
                className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-xs text-slate-100 placeholder-slate-600 focus:border-green-500/50 focus:outline-none"
                data-testid={`auxiliary-files-input-${f.key}`}
              />
              <div className="mt-0.5 text-[11px] text-slate-500">{f.hint}</div>
            </label>
          ))}
        </div>

        {error && (
          <div
            className="mt-3 rounded border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-400"
            data-testid="auxiliary-files-error"
          >
            {error}
          </div>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-slate-700 px-3 py-1 text-xs text-slate-300 hover:bg-slate-800"
            data-testid="auxiliary-files-cancel"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="rounded border border-green-500/30 bg-green-500/10 px-3 py-1 text-xs text-green-400 hover:bg-green-500/20 disabled:opacity-50"
            data-testid="auxiliary-files-save"
          >
            {submitting ? '保存中…' : '保存'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default AuxiliaryFilesDialog;
