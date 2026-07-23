# 06-bottom-panel — Acceptance Checklist

> 对照: `spec.md` 不变量 + `design.md` 6 决策 + `prototypes/` 交互表
> 门禁规则: 全部 ✅ → 可进入 Review。任一 ❌ → RETURN implementer。

---

## A. 不变量验证（spec.md §6）

| # | 不变量 | 验证方法 | 结果 |
|---|-------|---------|:---:|
| A1 | Tab 切换不丢失滚动位置 | 日志 Tab 滚动到中间 → 切到问题 Tab → 切回 → 滚动位置恢复 | ⬜ |
| A2 | 面板高度在合法范围内 | 拖拽到 50px → clamp 到 120px；拖拽到 800px → clamp 到 600px | ⬜ |
| A3 | SSE 按需建连/断连 | 切到日志 Tab → EventSource 建立；切走 → EventSource.close() | ⬜ |
| A4 | 面板内容懒加载 | 非活跃 Tab DOM 不存在（React DevTools 验证，非 display:none） | ⬜ |
| A5 | 问题面板与诊断系统同步 | 诊断新增问题 → 问题面板实时反映（count/列表） | ⬜ |
| A6 | ZIP 导出完整性 | 导出包含所有选中问题 + 关联日志，文件可解压 | ⬜ |

---

## B. 设计决策验证（design.md）

| # | 决策 | 验证方法 | 结果 |
|---|------|---------|:---:|
| B1 | 5-Tab 并列 + 独立面板维护 | 5个 Tab 各自独立渲染，移除任一个不影响其他 | ⬜ |
| B2 | 拖拽 120-600px | 手动拖拽 + DevTools 读 style.height | ⬜ |
| B3 | SSE 仅在日志 Tab 活跃时连接 | Network 面板检查 EventSource（切到非日志 Tab → 无活跃 SSE） | ⬜ |
| B4 | 终端/输出 Phase 1 占位 | 展示"即将上线"占位 UI，不加载 xterm.js | ⬜ |
| B5 | 问题面板消费诊断系统 | ProblemsView 不独立维护问题数据，数据来源为诊断 Store | ⬜ |
| B6 | 面板内容懒加载 | 切 Tab 后 DevTools Elements 面板仅见当前 Tab 内容 | ⬜ |

---

## C. 交互状态验证（prototypes/ui-ux-logic.md §2）

### C.1 日志 Tab — 5 态

| # | 状态 | sseStatus | 列表区 | 工具栏 | 计数 |
|---|------|-----------|--------|--------|------|
| C1 | Loading | `connecting` | 骨架占位 + "正在连接..." | 全部 disabled | "连接中..." | ⬜ |
| C2 | Empty | `connected` + 0条 | "暂无日志记录" | 全部 disabled | "0 条" | ⬜ |
| C3 | Normal | `connected` + N条 | react-virtuoso 虚拟滚动 | 全部可用 | "N 条 \| 已加载 M" | ⬜ |
| C4 | Disconnected | `disconnected` | 历史日志保留 + 重连横幅 | 复制/导出可用 | "N 条 \| 离线" | ⬜ |
| C5 | Error | `error` + 503 | "无法加载日志" + 重试按钮 | 全部 disabled | "错误 503" | ⬜ |

### C.2 SSE 重连状态机

| # | 路径 | 触发 | 预期 | 结果 |
|---|------|------|------|:---:|
| C6 | connected → disconnected | 断网 / 后端重启 | 黄色横幅 "attempt 1/3" + 1s 后重连 | ⬜ |
| C7 | reconnecting → connected | 重连成功 | 绿色横幅 "已重新连接（错过 N 条）" + 2s 消失 | ⬜ |
| C8 | 3 次失败 → error | 持续断网 | 红色横幅 + "手动重试" + "停止重连" | ⬜ |
| C9 | error → reconnecting | 点击"手动重试" | 蓝色横幅 + spinner + reset attempts | ⬜ |
| C10 | error → terminal | 点击"停止重连" | 横幅移除，EventSource.close() | ⬜ |

---

## D. UI 交互验证

| # | 交互 | 预期行为 | 结果 |
|---|------|---------|:---:|
| D1 | DragHandle hover | 绿色高亮 `#22C55E`，cursor: ns-resize | ⬜ |
| D2 | 拖拽释放 snap | 高度 snap 到最近 10px 整数 | ⬜ |
| D3 | 高度 < 150px | Tab 精简为图标模式 | ⬜ |
| D4 | 面板折叠 | chevron ▶，200ms ease | ⬜ |
| D5 | 面板展开 | chevron ▼，200ms ease | ⬜ |
| D6 | 日志行单击选中 | bg-accent/20 + border-l-2 border-accent | ⬜ |
| D7 | 日志行双击 | 复制完整 JSON + Toast "已复制" | ⬜ |
| D8 | 自动滚动关闭浮动按钮 | 用户上滚 > 50px → 显示 "↓ N 条新日志" | ⬜ |
| D9 | 浮动按钮点击 | 滚底 + 恢复自动滚动 | ⬜ |
| D10 | 清空日志确认 | AlertDialog → DELETE /api/logs → 列表清空 | ⬜ |
| D11 | 过滤 chip 着色 | ERROR → red, WARN → yellow, 非默认 → chip 着色 | ⬜ |
| D12 | 关键字清除 | 输入文字 → ✕ 按钮出现 → 点击清除 → 列表恢复 | ⬜ |

---

## E. 键盘快捷键（prototype §5）

| # | 快捷键 | 预期行为 | 结果 |
|---|--------|---------|:---:|
| E1 | Ctrl+J | 切换面板折叠/展开 | ⬜ |
| E2 | Ctrl+Shift+L | 展开面板 + 切到日志 Tab | ⬜ |
| E3 | Ctrl+Shift+P | 展开面板 + 切到问题 Tab | ⬜ |
| E4 | Ctrl+K (LogList 聚焦) | 聚焦关键字搜索框 | ⬜ |
| E5 | Esc (选中行) | 取消选中 | ⬜ |

---

## F. 响应式断点（prototype §6）

| # | 断点 | 预期行为 | 结果 |
|---|------|---------|:---:|
| F1 | Desktop (≥1280px) | 5 Tab 图标+文字+badge，完整日志行 4 列 | ⬜ |
| F2 | Compact (1024-1279px) | Tab 仅图标+badge，日志行隐藏 Source | ⬜ |
| F3 | Narrow (800-1023px) | 日志行仅时间+级别+消息 | ⬜ |
| F4 | Mobile (<800px) | 面板全屏 Sheet 60vh | ⬜ |

---

## G. 测试覆盖

| # | 测试项 | 要求 | 结果 |
|---|--------|------|:---:|
| G1 | BottomPanel 容器组件测试 | Tab 切换 / 折叠 / 高度拖拽 snap | ⬜ |
| G2 | SSE 状态机单元测试 | 5 状态转换 + backoff | ⬜ |
| G3 | LogFilterBar 过滤测试 | 级别/源/关键字 AND 过滤 | ⬜ |
| G4 | react-virtuoso 虚拟滚动测试 | followOutput + 浮动按钮 | ⬜ |
| G5 | 问题面板测试 | 三维过滤 + 批量操作 | ⬜ |
| G6 | 响应式测试 | 4 断点组件渲染正确 | ⬜ |
| G7 | SSE 竞态测试 | 快速切 Tab 不重复建连 | ⬜ |
| G8 | 懒加载测试 | 非活跃 Tab 无 DOM | ⬜ |
| G9 | 现有测试不退化 | `npm test` 全部通过 | ⬜ |

---

## H. 评审标准

| # | 维度 | 标准 | 结果 |
|---|------|------|:---:|
| H1 | Define 对齐 | Capabilities 全量交付，Closure 逐条闭环 | ⬜ |
| H2 | Contract 对齐 | 组件 Props 符合 component-props.md，Store 符合 store-contracts.md | ⬜ |
| H3 | Prototype 对齐 | 所有交互状态表项可视化匹配 | ⬜ |
| H4 | 无新增依赖 | 不引入 xterm.js / 无新增 npm package | ⬜ |
| H5 | 5 态覆盖 | 每个面板 Loading/Empty/Normal/Error/Edge 全量 | ⬜ |
