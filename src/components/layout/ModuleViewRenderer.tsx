// src/components/layout/ModuleViewRenderer.tsx
// 模块视图渲染器 — 根据 moduleId 渲染对应模块主视图
// Design §2 — React.lazy + Suspense + ErrorBoundary

import { Suspense } from 'react';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import { ErrorBoundary } from '../ErrorBoundary';
import { TriangleAlert } from 'lucide-react';

interface ModuleViewRendererProps {
  /** 模块 ID */
  moduleId: string;
  /** Tab ID */
  tabId: string;
}

export default function ModuleViewRenderer({ moduleId }: ModuleViewRendererProps) {
  const moduleDef = useModuleRegistryStore((s) => s.modules.get(moduleId));

  // 模块未注册
  if (!moduleDef) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-muted-foreground gap-3 p-8">
        <TriangleAlert className="w-8 h-8 text-amber-500" />
        <div className="text-center">
          <p className="text-sm font-medium">模块 &quot;{moduleId}&quot; 未注册</p>
          <p className="text-xs mt-1">
            请确保模块已通过 moduleRegistryStore.registerModule() 注册
          </p>
        </div>
      </div>
    );
  }

  const Component = moduleDef.component;

  return (
    <ErrorBoundary
      fallback={<ModuleErrorFallback moduleId={moduleId} />}
    >
      <Suspense fallback={<ModuleSkeleton />}>
        <Component />
      </Suspense>
    </ErrorBoundary>
  );
}

// ── 子组件 ──

function ModuleSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-6 animate-pulse">
      <div className="h-6 w-48 bg-accent rounded" />
      <div className="h-4 w-96 bg-accent rounded" />
      <div className="h-4 w-80 bg-accent rounded" />
      <div className="grid grid-cols-3 gap-4 mt-4">
        <div className="h-32 bg-accent rounded" />
        <div className="h-32 bg-accent rounded" />
        <div className="h-32 bg-accent rounded" />
      </div>
    </div>
  );
}

function ModuleErrorFallback({ moduleId }: { moduleId: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-muted-foreground gap-3 p-8">
      <TriangleAlert className="w-8 h-8 text-red-500" />
      <div className="text-center">
        <p className="text-sm font-medium">模块 &quot;{moduleId}&quot; 渲染出错</p>
        <p className="text-xs mt-1">模块组件抛出异常，已被错误边界捕获</p>
      </div>
    </div>
  );
}
