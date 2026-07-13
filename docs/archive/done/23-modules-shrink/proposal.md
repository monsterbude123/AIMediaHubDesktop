# 23-modules-shrink Proposal

**Why**: 22 V10.2 finding F-V10.2-1 残留 — 5 modules 中 2 个超 §十 硬上限：`01-asset-management.md` 315/300（+15 略超）+ `05-shared-module.md` 582/300（+282 严重超 94%）。父 change 22 V10.2 已修复 7 治理文件（state-card/scaffold/ARCHITECTURE/00/03/09），本 change 收尾 2 个未达标 modules。

**What**: 修剪 2 个 modules 文件 → 各 ≤ 300 行。
- 01-asset: 砍掉 02-asset-management 已归档的 §X 实施历史段（per-change 组件清单 + 修复记录 + 测试覆盖数字）
- 05-shared: 砍掉 10/15/16 已归档的 §X 实施状态段（215/216 tests 数字 + 5-Tab 进度表 + C12/C13/C14/C15 增量记录）

**Capabilities**（可验证）:
- C1: `01-asset-management.md` ≤ 300 行
- C2: `05-shared-module.md` ≤ 300 行
- C3: 2 文件 0 archive 引用（Grep `archive/done|archive/out` = 0 命中）
- C4: 2 文件 0 BOM（head 字节 `23 20` 无 `EF BB BF`）
- C5: 2 文件 UTF-8 no BOM（PowerShell `Get-Content -Encoding UTF8` 中文正常）
- C6: 2 文件跨文件引用（`[modules/XX.md]` `[INDEX.md]` `[scaffold-roadmap.md]`）全有效

**Non-Goals**:
- 00/02/03/04/06/07/08/09 modules 不动（已达标）
- 10/15/16 modules 不动（已归档，22 V9 NG-3 锁定）
- ARCHITECTURE.md / scaffold-roadmap.md / state-card.md 不动（22 V10.2 已达标）
- `docs/specs/` 整个目录不动
- `docs/INDEX.md` 不动
- 0 协议变更 / 0 业务影响 / 0 代码变更

**链**: ponytail 简化链（§11 治理决策树：2 文件 + 严重度 🔴/🟡 → 跳过 spec/contract/plan 委派）+ 委派 doc-updater（§1 铁律主上下文不直 Edit）+ **严防编码**（V10.1 教训：强制 Python `open(path, 'w', encoding='utf-8')` no BOM + 禁止 PowerShell/Edit/Write 工具写文件）。
