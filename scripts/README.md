# Scripts 索引

> 2026-08-04 治理后版本。仅登记当前实际存在的脚本（13 个），按用途分类。

## 脚本清单

| 脚本 | 用途 |
|------|------|
| `spec-validate.py` | Spec 文档校验（BDD 格式/门禁） |
| `seed_dedup_assets.py` | 素材资源去重 |
| `dev-service.sh` | 启停服务（启停/重启/状态/健康） |
| `dev-service-wrapper.sh` | dev-service 包装器 |
| `screenshot-pages.js` | Playwright 截图（E2E + 视觉验收） |
| `check-lucide.js` | lucide-react icon 引用检查 |
| `doc-size-check.ps1` | docs/ 全量体积检查（§十硬上限 100/300/500） |
| `inspect-architecture.py` | 文档结构检查 |
| `inspect-titles.py` | 文档结构检查 |
| `inspect-current.py` | 数据库/闭合检查 |
| `inspect-db.py` | 数据库/闭合检查 |
| `inspect-closure.py` | 数据库/闭合检查 |
| `verify-powershell.ps1` | PowerShell 脚本验证 |

## 治理记录

- 2026-08-04：清理 17 个历史一次性/版本堆积脚本（trim-*.py 系列、verify-*.ps1 系列、encoding/fix-bom/check-bom、generate-report.py、capture.js、test-abort.mjs 等；`diag/` 目录全清）。
- 移除过时的"22+23 文档治理"登记表（对应脚本已不存在）。
- 保留的 13 个脚本均为当前在用的校验/运营工具。
