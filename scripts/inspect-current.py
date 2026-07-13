#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""显示 ARCHITECTURE.md 当前结构"""
PATH = r'd:\workspace\ai-dev\AIGCMediaDesktop\docs\ARCHITECTURE.md'

with open(PATH, 'r', encoding='utf-8') as f:
    text = f.read()

lines = text.splitlines()
print(f"Total lines: {len(lines)}")
print(f"Total bytes: {len(text.encode('utf-8'))}")
print()
print("=== All Section Headers ===")
for i, line in enumerate(lines, 1):
    s = line.rstrip()
    if s.startswith('#') and not s.startswith('#!'):
        # 标题
        depth = len(s) - len(s.lstrip('#'))
        if s.lstrip('#').startswith(' '):
            indent = '  ' * (depth - 1)
            title = s.lstrip('#').strip()
            if title:
                print(f"L{i:4d}: {indent}## {title[:100]}")
