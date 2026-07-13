#!/usr/bin/env python3
"""24-governance-batch-2: 检查 14 个文件的当前行数和 BOM 状态"""
import os
from pathlib import Path

ROOT = Path(r"d:\workspace\ai-dev\AIGCMediaDesktop")

FILES = [
    ("docs/ARCHITECTURE.md", 500),
    ("docs/specs/.state-card.md", 100),
    ("docs/plans/09-model-management-design.md", 350),
    ("docs/standards/queue-integration.md", 500),
    ("docs/test-plan/pitfalls.md", 500),
    ("docs/test-plan/README.md", 500),
    ("docs/standards/module-integration.md", 350),
    ("docs/adr.md", 350),
    ("docs/modules/00-plugin-system.md", 300),
    ("docs/modules/03-task-queue.md", 300),
    ("docs/modules/08-diagnostic.md", 300),
    ("docs/modules/10-app-shell.md", 300),
    ("docs/modules/15-bottom-panel-problems.md", 300),
    ("docs/modules/16-bottom-panel-queue.md", 300),
]

print(f"{'#':<3} {'文件':<60} {'当前':<8} {'上限':<8} {'超限?':<6} {'BOM?':<5}")
print("-" * 100)

for i, (rel, limit) in enumerate(FILES, 1):
    p = ROOT / rel
    if not p.exists():
        print(f"{i:<3} {rel:<60} {'NOT FOUND':<8} {limit:<8} {'-':<6} {'-':<5}")
        continue

    text = p.read_text(encoding="utf-8")
    lines = text.split("\n")
    line_count = len(lines)

    # BOM check
    with open(p, "rb") as f:
        head = f.read(3)
    has_bom = head == b"\xef\xbb\xbf"

    over = "✗ OVER" if line_count > limit else "✓ OK"
    bom = "✗ BOM" if has_bom else "✓ no"
    print(f"{i:<3} {rel:<60} {line_count:<8} {limit:<8} {over:<6} {bom:<5}")

print()
print("=" * 100)
print("汇总: ")
over_files = []
for rel, limit in FILES:
    p = ROOT / rel
    if not p.exists():
        continue
    text = p.read_text(encoding="utf-8")
    lines = text.split("\n")
    if len(lines) > limit:
        over_files.append((rel, len(lines), limit))
print(f"超限文件数: {len(over_files)}")
for f, c, l in over_files:
    print(f"  {f}: {c} → 需 ≤ {l} (差 {c - l})")
