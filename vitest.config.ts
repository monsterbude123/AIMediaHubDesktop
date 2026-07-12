import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  // 镜像 web 端 vite.config.ts 的 define 注入，避免测试中因未定义全局引用抛 ReferenceError
  // 注意: __IS_TAURI_BUILD__ 不在此处注入 — 它必须在不同测试用例中动态切换（true/false/未设）
  // 测试通过 vi.stubGlobal('__IS_TAURI_BUILD__', value) 显式控制，模拟不同的构建环境
  define: {
    __APP_VERSION__: JSON.stringify('0.0.0-test'),
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/__tests__/setup.ts'],
    include: [
      'src/**/*.test.{ts,tsx,mjs}',
      'docs/**/*.test.{ts,tsx}',
    ],
    exclude: ['node_modules', 'src-tauri'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@shared': path.resolve(__dirname, './src/shared'),
      '@api-client': path.resolve(__dirname, './src/api-client'),
      '@stores': path.resolve(__dirname, './src/stores'),
    },
  },
});
