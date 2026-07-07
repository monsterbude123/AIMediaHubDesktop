import { createContext, useContext, useState, type ReactNode } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "./components/ui/sonner";
import { ErrorBoundary } from "./components/ErrorBoundary";
import AppShell from "./components/layout/AppShell";
import DiagnosticTestPage from "./pages/DiagnosticTestPage";
import PluginPage from "./pages/PluginPage";
import NotFoundPage from "./pages/NotFoundPage";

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

export default function App() {
  return (
    <PluginContextProvider>
      <Toaster />
      <Routes>
        <Route element={<AppShell />}>
          {/* ★ 默认路由：重定向到 workbench */}
          <Route path="/" element={<Navigate to="/workbench" replace />} />
          <Route path="/workbench" element={<div />} />
          {/* ★ 保留：诊断测试页面 */}
          <Route path="/diagnostic-test" element={<ErrorBoundary key="diagnostic-test"><DiagnosticTestPage /></ErrorBoundary>} />
          {/* ★ 保留：插件动态路由 */}
          <Route path="/plugins/:pluginId/*" element={<ErrorBoundary key="plugin-detail"><PluginPage /></ErrorBoundary>} />
        </Route>
        <Route path="*" element={<ErrorBoundary key="not-found"><NotFoundPage /></ErrorBoundary>} />
      </Routes>
    </PluginContextProvider>
  );
}
