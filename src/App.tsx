import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "./components/ui/sonner";
import { ErrorBoundary } from "./components/ErrorBoundary";
import AppShell from "./components/layout/AppShell";
import WelcomeContent from "./components/00-foundation/WelcomeContent";
import DiagnosticTestPage from "./pages/DiagnosticTestPage";
import PluginPage from "./pages/PluginPage";
import NotFoundPage from "./pages/NotFoundPage";
import { ModelsPage } from "./modules/models/ModelsPage";
import { useKeybindings } from "@shared/keybindings/keybindingService";
import { registerBuiltinCommands } from "@shared/keybindings/registerBuiltinCommands";

// ── PluginContext ──

interface PluginContextValue {
  pluginId: string | null;
  setPluginId: (id: string | null) => void;
}

const PluginContext = createContext<PluginContextValue>({
  pluginId: null,
  setPluginId: () => {},
});

export function usePluginContext() {
  return useContext(PluginContext);
}

export function PluginContextProvider({ children }: { children: ReactNode }) {
  const [pluginId, setPluginId] = useState<string | null>(null);

  return (
    <PluginContext.Provider value={{ pluginId, setPluginId }}>
      {children}
    </PluginContext.Provider>
  );
}

// ── App ──

function KeybindingsProvider({ children }: { children: ReactNode }) {
  useKeybindings();
  useEffect(() => {
    const unregister = registerBuiltinCommands();
    return unregister;
  }, []);
  return <>{children}</>;
}

// Inline WelcomeContent shell for /workbench route — standalone (no AppShell wrapper)
const SHELL_MODULE = {
  id: '__welcome_shell__',
  name: 'Welcome',
  icon: 'Sparkles',
  order: 0,
  component: () => null,
} as const;

function WelcomeContentInline() {
  return (
    <div className="h-screen w-screen flex flex-col bg-background text-foreground overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto">
        <WelcomeContent
          modules={[SHELL_MODULE]}
          version={"0.1.0"}
          recentItems={[]}
          recentLoading={false}
          registryLoading={false}
          registryError={null}
          onQuickAction={(target) => {
            window.location.href = target;
          }}
          onRecentClick={() => {}}
          onRetry={() => { window.location.reload(); }}
        />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <PluginContextProvider>
      <KeybindingsProvider>
        <Toaster />
        <Routes>
          {/* /workbench 独立渲染 WelcomeContent（不嵌入 AppShell） */}
          <Route path="/" element={<Navigate to="/workbench" replace />} />
          <Route path="/workbench" element={<ErrorBoundary key="workbench"><WelcomeContentInline /></ErrorBoundary>} />
          {/* 其余路由保持 AppShell 包裹 */}
          <Route element={<AppShell />}>
            <Route path="/models" element={<ErrorBoundary key="models"><ModelsPage /></ErrorBoundary>} />
            <Route path="/diagnostic-test" element={<ErrorBoundary key="diagnostic-test"><DiagnosticTestPage /></ErrorBoundary>} />
            <Route path="/plugins/:pluginId/*" element={<ErrorBoundary key="plugin-detail"><PluginPage /></ErrorBoundary>} />
          </Route>
          <Route path="*" element={<ErrorBoundary key="not-found"><NotFoundPage /></ErrorBoundary>} />
        </Routes>
      </KeybindingsProvider>
    </PluginContextProvider>
  );
}