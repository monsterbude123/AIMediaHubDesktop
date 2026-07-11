# prototypes/ 索引 — 12-bottom-panel-logs

> **Change**: 12-bottom-panel-logs  
> **阶段**: Phase 3.5 (Prototype) — spec-writer 内联产出（受 sub-agent 上下文层级限制）  
> **上游 UI 基础**: [10-app-shell/prototypes/bottom-panel.md §图2 展开状态 — 默认日志 Tab](../../10-app-shell/prototypes/bottom-panel.md) 已提供容器级线框  
> **本目录补全**: 过滤栏、工具栏、4 状态、滚动行为、SSE 重连状态指示器 — 仅 logs Tab 内部分析

---

## 文件清单

| 文件 | 描述 | spec BDD 引用 | 4 状态 |
|------|------|--------------|--------|
| `log-viewer-default.md` | 默认状态：实时日志流 + 过滤栏 + 工具栏（增量） | S1, S2, S3, S4, S5 | ✅ 默认 |
| `log-viewer-filtered.md` | 过滤激活态：级别/源/关键字多维过滤 | S4, E3 | ✅ 过滤后 |
| `log-viewer-states.md` | 4 状态合订：空数据 / 加载中 / SSE 断线 / 错误 | S1, S6, E1 | ✅ 4 状态齐全 |
| `sse-reconnect-banner.md` | SSE 重连状态指示器（复用图独立抽出） | S6 | — |

---

## 与上游原型的关系

```
10-app-shell/prototypes/bottom-panel.md
  ├─ 图 2: 展开状态 — 默认日志 Tab       ← 已交付（容器级）
  │   └─ 5 行示例日志 + 工具栏（自动滚动/清空/复制）
  │
  └─ 图 8: 空数据状态                   ← 已交付（容器级）

12-bottom-panel-logs/prototypes/   ← 本目录（增量交付）
  ├─ log-viewer-default.md    ← 图 2 增量版：含过滤栏 + 级别颜色 + 选中复制
  ├─ log-viewer-filtered.md   ← 过滤后状态（仅显示 ERROR + Scanner）
  ├─ log-viewer-states.md     ← 4 状态合订：空数据 / 加载中 / SSE断线 / 错误
  └─ sse-reconnect-banner.md  ← EventSource 自动重连时的横幅指示
```

---

## 移交 checklist（implementer 必须读取）

- [ ] 过滤栏布局：左→右 = 级别下拉 / 源多选 / 关键字输入 / 自动滚动切换
- [ ] 工具栏布局：右对齐 = 清空 / 复制选中 / 导出 JSON / 导出 Text
- [ ] 列表区域：`react-virtuoso` 虚拟滚动（已注入 10,000 条压测 ≥ 55 FPS）
- [ ] 级别颜色：INFO=绿、DEBUG=灰、WARN=黄、ERROR=红（与 07 诊断模块同色系）
- [ ] 时间格式：`HH:MM:SS`（24h，本地时区）
- [ ] 选中复制：点击日志行 → 高亮（背景色 accent/20）→ 复制到剪贴板
- [ ] SSE 重连：EventSource 原生 + 顶部横幅显示「重连中…」3 秒
- [ ] 空数据/加载中/错误：4 状态必须齐全，按 S1/E1 验收
