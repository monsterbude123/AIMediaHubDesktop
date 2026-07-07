# Prototype: Gallery 资产画廊（v3 — 已废弃）

> ⚠️ **本文件已废弃。** 旧版（v1/v2）采用"模块自带 Sidebar + 独立 TopBar"的三栏设计，与 `module-integration-standard.md` 不兼容。
>
> **请使用以下新版原型（v3，对齐 Workbench 框架）**：
>
> | 原型文件 | 嵌入位置 | 功能 |
> |---------|---------|------|
> | `assets-module-view.md` | WorkbenchArea | 模块主视图（工具栏 + Gallery） |
> | `sidebar-explorer.md` | Workbench Sidebar "资源" Tab | 挂载点管理 + 扫描 |
> | `sidebar-filter.md` | Workbench Sidebar "筛选" Tab | 类型/标签筛选 |
> | `lightbox.md` | AssetsModuleView 内部 (z-100) | 全屏预览 + 元数据 |

---

## v2→v3 关键变化

| v2 (旧) | v3 (新) |
|---------|---------|
| 模块自带 Sidebar (220px) | Workbench 框架提供 Sidebar (260px) |
| 模块自带 TopBar (搜索+标题) | ModuleToolbar 嵌入 WorkbenchArea 顶部 |
| 颜色硬编码 `slate-*` `green-*` | 主题令牌 `bg-card` `text-primary` |
| 独立页面思维 | 嵌入 Workbench 框架思维 |
| 文件夹树 / 类型筛选 / 标签云 全塞在一个 Sidebar | 拆为 "资源" / "筛选" 两个 SidebarTab |

---

> 旧版内容保留在此下方，仅供历史参考。新设计请查阅上述 4 个文件。
