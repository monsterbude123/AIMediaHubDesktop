---
layer: fact
---

# 01-03-asset-management — Define

> 合并模块: 02-asset-management + 03-default-asset-mount + 25-asset-deduplication
> 来源: spec.md §C1-C11, design.md 11 项决策, prototypes/design-prompt.md 19 组件, prototypes/ui-ux-logic.md 6 交互流

---

## 1. 目标 (Goal)

为 AIGC Media Hub 提供完整的本地资产管理界面：存储挂载 → 目录扫描 → 画廊浏览 → 属性查看 → Lightbox 全屏预览 → 去重清理 → 批量操作。用户在单一窗口内完成资产全生命周期管理，不脱离桌面环境。

## 2. 能力 (Capabilities) ≤ 5

| # | 能力 | 一句话描述 |
|---|------|-----------|
| **C1** | **画廊浏览与导航** | 网格/列表双视图 + 8 参数 URL 同步 + 搜索/筛选/排序 + 目录树导航 + 9 种空状态 + 响应式 4 断点 |
| **C2** | **资产预览与元数据** | Lightbox 全屏（图/视频/音频/文本 4 模式）+ 滚动缩放+拖拽 + RightPanel 属性面板（技术元数据 + AIGC 参数）+ 键盘导航 11 快捷键 |
| **C3** | **存储挂载管理** | 挂载点 CRUD（MountDialog）+ 默认挂载点保护（DELETE 403, is_default 不可修改）+ 路径可达性验证 + Sidebar 目录树展示 |
| **C4** | **扫描与进度** | 全量/增量扫描 + SSE 实时进度对话框 + 手动停止 + 3 次断连重试 + 扫描完成自动刷新画廊 |
| **C5** | **批量与去重** | 批量选择（长按/Shift/Ctrl+A）+ BatchToolbar 批量删除（尽力而为）+ DedupWizard 三步去重（预览→确认→结果, 3 策略, 跨盘保护, 扫描互斥 409） |

## 3. 非目标 (Non-Goals)

- ❌ 不修改源文件（资产管理是只读索引，去重仅删 DB 记录+缩略图）
- ❌ 不打标签（标签系统独立模块，资产管理仅展示已关联标签）
- ❌ 不执行 AI 生成（任务队列负责）
- ❌ Phase 1 不支持 local 以外的挂载类型（SFTP/S3/WebDAV）

## 4. 关键设计决策

| # | 决策 | 理由 |
|---|------|------|
| 1 | URL 驱动状态（8 参数双向同步） | 支持浏览器前进后退、书签分享 |
| 2 | 收藏乐观更新（先改 UI→异步 PATCH→失败回滚） | 消除网络延迟感知 |
| 3 | SSE 推送扫描进度（非 WebSocket） | 单向数据流更轻量，Axum 原生支持 |
| 4 | 去重与扫描通过 `Mutex<()>` 互斥 | 避免并发数据不一致 |
| 5 | 批量删除尽力而为（不全局回滚） | 一个失败不应阻止其他成功删除 |

## 5. 完成定义 (Closure)

- [ ] 19 个核心组件全部渲染（design-prompt.md §核心组件清单），AppShell 七区域布局正确
- [ ] 6 条交互流完整可走通（ui-ux-logic.md §交互流：扫描→入库, 收藏, 批量删除, Lightbox, 去重, 挂载管理）
- [ ] 9 种空状态全覆盖，错误态 5 场景覆盖
- [ ] 11 个键盘快捷键全部生效
- [ ] 响应式 4 断点布局正确（Tauri 最小 1024px → 主流程 xl/lg）
- [ ] 资产 API 9 端点 + 挂载 API 4 端点 + SSE 扫描流全部接通
- [ ] Zustand 状态管理：gallery / search / sidebar / lightbox / scanner / assetCache 六 Store 完整
- [ ] 设计体系（色彩/字体/字号/圆角/间距/阴影）与 design-prompt.md 一致
