// src/components/layout/MobileShell.tsx
// 移动端 Workbench 壳 (< 768px)
// Design §2 — MobileShell 布局: MobileTopBar + MobileMenuOverlay + MobilePageStack

import { useState, useCallback, Suspense } from 'react';
import { Menu, X, ChevronLeft } from 'lucide-react';
import { useShallow } from 'zustand/shallow';
import { useModuleRegistryStore, selectOrderedModules } from '@shared/stores/moduleRegistryStore';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import type { ModuleDef } from '@shared/types/workbench';
import { useLayoutStore } from '@shared/stores/layoutStore';

// 图标映射
const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {};

function DynamicIcon({ name, className }: { name: string; className?: string }) {
  const IconComponent = iconMap[name];
  if (!IconComponent) {
    // 尝试动态导入
    return <span className={className}>◆</span>;
  }
  return <IconComponent className={className} />;
}

function MobileShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeModuleId, setActiveModuleId] = useState<string | null>(null);
  const modules = useModuleRegistryStore(useShallow(selectOrderedModules));
  const openModule = useWorkbenchStore((s) => s.openModule);
  const toggleSidebar = useLayoutStore((s) => s.toggleSidebar);

  const handleSelectModule = useCallback(
    (moduleId: string) => {
      setActiveModuleId(moduleId);
      setMenuOpen(false);
      openModule(moduleId);
      toggleSidebar();
    },
    [openModule, toggleSidebar]
  );

  const handleBack = useCallback(() => {
    setActiveModuleId(null);
  }, []);

  const activeModule = modules.find((m) => m.id === activeModuleId);

  return (
    <div className="flex flex-col h-screen bg-background text-foreground overflow-hidden">
      {/* MobileTopBar */}
      <header className="h-11 border-b border-border bg-card flex items-center px-3 gap-2 shrink-0">
        {activeModuleId ? (
          <button
            onClick={handleBack}
            className="p-1 rounded hover:bg-accent"
            aria-label="返回模块列表"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        ) : (
          <button
            onClick={() => setMenuOpen(true)}
            className="p-1 rounded hover:bg-accent"
            aria-label="打开菜单"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        <span className="font-semibold text-sm truncate">
          {activeModule ? activeModule.name : 'AIGC Media Hub'}
        </span>
      </header>

      {/* MobilePageStack */}
      <div className="flex-1 overflow-auto">
        {activeModule && activeModule.component ? (
          <Suspense
            fallback={
              <div className="flex items-center justify-center h-full text-muted-foreground">
                加载中...
              </div>
            }
          >
            <activeModule.component />
          </Suspense>
        ) : (
          <div className="flex flex-col items-center justify-center h-full px-6">
            <h2 className="text-lg font-semibold mb-2">欢迎来到 AIGC Media Hub</h2>
            <p className="text-sm text-muted-foreground mb-6 text-center">
              选择一个模块开始工作
            </p>
            <div className="grid grid-cols-2 gap-3 w-full max-w-sm">
              {modules.map((mod) => (
                <ModuleCard key={mod.id} module={mod} onSelect={handleSelectModule} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* MobileMenuOverlay */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 flex">
          {/* 遮罩 */}
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setMenuOpen(false)}
          />
          {/* 菜单 */}
          <div className="relative w-64 bg-card border-r border-border h-full animate-slide-in-left">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <span className="font-semibold text-sm">模块</span>
              <button
                onClick={() => setMenuOpen(false)}
                className="p-1 rounded hover:bg-accent"
                aria-label="关闭菜单"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="p-2 flex flex-col gap-1">
              {modules.map((mod) => (
                <button
                  key={mod.id}
                  onClick={() => handleSelectModule(mod.id)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded text-sm transition-colors ${
                    activeModuleId === mod.id
                      ? 'bg-primary/10 text-primary font-medium'
                      : 'text-muted-foreground hover:bg-accent'
                  }`}
                >
                  <DynamicIcon name={mod.icon} className="w-4 h-4" />
                  {mod.name}
                </button>
              ))}
            </nav>
          </div>
        </div>
      )}

      {/* 移动端 StatusBar 简化版 */}
      <footer className="h-7 border-t border-border bg-card flex items-center px-3 text-xs text-muted-foreground shrink-0">
        <span className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
          就绪
        </span>
        <span className="ml-auto">v3</span>
      </footer>
    </div>
  );
}

// ── 子组件 ──

function ModuleCard({
  module,
  onSelect,
}: {
  module: ModuleDef;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      onClick={() => onSelect(module.id)}
      className="flex flex-col items-center gap-2 p-4 rounded-lg border border-border bg-card hover:bg-accent transition-colors"
    >
      <DynamicIcon name={module.icon} className="w-8 h-8 text-primary" />
      <span className="text-xs font-medium">{module.name}</span>
    </button>
  );
}

// 添加动画
const style = document.createElement('style');
style.textContent = `
  @keyframes slide-in-left {
    from { transform: translateX(-100%); }
    to { transform: translateX(0); }
  }
  .animate-slide-in-left {
    animation: slide-in-left 0.2s ease-out;
  }
`;
document.head.appendChild(style);

export default MobileShell;
