#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""V10.2 阶段 4: 清理 archive 引用 + 实施历史残留"""
import re
import sys

PATH = r'd:\workspace\ai-dev\AIGCMediaDesktop\docs\ARCHITECTURE.md'

with open(PATH, 'r', encoding='utf-8') as f:
    text = f.read()

original_lines = len(text.splitlines())
print(f"Original lines: {original_lines}")

# ============ 清理 1: §4.3 表格 L385 整行删除（19 源健康度监控 — 已归档） ============
old_385 = """| 10 | 源健康度监控 | [19-source-health-monitor](../archive/done/19-source-health-monitor/) (Phase 9 Archive 2026-07-11) | 10 source × 启动联通 + 实时活跃度 + UI 圆点 + 双重反馈 + 配置化阈值 + 18-diagnostic 路径复数化迁移 | ✅ 已完成（Review 4.43/5.0 APPROVE, 2026-07-11） |
"""
if old_385 in text:
    text = text.replace(old_385, '', 1)
    print("  ✅ L385 整行删除（19 源健康度监控 - 已归档）")
else:
    print("  ❌ L385 未找到")

# ============ 清理 2: §2.5 表格 L215 'archive/维护' → 'Cockpit 同步' ============
old_215 = "| **doc-updater** | `doc-updater.md` | 文档同步：DOC SYNC 协议 + Cockpit 维护 + prototypes/回流 + archive/维护 + 索引重建 | update → verify → completion-report | 🟢 |"
new_215 = "| **doc-updater** | `doc-updater.md` | 文档同步：文档版本对齐 + Cockpit 维护 + prototypes/回流 + 索引重建 | update → verify → completion-report | 🟢 |"
if old_215 in text:
    text = text.replace(old_215, new_215, 1)
    print("  ✅ L215 archive/维护 → 文档版本对齐")
else:
    print("  ❌ L215 未找到")

# ============ 清理 3: §2.5 实施状态行 L208 删除 ============
old_208 = """> **实施状态**: 🟢 已实施（07-diagnostic-feedback 阶段新增 bug-triage）

"""
if old_208 in text:
    text = text.replace(old_208, '', 1)
    print("  ✅ L208 实施状态行删除")
else:
    print("  ❌ L208 未找到")

# ============ 清理 4: §3 实施状态行 L226 重写 ============
old_226 = "> **实施状态**: 00-base-prepare 已完成（2026-07-06），当前为简化的 AppShell 布局（TitleBar + Sidebar + 主内容区 + StatusBar），7 分区方案将在 01-scaffold-foundation 阶段逐步演进。\n"
new_226 = "> **当前形态**: AppShell 布局（TitleBar + Sidebar + 主内容区 + StatusBar），7 分区方案渐进演进。\n"
if old_226 in text:
    text = text.replace(old_226, new_226, 1)
    print("  ✅ L226 实施状态 → 当前形态")
else:
    print("  ❌ L226 未找到")

# ============ 清理 5: §4.3 表格中的"实施状态段本次追加" ============
old_387 = " (DOC SYNC #1 新建 2026-07-12 + §12 实施状态段本次追加)"
new_387 = " (新建 2026-07-12)"
if old_387 in text:
    text = text.replace(old_387, new_387, 1)
    print("  ✅ L387 DOC SYNC 标签精简")
else:
    print("  ❌ L387 未找到")

# ============ 清理 6: §4.3 表格中"(DOC SYNC #2 新建)" ============
old_383 = " (DOC SYNC #2 新建)"
new_383 = ""
if old_383 in text:
    text = text.replace(old_383, new_383, 1)
    print("  ✅ L383 DOC SYNC #2 标签删除")
else:
    print("  ❌ L383 未找到")

# ============ 清理 7: §V8 阶段对照中保留 DOC SYNC（V8 阶段名，必要）============
# 不动，V8 阶段名是规范

# ============ 写回 ============
new_lines_count = len(text.splitlines())
print(f"\nNew lines: {new_lines_count} (was {original_lines}, removed {original_lines - new_lines_count})")

with open(PATH, 'w', encoding='utf-8') as f:
    f.write(text)

# 验证 BOM
with open(PATH, 'rb') as f:
    raw = f.read()
print(f"\nFirst 3 bytes: {raw[:3].hex().upper()}")
if raw[:3] == b'\xef\xbb\xbf':
    print("  ❌ BOM PRESENT!")
    sys.exit(1)
else:
    print("  ✅ No BOM")

# 再次检查 archive 引用
archive_count = len(re.findall(r'archive/(done|out)', text))
print(f"\narchive/done or archive/out 引用: {archive_count}")
all_archive_count = len(re.findall(r'archive/', text))
print(f"所有 archive/ 引用: {all_archive_count}")
