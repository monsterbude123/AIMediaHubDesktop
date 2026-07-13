#!/usr/bin/env python3
"""最终结构检查"""
import re

for f in ['docs/modules/01-asset-management.md', 'docs/modules/05-shared-module.md']:
    with open(f, 'r', encoding='utf-8') as fh:
        text = fh.read()
    lines = text.splitlines()
    print('=' * 60)
    print(f)
    print('=' * 60)
    print(f'  total_lines: {len(lines)}')
    print(f'  bytes: {len(text.encode("utf-8"))}')
    print(f'  sections:')
    for i, line in enumerate(lines, 1):
        if re.match(r'^#{1,4} ', line):
            indent = '  ' * (len(line) - len(line.lstrip('#')))
            print(f'    L{i:>4} {indent}{line.rstrip()[:80]}')
