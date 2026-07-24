#!/usr/bin/env python3
"""Quality check for 09 V3 DOC SYNC #1"""
import re
import os
from pathlib import Path

ROOT = Path(r"d:\workspace\ai-dev\AIGCMediaDesktop")
files = [
    "docs/modules/09-model-management.md",
    "docs/ARCHITECTURE.md",
    "docs/standards/queue-integration.md",
    "docs/standards/module-integration.md",
    "docs/scaffold-roadmap.md",
    "docs/test-plan/README.md",
    "docs/prototypes/00-activitybar-states.md",
    "docs/modules/01-asset-management.md",
    "docs/modules/04-tag-system.md",
    "docs/modules/05-shared-module.md",
    "docs/modules/10-app-shell.md",
    "docs/README.md",
    "docs/INDEX.md",
    "docs/specs/.state-card.md",
]

issues = 0
print("=" * 80)
print("V3 DOC SYNC #1 Quality Check")
print("=" * 80)
for f in files:
    p = ROOT / f
    if not p.exists():
        print(f"[MISSING] {f}")
        issues += 1
        continue
    raw = p.read_bytes()
    bom = raw[:3] == b"\xef\xbb\xbf"
    text = raw.decode("utf-8", errors="replace")
    lines = text.count("\n") + 1
    v3_count = text.count("V3 回流修正")
    refs_to_specs = text.count("specs/changes/09-model-management")
    four_state_count = (
        text.count("已实现 21") + text.count("已实现 21 task")
    )
    status = "OK"
    if bom:
        status = "FAIL-BOM"
        issues += 1
    if f == "docs/modules/09-model-management.md" and lines > 600:
        status = "FAIL-VOLUME"
        issues += 1
    print(f"[{status:11}] {f:55} lines={lines:4} v3={v3_count} bom={bom} specs-refs={refs_to_specs} 4state={four_state_count}")

print()
print("=" * 80)
print("4-状态总览 三处一致性检查")
print("=" * 80)

# Check the 3 places
for f in ["docs/modules/09-model-management.md", "docs/ARCHITECTURE.md", "docs/specs/.state-card.md"]:
    p = ROOT / f
    text = p.read_text(encoding="utf-8", errors="replace")
    has_4state = (
        ("已实现 21" in text or "21 task" in text)
        and ("部分实现 4" in text or "4 task" in text or "T15/T17" in text)
    )
    print(f"[{f:55}] 4-状态总览存在: {has_4state}")

# Dead link check - look for any broken relative paths
print()
print("=" * 80)
print("死链检查 (相对路径)")
print("=" * 80)
for f in files:
    p = ROOT / f
    if not p.exists():
        continue
    text = p.read_text(encoding="utf-8", errors="replace")
    base_dir = p.parent
    # Find all [text](relative-path) links
    links = re.findall(r"\]\(([^)]+\.md)(?:#[^)]*)?\)", text)
    broken = 0
    for link in links:
        if link.startswith("http") or link.startswith("/"):
            continue
        if link.startswith("../") or link.startswith("./") or "/" not in link and not link.startswith("specs/"):
            target = (base_dir / link).resolve()
        else:
            target = (base_dir / link).resolve()
        if not target.exists():
            print(f"  [BROKEN] {f} -> {link} (resolved: {target})")
            broken += 1
    if broken == 0:
        print(f"  [OK] {f}")

print()
print(f"[TOTAL ISSUES] {issues}")
