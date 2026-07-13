#!/usr/bin/env python3
"""Preview 09-model-management-design.md headers"""
import sys

path = sys.argv[1] if len(sys.argv) > 1 else 'docs/plans/09-model-management-design.md'

with open(path, 'r', encoding='utf-8') as f:
    text = f.read()

NL = '\n'
for i, line in enumerate(text.split(NL), 1):
    if line.startswith('## ') or line.startswith('### '):
        print(f'{i:5d}: {line[:130]}')
