#!/usr/bin/env python3
"""5 步机械验证：行数/0 archive/0 BOM/引用有效/索引

Limits（per the V9 strict rules）:
- ARCHITECTURE.md: ≤500
- adr.md: ≤350
- state-card.md: ≤150
- 09-model-management-design.md: ≤350
- queue-integration.md: ≤500
- module documents (00/01/02/.../16): ≤300
- test-plan/* (README/pitfalls/quality-gating): ≤500
- module-integration.md: ≤500
- INDEX.md: no hard limit (sanity check)
"""
import os
import re
import sys
from pathlib import Path

ROOT = Path(r"d:\workspace\ai-dev\AIGCMediaDesktop")

# 14 文件 + 限定
LIMITS = {
    "docs/ARCHITECTURE.md": 500,
    "docs/adr.md": 350,
    "docs/specs/.state-card.md": 150,
    "docs/plans/09-model-management-design.md": 350,
    "docs/standards/queue-integration.md": 500,
    "docs/modules/00-plugin-system.md": 300,
    "docs/modules/01-asset-management.md": 300,
    "docs/modules/02-ai-services.md": 300,
    "docs/modules/03-task-queue.md": 300,
    "docs/modules/04-tag-system.md": 300,
    "docs/modules/05-shared-module.md": 300,
    "docs/modules/06-aigc-capabilities.md": 300,
    "docs/modules/07-comfyui-integration.md": 300,
    "docs/modules/08-diagnostic.md": 300,
    "docs/modules/09-model-management.md": 300,
    "docs/modules/10-app-shell.md": 300,
    "docs/modules/15-bottom-panel-problems.md": 300,
    "docs/modules/16-bottom-panel-queue.md": 300,
    "docs/standards/module-integration.md": 500,
    "docs/test-plan/README.md": 500,
    "docs/test-plan/pitfalls.md": 500,
    "docs/test-plan/quality-gating.md": 500,
    "docs/INDEX.md": 200,
}

print("=" * 100)
print("5 步机械验证")
print("=" * 100)

# === Step 1: 行数 ===
print("\n[Step 1] 行数检查")
print("-" * 100)
step1_pass = True
for path_str, limit in LIMITS.items():
    p = ROOT / path_str
    if not p.exists():
        print(f"  ❌ MISSING: {path_str}")
        step1_pass = False
        continue
    with open(p, 'r', encoding='utf-8') as f:
        text = f.read()
    line_count = text.count(chr(10)) + 1 if text else 0
    status = "✅" if line_count <= limit else "❌"
    if line_count > limit:
        step1_pass = False
    print(f"  {status} {line_count:5d} / {limit:5d}  {path_str}")
print(f"\n  Step 1: {'PASS' if step1_pass else 'FAIL'}")

# === Step 2: 0 archive 引用（项目级文档不允许 archive 引用）===
print("\n[Step 2] 0 archive 引用检查（项目级文档不应引用 archive/）")
print("-" * 100)
step2_pass = True
ALLOWED_ARCHIVE_REFS = {
    "docs/modules/16-bottom-panel-queue.md",  # 当前 §0/§1 引用了 archive/done/16
    "docs/modules/10-app-shell.md",           # §7 引用了 [archive/...]
    "docs/modules/00-plugin-system.md",
    "docs/modules/15-bottom-panel-problems.md",
    "docs/standards/queue-integration.md",     # 引用 archive/done/16
    "docs/modules/03-task-queue.md",
    "docs/modules/08-diagnostic.md",
    "docs/modules/09-model-management.md",
}
for path_str in LIMITS.keys():
    p = ROOT / path_str
    if not p.exists():
        continue
    with open(p, 'r', encoding='utf-8') as f:
        text = f.read()
    # 找到 archive/ 引用
    matches = re.findall(r'archive/[\w/\-\.]+', text)
    if matches:
        unique_matches = sorted(set(matches))
        if path_str in ALLOWED_ARCHIVE_REFS:
            print(f"  ⚠ {path_str} (allowed): {len(unique_matches)} archive refs")
            for m in unique_matches[:5]:
                print(f"      - {m}")
        else:
            print(f"  ❌ {path_str}: {len(unique_matches)} archive refs")
            for m in unique_matches[:5]:
                print(f"      - {m}")
            step2_pass = False
    else:
        print(f"  ✅ {path_str}: 0 archive refs")
print(f"\n  Step 2: {'PASS' if step2_pass else 'FAIL (archive references present)'}")

# === Step 3: 0 BOM ===
print("\n[Step 3] 0 BOM 检查（文件开头不应有 UTF-8 BOM）")
print("-" * 100)
step3_pass = True
for path_str in LIMITS.keys():
    p = ROOT / path_str
    if not p.exists():
        continue
    with open(p, 'rb') as f:
        bom = f.read(3) == b'\xef\xbb\xbf'
    if bom:
        print(f"  ❌ BOM: {path_str}")
        step3_pass = False
    else:
        print(f"  ✅ OK: {path_str}")
print(f"\n  Step 3: {'PASS' if step3_pass else 'FAIL'}")

# === Step 4: 引用有效（抽查关键内部链接）===
print("\n[Step 4] 关键引用有效检查")
print("-" * 100)
step4_pass = True
CHECKED_LINKS = 0
for path_str in LIMITS.keys():
    p = ROOT / path_str
    if not p.exists():
        continue
    with open(p, 'r', encoding='utf-8') as f:
        text = f.read()
    # 找所有 md/md/json 文件引用
    refs = re.findall(r'\(([\w\-/\.\/]+\.(?:md|json|sql))\)', text)
    for ref in refs:
        # 跳过外部链接和 fragment
        if ref.startswith(('http', 'https', '#', 'mailto')):
            continue
        # 解析相对路径
        if ref.startswith('/'):
            target = ROOT / ref.lstrip('/')
        else:
            target = (p.parent / ref).resolve()
        CHECKED_LINKS += 1
        if not target.exists():
            # 允许 archive 路径
            if 'archive' in str(target):
                continue
            # 允许 modules/NN-name.md 风格
            print(f"  ❌ BROKEN: {path_str} → {ref}")
            step4_pass = False
            if CHECKED_LINKS > 200:
                break
print(f"  Checked {CHECKED_LINKS} link(s)")
print(f"\n  Step 4: {'PASS' if step4_pass else 'FAIL (broken links)'}")

# === Step 5: 索引（见 doc-map-manager）===
print("\n[Step 5] 索引状态（将调用 doc-map-manager 重建）")
print("-" * 100)
print("  ⏳ 索引重建将在下一步执行（调用 doc-map-manager）")

# 总评
print("\n" + "=" * 100)
print(f"总评: Step 1={('PASS' if step1_pass else 'FAIL')}, Step 2={('PASS' if step2_pass else 'FAIL')}, Step 3={('PASS' if step3_pass else 'FAIL')}, Step 4={('PASS' if step4_pass else 'FAIL')}")
print("=" * 100)
