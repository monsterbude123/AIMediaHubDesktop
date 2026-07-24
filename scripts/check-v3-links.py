#!/usr/bin/env python3
"""V3-only quality check (focus on V3 segments I added)"""
import re
import os
from pathlib import Path

ROOT = Path(r"d:\workspace\ai-dev\AIGCMediaDesktop")

# V3段 specifically added by this DOC SYNC #1 (verified by content match)
v3_targets = {
    "docs/modules/09-model-management.md": (2, 8),
    "docs/ARCHITECTURE.md": (385, 385),
    "docs/standards/queue-integration.md": (218, 218),
    "docs/standards/module-integration.md": (155, 155),
    "docs/scaffold-roadmap.md": (69, 69),
    "docs/test-plan/README.md": (199, 199),
    "docs/prototypes/00-activitybar-states.md": (24, 24),
    "docs/modules/01-asset-management.md": (3, 3),
    "docs/modules/04-tag-system.md": (3, 3),
    "docs/modules/05-shared-module.md": (3, 3),
    "docs/modules/10-app-shell.md": (3, 3),
    "docs/README.md": (34, 34),
    "docs/INDEX.md": (29, 29),
}

print("=" * 80)
print("V3段 link 验证（仅检查 V3 顶部段中的相对路径）")
print("=" * 80)

issues = 0
for f, (start, end) in v3_targets.items():
    p = ROOT / f
    text = p.read_text(encoding="utf-8", errors="replace")
    lines = text.split("\n")
    v3_text = "\n".join(lines[start-1:end])
    links = re.findall(r"\]\(([^)]+\.md)(?:#[^)]*)?\)", v3_text)
    for link in links:
        if link.startswith("http") or link.startswith("/"):
            continue
        target = (p.parent / link).resolve()
        if not target.exists():
            print(f"  [BROKEN-V3] {f} -> {link} (resolved: {target})")
            issues += 1
        else:
            print(f"  [OK-V3] {f} -> {link}")

print()
print("=" * 80)
print("V3 段体积检查 (V3 段 ≤ 15 行)")
print("=" * 80)
for f, (start, end) in v3_targets.items():
    p = ROOT / f
    text = p.read_text(encoding="utf-8", errors="replace")
    lines = text.split("\n")
    v3_text = "\n".join(lines[start-1:end])
    v3_lines = v3_text.count("\n") + 1
    status = "OK" if v3_lines <= 15 else "WARN"
    print(f"  [{status}] {f:55} V3段行数={v3_lines}")
    if v3_lines > 15:
        issues += 1

print()
print(f"[TOTAL V3-SPECIFIC ISSUES] {issues}")
