// src/components/layout/SidebarContent.tsx
// Sidebar 内容区域 — 渲染活跃 Tab 对应的组件
// 原型对齐: workbench.html L272-302

import { Suspense } from 'react';
import type { ComponentType } from 'react';
import { ErrorBoundary } from '../ErrorBoundary';

interface SidebarContentProps {
  /** 要渲染的组件 */
  component?: ComponentType;
  /** 空状态提示（当没有 component 时显示） */
  emptyText?: string;
}

export default function SidebarContent({ component: Component, emptyText }: SidebarContentProps) {
  if (!Component) {
    return (
      <div className="flex-1 flex items-center justify-center p-4">
        <p className="text-xs text-muted-foreground text-center">
          {emptyText ?? '此模块没有侧边栏内容'}
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto min-h-0 py-1" data-scroll-region="sidebar">
      <ErrorBoundary>
        <Suspense
          fallback={
            <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
              加载中...
            </div>
          }
        >
          <Component />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}
