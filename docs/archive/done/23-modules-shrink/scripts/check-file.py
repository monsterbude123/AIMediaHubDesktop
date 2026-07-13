#!/usr/bin/env python3
"""检查单文件行数和 BOM"""
import sys
import os

path = sys.argv[1] if len(sys.argv) > 1 else None
if not path or not os.path.exists(path):
    print(f"Usage: {sys.argv[0]} <file>")
    sys.exit(1)

with open(path, 'rb') as f:
    data = f.read(3)
bom = (data == b'\xef\xbb\xbf')

with open(path, 'r', encoding='utf-8') as f:
    text = f.read()
lines = text.count(chr(10)) + 1 if text else 0

print(f"Lines: {lines}")
print(f"BOM: {'YES' if bom else 'NO'}")
