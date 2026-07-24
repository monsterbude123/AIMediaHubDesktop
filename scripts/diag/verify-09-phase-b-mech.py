#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""5 步机械验证 — 09-model-management Phase B 文档治理质量。
主上下文委派任务：状态卡一致性 + 文档质量门禁。
"""
import os, re, json, sys, subprocess
from pathlib import Path

ROOT = Path(r'D:\workspace\ai-dev\AIGCMediaDesktop')
files = {
    'cockpit': ROOT / 'docs/specs/.state-card.md',
    'archive_state': ROOT / 'docs/archive/done/09-model-management/.state-card.md',
    'history': ROOT / 'docs/specs/changes/.history.md',
    'completion_b': ROOT / 'docs/archive/done/09-model-management/completion-report-phase-b.md',
    'module_doc': ROOT / 'docs/modules/09-model-management.md',
    'architecture': ROOT / 'docs/ARCHITECTURE.md',
    'queue_int': ROOT / 'docs/standards/queue-integration.md',
}

def line_count(p):
    return sum(1 for _ in open(p, 'rb'))

def has_bom(p):
    return open(p, 'rb').read(3) == b'\xef\xbb\xbf'

def read_text(p):
    return open(p, 'r', encoding='utf-8', errors='replace').read()

print("=" * 70)
print("Step 1: 行数检查（§十 文档体积硬上限）")
print("=" * 70)
limits = {
    'cockpit': ('docs/specs/.state-card.md', 200, 'Cockpit 不限但应 < 200'),
    'archive_state': ('docs/archive/done/09-model-management/.state-card.md', 300, 'state-card V8 上限'),
    'history': ('docs/specs/changes/.history.md', 500, 'history V8 软上限 500'),
    'completion_b': ('docs/archive/done/09-model-management/completion-report-phase-b.md', 500, 'completion-report'),
    'module_doc': ('docs/modules/09-model-management.md', 300, 'modules/* 硬上限 300'),
    'architecture': ('docs/ARCHITECTURE.md', 500, 'ARCHITECTURE 硬上限 500'),
    'queue_int': ('docs/standards/queue-integration.md', 300, 'standards/* 上限 300'),
}
for key, p in files.items():
    if p.exists():
        n = line_count(p)
        path_str, limit, note = limits[key]
        status = '✅' if n <= limit else '⚠️'
        print(f"  {status} {path_str:<60} {n:>4} 行 (限 {limit}, {note})")
    else:
        print(f"  ❌ {limits[key][0]:<60} MISSING")

print()
print("=" * 70)
print("Step 2: BOM 检查（UTF-8 no BOM 强制）")
print("=" * 70)
bom_fail = 0
for key, p in files.items():
    if p.exists():
        bom = has_bom(p)
        status = '❌ BOM!' if bom else '✅ no-BOM'
        if bom:
            bom_fail += 1
        print(f"  {status} {p.name}")
print(f"  → BOM 失败: {bom_fail} (期望 0)")

print()
print("=" * 70)
print("Step 3: archive 引用检查（已归档应只走 archive/，禁止 specs/changes/）")
print("=" * 70)
specs_changes = ROOT / 'docs/specs/changes'
live_09_refs = []
for f in specs_changes.rglob('*'):
    if f.is_file() and f.suffix in {'.md', '.json', '.rs', '.ts', '.tsx'}:
        try:
            content = f.read_text(encoding='utf-8', errors='ignore')
        except Exception:
            continue
        # Check for live 09-model-management references (not archive)
        for match in re.finditer(r'09-model-management(?!/archive|archive/done)', content):
            line_no = content[:match.start()].count('\n') + 1
            # Filter out references inside "已归档" sections
            ctx_before = content[max(0, match.start()-200):match.start()]
            if 'archive/done/09-model-management' in ctx_before or 'archive' in ctx_before[-100:].lower():
                continue
            live_09_refs.append((f, line_no, content[max(0, match.start()-50):match.start()+80]))
if live_09_refs:
    print(f"  ⚠️  发现 {len(live_09_refs)} 处非归档 live 引用（需要核实）:")
    for f, ln, ctx in live_09_refs[:10]:
        print(f"     {f.name}:L{ln} {ctx.strip()[:80]}")
else:
    print(f"  ✅ 无 live 引用残留 (全部走 archive/done/09-model-management/)")

print()
print("=" * 70)
print("Step 4: 跨文件引用验证（archive 路径有效性）")
print("=" * 70)
# Find all archive/done/09-model-management references
archive_refs = []
for f in files.values():
    if not f.exists():
        continue
    content = read_text(f)
    for match in re.finditer(r'archive/done/09-model-management/[^\s)\]"\']+\.md', content):
        ref = match.group(0)
        archive_refs.append((f.name, ref))

# Check if they exist
missing = 0
checked = set()
for src, ref in archive_refs:
    if ref in checked:
        continue
    checked.add(ref)
    target = ROOT / 'docs' / ref
    if not target.exists():
        print(f"  ❌ {src} → {ref} MISSING")
        missing += 1
print(f"  → 检查 {len(checked)} 个唯一引用, 缺失 {missing} 个")
if missing == 0:
    print(f"  ✅ 全部 archive 引用有效")

print()
print("=" * 70)
print("Step 5: 关键数据一致性（archive state-card / Cockpit / .history.md）")
print("=" * 70)
key_data = {
    '26 个模型': ['26'],
    '19.32s': ['19.32', '19.3247', '19.3246997'],
    '118/118 PASS': ['118/118', '118 / 118', '118'],
    'Phase B 端到端': ['Phase B', '端到端'],
    'BLAKE3': ['BLAKE3'],
    'completion-report-phase-b.md': ['completion-report-phase-b.md'],
}
sources = {
    'archive state-card': 'docs/archive/done/09-model-management/.state-card.md',
    'cockpit': 'docs/specs/.state-card.md',
    '.history.md': 'docs/specs/changes/.history.md',
}
source_contents = {name: read_text(ROOT / path) for name, path in sources.items() if (ROOT / path).exists()}

for data, variants in key_data.items():
    print(f"\n  关键数据: '{data}' (variants: {variants})")
    for src, content in source_contents.items():
        hit = any(v in content for v in variants)
        print(f"    {src:<25} {'✅' if hit else '❌ MISSING'}")

print()
print("=" * 70)
print("Step 6: 决策落地检查 (D-1/2/3/5/6/7/8/9/10/11)")
print("=" * 70)
completion_b_content = read_text(files['completion_b'])
decisions = ['D-1', 'D-2', 'D-3', 'D-5', 'D-6', 'D-7', 'D-8', 'D-9', 'D-10', 'D-11']
for d in decisions:
    count = completion_b_content.count(d)
    status = '✅' if count > 0 else '❌'
    print(f"  {status} {d} 出现 {count} 次")

print()
print("=" * 70)
print("最终结论")
print("=" * 70)
print(f"  BOM 失败: {bom_fail} (期望 0)")
print(f"  跨文件死链: {missing} (期望 0)")
print(f"  archive state-card 行数: {line_count(files['archive_state'])}")
print(f"  completion-report-phase-b 行数: {line_count(files['completion_b'])}")
print(f"  关键数据一致性: {'✅' if all(any(v in c for v in vs) for c in source_contents.values() for vs in key_data.values()) else '⚠️ 需复查'}")
print(f"  决策落地数: {sum(1 for d in decisions if d in completion_b_content)}/{len(decisions)}")
