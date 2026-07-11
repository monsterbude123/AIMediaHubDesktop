# 03-default-asset-mount — Closure Checklist

> **阶段**: Closure-Define | **日期**: 2026-07-06
> **来源**: spec.md BDD Scenarios + proposal.md

## 最小业务闭环链

```
S1: 应用启动 → DEFAULT_ASSETS_DIR 有值 → init_default_mount() → 自动创建 is_default=1 挂载点
S2: 用户打开存储目录管理 → 看到"默认"badge → 删除按钮不可见/禁用
S3: 用户尝试 DELETE /api/v1/storage-mounts/{default_id} → 后端 403 "默认挂载点不可删除"
S4: 用户正常创建/编辑/扫描非默认挂载点
S5: 默认挂载点 + 手动创建的挂载点共存
```

## P0 闭环步骤（缺一不可交付）

| # | 步骤 | 验证方式 | 状态 |
|---|------|---------|:--:|
| 1 | migration 012 添加 is_default 列 | `sqlx migrate run` 后 `PRAGMA table_info(storage_mounts)` 含 is_default | [ ] |
| 2 | DEFAULT_ASSETS_DIR 配置读取 | 启动日志含 "DEFAULT_ASSETS_DIR" | [ ] |
| 3 | init_default_mount() 自动创建默认挂载点 | 启动后 GET /storage-mounts 列表含 is_default=true 的记录 | [ ] |
| 4 | 重复启动幂等 | 第二次启动后列表只有 1 条 is_default=true 记录 | [ ] |
| 5 | 删除默认挂载点返回 403 | `curl -X DELETE /storage-mounts/{default_id}` → 403 | [ ] |
| 6 | MountCard 默认挂载点不显示删除按钮 | 浏览器截图，is_default 条目无 Trash2 icon | [ ] |
| 7 | MountList 默认挂载点显示"默认"badge | 浏览器截图，含"默认"标识 | [ ] |
| 8 | 非默认挂载点可正常删除 | `curl -X DELETE /storage-mounts/{non_default_id}` → 204 | [ ] |
| 9 | 路径不存在时不阻止启动 | 设置不存在路径，启动后 warn 日志，无 crash | [ ] |
| 10 | DEFAULT_ASSETS_DIR 未设置时正常跳过 | 删除 .env 中该变量，启动后无 is_default 挂载点创建 | [ ] |

## 验证方式

**自动化**: migration 测试 + Rust unit test + contract test + 前端 vitest
**手动/浏览器**: 启动应用 → 存储目录管理 → 截图验证默认 badge + 删除按钮缺失

## 完成标准

全部 10 个 P0 步骤 ✅ → 闭环完整 → 可交付
