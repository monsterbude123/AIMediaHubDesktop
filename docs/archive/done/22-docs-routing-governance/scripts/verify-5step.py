#!/usr/bin/env python3
"""5 步机械验证 + head 字节验证 + 中文解码测试"""
import os
import re

BASE = r'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules'

f1 = os.path.join(BASE, '01-asset-management.md')
f5 = os.path.join(BASE, '05-shared-module.md')

print('=' * 60)
print('5 步机械验证')
print('=' * 60)

# Step 1: 编码无 BOM
print('\n[Step 1] 编码无 BOM 验证')
for f in [f1, f5]:
    with open(f, 'rb') as fh:
        head = fh.read(16)
    has_bom = head.startswith(b'\xef\xbb\xbf')
    status = '❌ FAIL' if has_bom else '✅ PASS'
    print(f'  {os.path.basename(f)}: {status} | head_hex: {head.hex()[:24]}...')

# Step 2: 行数 ≤ 300
print('\n[Step 2] 行数 ≤ 300 验证')
for f in [f1, f5]:
    with open(f, 'r', encoding='utf-8') as fh:
        text = fh.read()
    lines = text.count('\n') + (0 if text.endswith('\n') else 1)
    status = '✅ PASS' if lines <= 300 else '❌ FAIL'
    print(f'  {os.path.basename(f)}: {status} | lines: {lines}')

# Step 3: 0 archive 引用
print('\n[Step 3] 0 archive 引用 验证')
forbidden = ['archive/done', 'archive/out', 'specs/changes/22']
for f in [f1, f5]:
    with open(f, 'r', encoding='utf-8') as fh:
        text = fh.read()
    hits = [p for p in forbidden if p in text]
    status = '✅ PASS' if not hits else f'❌ FAIL hits: {hits}'
    print(f'  {os.path.basename(f)}: {status}')

# Step 4: C4 自洽性
print('\n[Step 4] C4 自洽性（模块间引用）')
ref_patterns = [
    r'modules/01-asset-management\.md',
    r'modules/05-shared-module\.md',
    r'INDEX\.md',
    r'scaffold-roadmap\.md',
    r'ARCHITECTURE\.md',
]
for f in [f1, f5]:
    with open(f, 'r', encoding='utf-8') as fh:
        text = fh.read()
    refs = []
    for pat in ref_patterns:
        matches = re.findall(pat, text)
        if matches:
            refs.extend(matches)
    print(f'  {os.path.basename(f)}: refs found: {len(refs)} ({set(refs)})')

# Step 5: 0 V10 治理 cross-ref
print('\n[Step 5] 0 V10 治理 cross-ref')
forbidden_v10 = ['V10 治理', 'v10-catalog', 'governance.*V10']
for f in [f1, f5]:
    with open(f, 'r', encoding='utf-8') as fh:
        text = fh.read()
    hits = []
    for p in forbidden_v10:
        if re.search(p, text):
            hits.append(p)
    status = '✅ PASS' if not hits else f'❌ FAIL hits: {hits}'
    print(f'  {os.path.basename(f)}: {status}')

# 编码验证细节
print('\n[编码验证细节]')
for f in [f1, f5]:
    with open(f, 'rb') as fh:
        head = fh.read(16)
    print(f'  {os.path.basename(f)}: head 16 字节 hex = {head.hex()}')

# 中文解码测试
print('\n[中文解码测试 — Python utf-8 读]')
for f in [f1, f5]:
    with open(f, 'r', encoding='utf-8') as fh:
        first_lines = [next(fh) for _ in range(3)]
    print(f'  {os.path.basename(f)}:')
    for line in first_lines:
        print(f'    {line.rstrip()[:100]}')
