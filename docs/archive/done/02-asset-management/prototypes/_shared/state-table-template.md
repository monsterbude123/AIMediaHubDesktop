# _shared/state-table-template.md — 状态变化汇总表模板

> **作用**: 11 个通用状态名 × {触发条件 / 线框图差异 / 数据需求} 的统一模板，所有业务模块引用本文档
> **对应标准**: [standards/module-integration.md §6 验证清单](../../../standards/module-integration.md)
> **创建日期**: 2026-07-10 | **版本**: v1.0

---

## 1. 模板（4 列）

| 状态名 | 触发条件 | 线框图差异 | 数据需求 |

## 2. 11 个通用状态名（资产管理模块全集）

| # | 状态 | 触发条件 | 线框图差异 | 数据需求 |
|---|------|---------|-----------|---------|
| 1 | **默认有资产** | `data.length > 0` | 卡片网格 + 工具栏 + 正常状态 | `data`, `mounts` |
| 2 | **加载中** | `loading=true` | 10 张 1:1 骨架卡 + 工具栏骨架 | `loading` |
| 3 | **空数据（未挂载）** | `mounts.length === 0` | EmptyState + 「添加资产目录」CTA | `mounts` |
| 4 | **空数据（无资产）** | `mounts.length > 0 && data.length === 0` | EmptyState + 「立即扫描」CTA | `data`, `mounts` |
| 5 | **空匹配结果** | `data.length === 0 && filtersSet` | EmptyState + 「清除筛选」CTA | `data`, `filters` |
| 6 | **错误** | `error != null` | ErrorState + 重试按钮 + 错误详情 | `error` |
| 7 | **扫描中** | `scanningMountIds.size > 0` | ScanProgressBanner + 已有资产 + 工具栏 [停止] | `scanningMountIds` |
| 8 | **扫描完成** | `scan:completed` 事件 | Toast 通知 + Gallery 自动刷新 | `lastScanResult` |
| 9 | **扫描错误** | `scan:error` 事件 | 黄色横幅 + 错误文件列表 + 重试 | `scanError` |
| 10 | **批量选择** | `selectedIds.size > 0` | BatchToolbar + 卡片 checkbox + 序号 | `selectedIds` |
| 11 | **Lightbox 打开** | `lightboxAssetId != null` | 全屏遮罩 + 预览区 + MetadataSidebar | `lightboxAssetId` |

## 3. 使用规则

### 3.1 在原型文件中引用

```markdown
## 状态变化

→ 通用状态表见 [_shared/state-table-template.md](./_shared/state-table-template.md)

本文件特有状态：
- 状态 A：触发 X → 线框差异 Y → 数据需求 Z
- 状态 B：触发 X' → 线框差异 Y' → 数据需求 Z'
```

### 3.2 字段说明

- **状态名**: 业务可读名称（中文优先）
- **触发条件**: Zustand store 中的判断条件表达式
- **线框图差异**: 引用本文件中的章节或外部原型（如 `assets-module-view.md §3`）
- **数据需求**: 此状态依赖的 store 字段

### 3.3 新增状态规范

如果业务模块需要新增状态（非 11 个通用），应在 `_shared/` 下创建子文件描述，并标注「模块特有」。

## 4. 与 C8 / C9 / C10 关联

| 状态 | 关联 Spec |
|------|----------|
| 5 空匹配结果 | C8 S2 + C8 E2E-6 |
| 7 扫描中 | C2 S1-S2 + C2 I1 |
| 8 扫描完成 | C2 S4 + C2 S5 |
| 9 扫描错误 | C2 S6 + C2 I2 |
| 10 批量选择 | C10 S1-S3 |
| 11 Lightbox | C6 S1-S2 |

## 5. 关联文档

- 接入标准 §6 → [standards/module-integration.md](../../../standards/module-integration.md)
- 完整状态变化矩阵 → [../UI-INTERACTION-TREE.md §A10](../UI-INTERACTION-TREE.md)
