/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

// 构建时常量: 由 vite.config.ts define 注入
// - pnpm tauri build / tauri dev → true
// - pnpm build / dev (纯 web)   → false
declare const __IS_TAURI_BUILD__: boolean;
