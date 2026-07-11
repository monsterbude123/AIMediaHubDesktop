# _shared/z-index-layers.md — z-index 层级统一规范

> **作用**: 0-130 各 z-index 层级的统一规范，所有业务模块引用本文档
> **对应标准**: [standards/module-integration.md §6 验证清单](../../../standards/module-integration.md)
> **创建日期**: 2026-07-10 | **版本**: v1.0

---

## 1. 完整 z-index 层级表

| 层级 | 值 | 元素 | 提供方 |
|------|:---:|------|--------|
| **基础层** | 0 | Gallery 卡片、Sidebar 列表、资产表格行 | 业务模块 |
| **悬停层** | 10 | 卡片 hover overlay、Sidebar 行 hover 高亮 | 业务模块 |
| **扫描层** | 20 | ScanProgressBanner、ScanProgressToast | 业务模块 |
| **批量层** | 40 | BatchToolbar（fixed bottom）、批量操作对话框 | 业务模块 |
| **菜单层** | 50 | 右键菜单（CM1-CM4）、空状态 CTA、错误状态 CTA | 业务模块 |
| **侧菜单** | 51 | 右键菜单子菜单 | 业务模块 |
| **对话框层** | 60 | 添加/编辑/删除挂载点对话框、批量操作确认 | 业务模块 |
| **错误抽屉** | 70 | 删除确认弹窗、错误文件列表抽屉 | 业务模块 |
| **Toast 层** | 100 | 错误 toast、警告 toast、扫描完成 toast | 业务模块 |
| **Lightbox 层** | 100 | Lightbox 全屏遮罩（覆盖 ActivityBar/Sidebar/StatusBar） | 业务模块 |
| **Lightbox 内部** | 105 | Lightbox 预览区右键菜单（高于遮罩 100） | 业务模块 |
| **Lightbox Sidebar** | 110 | Lightbox 内 MetadataSidebar | 业务模块 |
| **Lightbox 弹窗** | 120 | Lightbox 内删除确认弹窗 | 业务模块 |
| **错误 Toast 顶层** | 130 | 关键错误 Toast（最顶层） | 业务模块 |

## 2. 使用规则

### 2.1 同级互斥

- 同一层级内不能有两个并存的可交互元素
- 同级元素 z-index 相同 → 按 DOM 顺序决定显示

### 2.2 跨级覆盖

- 高层级始终覆盖低层级
- Lightbox (z-100) 覆盖 BatchToolbar (z-40)
- 弹窗 (z-60) 覆盖右键菜单 (z-50)
- 子菜单 (z-51) 覆盖父菜单 (z-50)

### 2.3 框架 vs 业务模块边界

| 层级 | 框架可占用 | 业务模块可占用 |
|------|:--------:|:-----------:|
| 0-30 | ✅ | ✅ |
| 40-90 | ❌ | ✅ |
| 100-130 | 部分 | ✅ |

**禁止** 业务模块在 0-30 范围内使用框架保留层级（如 ActivityBar 内部层）。

## 3. 在原型文件中引用

```markdown
## 样式说明

→ 完整 z-index 层级见 [_shared/z-index-layers.md](./_shared/z-index-layers.md)

本文件特有层级：
- 卡片 hover overlay: z-10
- 弹窗: z-60
```

## 4. 关联文档

- 接入标准 §6 验证清单 → [standards/module-integration.md](../../../standards/module-integration.md)
- Lightbox 层级 → [../lightbox.md §14](../lightbox.md)
