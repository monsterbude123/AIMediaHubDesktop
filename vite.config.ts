import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import pkg from "./package.json";

// ── Tauri 构建环境检测 (C16-fix) ──
// Tauri CLI 在 tauri build / tauri dev 时会注入以下环境变量之一：
//   - TAURI_ENV_PLATFORM (Tauri 2.x 之后标准)
//   - TAURI_PLATFORM (旧版 Tauri 1.x)
// 同时 process.argv 中包含 "tauri" 子命令也是强信号
// 在 Vite 配置阶段同步确定，构建时被 Vite 替换为字面量 JSON.stringify 后的布尔字符串
const isTauriBuild: boolean =
  !!process.env.TAURI_ENV_PLATFORM ||
  !!process.env.TAURI_PLATFORM ||
  !!process.env.TAURI_SIGNING_PRIVATE_KEY ||
  process.argv.some((arg) => arg.includes("tauri"));

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@shared": path.resolve(__dirname, "./src/shared"),
      "@api-client": path.resolve(__dirname, "./src/api-client"),
      "@stores": path.resolve(__dirname, "./src/stores"),
    },
  },

  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    // 注入构建时常量 — 在前端代码中通过 typeof __IS_TAURI_BUILD__ !== 'undefined' && __IS_TAURI_BUILD__ 访问
    // Vite 会将 JSON.stringify(true) / JSON.stringify(false) 内联到产物中
    __IS_TAURI_BUILD__: JSON.stringify(isTauriBuild),
  },

  // prevent vite from obscuring rust errors
  clearScreen: false,
  // H1 修复 (2026-07-09): Tauri 2 WebView2 加载 tauri://localhost/ 协议时，
  // 绝对路径 base '/' 会导致 /assets/*.css /assets/*.js 解析失败 → 白屏。
  // 改为 './' 相对路径，让 WebView 解析相对于当前页面 URL 的资源。
  // 同时兼容 Web dev / python http server / Tauri production 3 种加载方式。
  base: "./",
  server: {
    host: "127.0.0.1",
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
    proxy: {
      "/api": {
        target: "http://127.0.0.1:18080",
        changeOrigin: true,
      },
    },
  },
});
