# Scripts 索引

> 22 + 23 文档治理 + 项目运营脚本集。按用途分类。

## 22 + 23 文档治理（V10/V10.2/V1 教训固化）

| 脚本 | 用途 | 来源 |
|------|------|------|
| `trim-architecture-v102*.py` (4 阶段) | 22 V10.2 ARCHITECTURE 1101→391 修剪（4 阶段渐进） | 22 V10.2 |
| `trim-05-only.py` / `trim-05-second.py` / `trim-05-final.py` | 23 V1 05-shared 修剪（多次精修） | 23 V1 |
| `trim-modules.py` / `trim-modules-2/3/4.py` | 23 V1 01-asset 修剪（4 批精修） | 23 V1 |
| `verify-v10.2.ps1` | 22 V10.2 独立验证（编码/行数/引用） | 22 V10.2 |
| `verify-23.ps1` | 23 V1 独立验证（编码/行数/引用） | 23 V1 |
| `verify-v102.py` / `verify-5step.py` / `verify-powershell.ps1` / `verify-structure.py` | 22/23 通用验证工具 | 22+23 |
| `encoding-check.ps1` / `encoding-head.ps1` | UTF-8 编码检查（V10.1 教训：双重 UTF-8 编码检测） | 22 V10.1 |
| `fix-bom.py` / `check-bom.py` | UTF-8 BOM 检测与修复 | 22 V10.1 |
| `doc-size-check.ps1` | docs/ 全量体积检查（§十硬上限 100/300/500） | 22 V9 |
| `inspect-modules.py` / `inspect-architecture.py` / `inspect-titles.py` | 文档结构检查 | 22 V9+ |
| `inspect-current.py` / `inspect-db.py` / `inspect-closure.py` | 数据库/闭合检查 | 项目运营 |
| `generate-report.py` | 报告生成（10KB 输出） | 22 V10.1 |

## 项目运营

| 脚本 | 用途 |
|------|------|
| `dev-service.sh` (9692 字节) | 启停服务（启停/重启/状态/健康） |
| `dev-service-wrapper.sh` | dev-service 包装器 |
| `screenshot-pages.js` | Playwright 截图（E2E + 视觉验收） |
| `check-lucide.js` | lucide-react icon 引用检查 |
| `capture.js` | **空文件，可清理** |
| `test-abort.mjs` | 测试中止工具 |

## 关键教训固化（V10.1 → V10.2 → 23 V1 演化）

1. **V10.1 失败**：PowerShell `Out-File -Encoding UTF8` 写文件 → 双重 UTF-8 编码
2. **V10.2 教训**：Edit 工具在 Windows 上会引入 BOM
3. **23 V1 成功**：强制 Python `open(path, 'w', encoding='utf-8')` 写文件
4. **§10.2 关键规则**：禁止 PowerShell 任何文件操作 + 禁止 Edit/Write .md 工具
