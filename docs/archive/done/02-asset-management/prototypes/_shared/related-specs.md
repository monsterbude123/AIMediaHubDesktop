# _shared/related-specs.md — 关联 Spec 链接清单

> **作用**: C1-C10 + 03 default 全部 Spec 链接 + 接入标准链接的统一索引
> **对应标准**: [standards/module-integration.md §6 验证清单](../../../standards/module-integration.md)
> **创建日期**: 2026-07-10 | **版本**: v1.0

---

## 1. 接入标准（权威）

| 文档 | 路径 | 用途 |
|------|------|------|
| **模块接入标准 v1.2** | [standards/module-integration.md](../../../standards/module-integration.md) | A/B/C 级接入 + ModuleConfigContribution + 响应式 + 紧凑 UI |
| 10-app-shell 原始标准（归档） | [archive/done/10-app-shell/module-integration-standard.md](../../../../archive/done/10-app-shell/module-integration-standard.md) | 历史版本，仅追溯用 |

> 🛑 **强制**: 所有原型文件中「接入标准」引用必须指向 [`standards/module-integration.md`](../../../standards/module-integration.md)，**禁止** 指向 `10-app-shell/module-integration-standard.md`（已归档）。

## 2. C1-C10 Capability Spec 链接（02-asset-management）

| Capability | 名称 | 关联原型 |
|------------|------|---------|
| **C1** | Storage Mount Management | [sidebar-explorer.md](../sidebar-explorer.md), [default-mount-states.md](../default-mount-states.md) |
| **C2** | Directory Scanner | [scan-states.md](../scan-states.md), [sidebar-explorer.md](../sidebar-explorer.md) |
| **C3** | Metadata Extraction | [metadata-sidebar.md](../metadata-sidebar.md) |
| **C4** | Thumbnail Generation | [assets-module-view.md §3.1](../assets-module-view.md) |
| **C5** | Gallery + Browse | [assets-module-view.md](../assets-module-view.md), [sidebar-filter.md](../sidebar-filter.md) |
| **C6** | Lightbox + Detail | [lightbox.md](../lightbox.md), [metadata-sidebar.md](../metadata-sidebar.md) |
| **C7** | AIGC Auto-Registration | [metadata-sidebar.md §2](../metadata-sidebar.md), [assets-module-view.md §3.1](../assets-module-view.md) |
| **C8** | Search & Filter | [sidebar-filter.md](../sidebar-filter.md), [assets-module-view.md §3.5](../assets-module-view.md), [empty-states.md §3-7](../empty-states.md) |
| **C9** | Favorites | [sidebar-filter.md §2.1](../sidebar-filter.md), [assets-module-view.md §3.1](../assets-module-view.md) |
| **C10** | Batch Operations | [batch-states.md](../batch-states.md), [assets-module-view.md §9](../assets-module-view.md) |

## 3. 03-default-asset-mount Spec 链接

| 文档 | 路径 | 用途 |
|------|------|------|
| 03 default mount spec | [../../03-default-asset-mount/spec.md](../../03-default-asset-mount/spec.md) | is_default 字段 + 删除保护 + 启动幂等性 |
| 03 default mount state | [../../03-default-asset-mount/.state-card.md](../../03-default-asset-mount/.state-card.md) | 变更状态跟踪 |

## 4. 模块权威文档

| 文档 | 路径 | 用途 |
|------|------|------|
| 02-asset-management 模块文档 | [docs/modules/01-asset-management.md](../../../../modules/01-asset-management.md) | 资产模块权威设计（产品视角） |
| 02 proposal | [../proposal.md](../proposal.md) | 02 变更提案（10 capabilities） |
| 02 state-card | [../.state-card.md](../.state-card.md) | 02 变更状态卡 |

## 5. 10-app-shell（已归档）关联原型

| 文档 | 路径 | 用途 |
|------|------|------|
| Workbench 框架原型 | [archive/done/10-app-shell/prototypes/workbench.md](../../../../archive/done/10-app-shell/prototypes/workbench.md) | Workbench 5 槽位布局（已纳入 [workbench-frame.md](./workbench-frame.md)） |

## 6. 在原型文件中引用

```markdown
## 关联 Spec

→ 通用链接见 [_shared/related-specs.md](./_shared/related-specs.md)

本文件特定链接：
- C5 Gallery + Browse
- C6 Lightbox + Detail
- 接入标准 §2 A 级 / §7 响应式
```

## 7. 路径规范校验

✅ **正确路径示例**（从 `02/prototypes/` 出发）:
- `../../../standards/module-integration.md` — 项目级标准
- `../UI-INTERACTION-TREE.md` — 交互树
- `../sidebar-explorer.md` — 同级原型
- `./_shared/related-specs.md` — 本目录 _shared
- `../../03-default-asset-mount/spec.md` — 03 spec

❌ **过期路径**（禁止使用）:
- `10-app-shell/module-integration-standard.md` — 已归档
- `module-integration-standard.md` — 缺 `standards/` 路径
