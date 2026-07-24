// ── DetailDrawer (T19 P0: 全屏 Drawer 承载 ModelDetailPanel) ──
//
// 替代 react-resizable-panels 的 "列表 25% / 详情 75%" 模式:
//   - 默认收起 (translate-x-full 离屏)
//   - 父组件 selectedModel 设置后, open=true → translate-x-0 滑入
//   - 关闭按钮 → 通知父组件清空 selectedModel → open=false
//   - drawer 打开状态下, 父组件可更新 children 实现"切换其他模型不收起"
//
// ponytail: 纯布局 + 切换容器 | 触发条件: 需要更复杂动效 (spring/spring physics) 时升级
// 添加日期: 2026-07-19

import type { ReactNode } from 'react';

interface DetailDrawerProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}

/**
 * 右侧全屏 Drawer。
 *  - 默认 translate-x-full 离屏
 *  - open=true 时 transition 300ms ease-out 滑入 (translate-x-0)
 *  - 顶部 sticky 关闭按钮 → 触发 onClose
 *  - 内容区 overflow-auto 配合 ModelDetailPanel 自身滚动
 */
export function DetailDrawer({ open, onClose, children }: DetailDrawerProps) {
  return (
    <div
      className={`fixed inset-y-0 right-0 z-50 w-full transform border-l border-slate-800 bg-slate-950 transition-transform duration-300 ease-out ${
        open ? 'translate-x-0' : 'translate-x-full'
      }`}
      data-testid="model-detail-drawer"
      data-open={open ? 'true' : 'false'}
      // aria-hidden 控制无障碍: 离屏时屏幕阅读器跳过
      aria-hidden={!open}
    >
      {/* 顶部 sticky 关闭栏 — 始终在 drawer 顶部, 跟随滚动 */}
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-800 bg-slate-900 px-3 py-2">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-400 transition-colors duration-200 hover:bg-slate-800 hover:text-slate-200"
          data-testid="close-detail-drawer"
          aria-label="关闭详情"
        >
          ← 关闭详情
        </button>
        <span className="text-[10px] text-slate-600">T19 全屏 Drawer</span>
      </div>

      {/* 内容区 — 高度 = drawer 总高 - 关闭栏, 允许内部滚动 */}
      <div className="h-[calc(100%-44px)] overflow-auto">{children}</div>
    </div>
  );
}
