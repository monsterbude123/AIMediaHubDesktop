#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""严谨检查 BOM"""
import sys

path = r'd:\workspace\ai-dev\AIGCMediaDesktop\docs\ARCHITECTURE.md'

with open(path, 'rb') as f:
    raw = f.read()

# 正确的字节字面量
BOM = b'\xef\xbb\xbf'  # UTF-8 BOM, 3 bytes

print(f"File size: {len(raw)} bytes")
print(f"First 3 bytes hex: {raw[:3].hex().upper()}")
print(f"BOM present: {raw[:3] == BOM}")
print(f"First 10 bytes raw: {raw[:10]}")
