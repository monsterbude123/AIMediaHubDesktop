# define.md — models.root_path 配置化 + 应用层覆盖

> 变更号: 04-model-management-rootpath | 日期: 2026-07-22 | 状态: 📐 Define

## 1. Why
`default_models_root_path()` 硬编码 `PathBuf::from("data/models")`，违反 00-foundation "零硬编码字面量"原则。实际下载路径落在 `src-tauri/data/models/`，不可预期且无法通过 UI 修改。SettingsPage 的 `defaultModelDir` 是纯前端 state，未连通 Rust 后端。

## 2. Capabilities (5)
| # | 能力 | 说明 |
|---|------|------|
| C1 | **默认值修正** | 改用 `dirs::data_dir()` → `<AppData>/AIGCMediaDesktop/models`，测试退化保持 `data/models` |
| C2 | **运行时读写 API** | `GET/PUT /api/v1/config/models` 读写 `root_path` + `max_concurrent_downloads` |
| C3 | **SettingsPage 连通** | `defaultModelDir` 绑定 API，不再是纯 React state |
| C4 | **启动时路径创建** | 首次启动自动 `mkdir -p` root_path，写诊断日志 |
| C5 | **文档同步** | spec.md C7 + 09-model-management.md §1 补充 root_path 配置说明 |

## 3. Non-Goals
- 不做多 root_path（单根目录）
- 不修改 `scan_history.root_path`（扫描级路径）
- 不做 config.toml 热重载（重启生效）
- 不迁移已有 `data/models/`（手动处理）
- 不做权限校验（本地桌面应用）

## 4. Design

### 4.1 默认值
```
生产（Tauri context）→ dirs::data_dir()/AIGCMediaDesktop/models
  例: C:\Users\xxx\AppData\Roaming\AIGCMediaDesktop\models
测试（无 context）   → "data/models"（保持退化，不破测试）
```

### 4.2 API
```
GET  /api/v1/config/models → { root_path, max_concurrent_downloads }
PUT  /api/v1/config/models
     body: { root_path?, max_concurrent_downloads? }
     → 200 { success, data }  |  409 路径不可写
```

### 4.3 持久化
PUT 写入 `settings.toml` 的 `[models]` section。重启后通过 figment 重新加载。

## 5. Tasks
| # | 任务 | 产出 |
|---|------|------|
| T1 | `config.rs`: `default_models_root_path()` 改用 `dirs::data_dir()` | 修改 default 函数 |
| T2 | 新增 `GET/PUT /api/v1/config/models` 路由 + handler | router + handler |
| T3 | 实现 `write_config_toml()` 写回 settings.toml | config service |
| T4 | `SettingsPage.tsx`: `defaultModelDir` 连通 API | React 组件 |
| T5 | spec.md C7 + 09-model-management.md §1 补充配置说明 | 文档 |
| T6 | 单元测试: AppData 默认值 + PUT 覆盖 | 测试 |

## 6. Closure
- [ ] `default_models_root_path()` 不再返回硬编码字面量
- [ ] `GET/PUT /api/v1/config/models` 正常读写
- [ ] SettingsPage `defaultModelDir` 与后端状态同步
- [ ] settings.toml 持久化后重启有效
- [ ] spec.md + 09-model-management.md 已补充配置说明
- [ ] config.rs 单元测试全部通过
- [ ] `dirs` crate 已加入 `Cargo.toml` 依赖（若未引入）
