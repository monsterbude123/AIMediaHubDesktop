#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""修复 ARCHITECTURE.md 编码问题：去 BOM + 验证 + 显示关键行号"""
import sys

path = r'd:\workspace\ai-dev\AIGCMediaDesktop\docs\ARCHITECTURE.md'

with open(path, 'rb') as f:
    raw = f.read()

print(f"Before fix: First 3 bytes = {raw[:3].hex().upper()}")
print(f"  BOM present: {raw[:3] == b'\\xef\\xbb\\xbf'}")

# 修复 BOM
if raw[:3] == b'\xef\xbb\xbf':
    raw = raw[3:]
    with open(path, 'wb') as f:
        f.write(raw)
    print(f"  -> BOM removed, {len(raw)} bytes written")
else:
    print(f"  -> No BOM, no fix needed")

# 重新读取验证
with open(path, 'rb') as f:
    raw2 = f.read()
print(f"\nAfter fix: First 3 bytes = {raw2[:3].hex().upper()}")
print(f"  First 30 bytes: {raw2[:30].hex(' ').upper()}")

# 显示关键章节行号
text = raw2.decode('utf-8')
lines = text.splitlines()
print(f"\nTotal lines: {len(lines)}")
print("\n=== Key Section Headers ===")
for i, line in enumerate(lines, 1):
    s = line.rstrip()
    if s.startswith('## ') or s.startswith('### 3') or s.startswith('### 4.1'):
        print(f"L{i:4d}: {s[:90]}")
