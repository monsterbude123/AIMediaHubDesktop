#!/usr/bin/env python3
"""一次性检查脚本：行数 + BOM + 章节大纲"""
import os
import re

BASE = r'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules'

for fname in ['01-asset-management.md', '05-shared-module.md']:
    path = os.path.join(BASE, fname)
    with open(path, 'rb') as fh:
        head = fh.read(3)
    with open(path, 'r', encoding='utf-8') as fh:
        text = fh.read()
    lines = text.splitlines()
    print('=' * 60)
    print(f'FILE: {fname}')
    print(f'  total_lines: {len(lines)}')
    print(f'  BOM: {head == b"\xef\xbb\xbf"} (head_hex: {head.hex()})')
    print(f'  bytes_total: {len(text.encode("utf-8"))}')
    print(f'  --- 章节大纲 ---')
    for i, line in enumerate(lines, 1):
        if re.match(r'^#{1,4} ', line):
            print(f'  L{i:>4}: {line.rstrip()}')
