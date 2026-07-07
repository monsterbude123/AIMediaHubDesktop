// src/components/layout/WelcomePanel.tsx
// 欢迎面板 — 无 Tab 时显示的首页

import { useCallback } from 'react';
import { useShallow } from 'zustand/shallow';
import { useModuleRegistryStore, selectOrderedModules } from '@shared/stores/moduleRegistryStore';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { getIcon } from '@shared/icons';

export default function WelcomePanel() {
  const modules = useModuleRegistryStore(useShallow(selectOrderedModules));
  const openModule = useWorkbenchStore((s) => s.openModule);

  const handleQuickOpen = useCallback(
    (moduleId: string) => {
      openModule(moduleId);
    },
    [openModule]
  );

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-8">
      <h1 className="text-2xl font-bold mb-2">欢迎来到 AIGC Media Hub</h1>
      <p className="text-sm text-muted-foreground mb-8">
        选择一个模块开始工作，或点击左侧图标栏
      </p>

      {modules.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 max-w-2xl w-full">
          {modules.map((mod) => {
            const Icon = getIcon(mod.icon);
            return (
              <button
                key={mod.id}
                onClick={() => handleQuickOpen(mod.id)}
                className="flex flex-col items-center gap-3 p-5 rounded-xl border border-border bg-card hover:bg-accent hover:border-primary/30 hover:shadow-md hover:scale-[1.02] transition-all duration-200"
              >
                {Icon ? (
                  <Icon className="w-8 h-8 text-primary" />
                ) : (
                  <span className="w-8 h-8 flex items-center justify-center rounded bg-primary/10 text-primary font-bold text-sm">
                    {mod.name[0]}
                  </span>
                )}
                <span className="text-sm font-medium">{mod.name}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="text-sm text-muted-foreground">
          <p>暂无已注册的模块。请在应用中注册模块后刷新。</p>
        </div>
      )}
    </div>
  );
}
