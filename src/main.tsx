import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ErrorBoundary, GlobalErrorFallback } from "./components/ErrorBoundary";
import { installGlobalErrorCapture, reportApiError } from "./support/feedbackNotifier";
import { apiClient } from "./shared/api-client";
import { registerAllModules } from "./shared/module-registry";
import "./shared/utils/tauriDetect"; // C16-fix: 同步注入 Tauri 运行时标记（必须在 useTauriDrag 导入前）
import App from "./App";
import "./index.css";
import { connectPluginSSE } from "./shared/sse-bridge";

// 全局错误捕获必须在 ReactDOM.createRoot 之前同步安装
installGlobalErrorCapture();

// 注册所有业务模块到 Workbench (ActivityBar + WelcomePanel 入口)
// 必须在 React 渲染之前执行, 确保首次渲染时 moduleRegistryStore 已就绪
registerAllModules();

// 启动插件事件 SSE 桥接 — EventBus(plugin:enabled/disabled)
connectPluginSSE();

// 注入 ApiClient 错误 → 诊断反馈管道
// 所有 HTTP 请求错误自动进入归一化/去重/事故记录管道
apiClient.config.onApiError = (error, ctx) => {
  reportApiError(error, { method: ctx.method, url: ctx.url });
};

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

const rootEl = document.getElementById("root");
console.log('[DBG-main] before-createRoot', { hasRoot: !!rootEl });
ReactDOM.createRoot(rootEl!).render(
  <React.StrictMode>
    <ErrorBoundary fallback={<GlobalErrorFallback />}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider attribute="class" enableSystem defaultTheme="dark">
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
console.log('[DBG-main] after-createRoot');