#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import sys

path = r'd:\workspace\ai-dev\AIGCMediaDesktop\docs\ARCHITECTURE.md'

with open(path, 'rb') as f:
    raw = f.read()

print(f"Total bytes: {len(raw)}")
print(f"First 3 bytes: {raw[:3].hex().upper()} (BOM check: {raw[:3] == b'\\xef\\xbb\\xbf'})")
print(f"First 30 bytes hex: {raw[:30].hex(' ').upper()}")

# Count lines
with open(path, 'r', encoding='utf-8') as f:
    lines = f.readlines()
print(f"Total lines: {len(lines)}")

# Scan for all section headers
print("\n=== Section Headers ===")
for i, line in enumerate(lines, 1):
    s = line.rstrip()
    # Match markdown headers
    if s.startswith('##') or s.startswith('# '):
        print(f"L{i:4d}: {s[:100]}")
