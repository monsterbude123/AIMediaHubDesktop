#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
V10.2 批量修剪 ARCHITECTURE.md

输入: V10.2 部分修剪后 (1148 行)
修剪: §1.1 / §3.0 / §3.0a / §3.0b / §3.0c 5 段
输出: 修剪后 ≤ 500 行，UTF-8 no BOM

修剪策略:
- 用字符串定位段标题（# / ## / ### 标题行）
- 段定义: 段标题到下一同级或更高级标题前
- 严格按计划表逐段删除
"""
import re
import sys

PATH = r'd:\workspace\ai-dev\AIGCMediaDesktop\docs\ARCHITECTURE.md'

with open(PATH, 'r', encoding='utf-8') as f:
    text = f.read()

original_len = len(text.splitlines())
print(f"Original lines: {original_len}")

# 5 段待删除的标识（精确匹配标题行）
SECTIONS_TO_DELETE = [
    {
        "name": "§1.1 后端模块实施状态",
        "header": "### 1.1 后端模块实现状态",
    },
    {
        "name": "§3.0 当前实施状态",
        "header": "### 3.0 当前实施状态",
    },
    {
        "name": "§3.0a Workbench",
        "header": "### 3.0a Workbench App Shell",
    },
    {
        "name": "§3.0b AppConfig",
        "header": "### 3.0b AppConfig 中心",
    },
    {
        "name": "§3.0c C14 DnD",
        "header": "### 3.0c C14 DnD 体验",
    },
]

# 对每段，找到标题位置和下一同级标题位置
# 然后删除 [标题行, 下一同级标题行) 之间的内容 + 标题行
# 但保留前后的空行结构

def find_section_span(text, header, level):
    """返回 (start, end) 行索引（0-based）"""
    lines = text.split('\n')
    header_idx = None
    for i, line in enumerate(lines):
        if line.startswith(header):
            header_idx = i
            break
    if header_idx is None:
        return None

    # 找下一同级或更高级标题
    # level: 3 for ### (#### 是更深，不算)
    next_idx = len(lines)
    for i in range(header_idx + 1, len(lines)):
        line = lines[i]
        # 检查是否是同级或更高级标题
        # 标题级别通过 # 数量判断
        m = re.match(r'^(#{1,6})\s', line)
        if m:
            current_level = len(m.group(1))
            if current_level <= level:
                next_idx = i
                break

    return header_idx, next_idx

# 收集所有要删除的 span（从后往前删，避免行号变化）
spans = []
for sec in SECTIONS_TO_DELETE:
    level = sec["header"].count("#")
    span = find_section_span(text, sec["header"], level)
    if span is None:
        print(f"  WARN: {sec['name']} not found")
        continue
    start, end = span
    span_len = end - start
    print(f"  Found {sec['name']}: lines {start+1}-{end} ({span_len} lines)")
    spans.append((start, end, sec["name"]))

# 排序：从后往前删
spans.sort(key=lambda x: x[0], reverse=True)

lines = text.split('\n')
for start, end, name in spans:
    print(f"  Deleting {name} (lines {start+1}-{end}, {end-start} lines)")
    del lines[start:end]

new_text = '\n'.join(lines)

# 检查行数
new_lines = new_text.splitlines()
print(f"\nNew lines: {len(new_lines)} (was {original_len}, removed {original_len - len(new_lines)})")

# 写入（无 BOM 关键：encoding='utf-8' 不带 sig）
with open(PATH, 'w', encoding='utf-8') as f:
    f.write(new_text)

# 验证 BOM
with open(PATH, 'rb') as f:
    raw = f.read()

print(f"\n=== Verification ===")
print(f"File size: {len(raw)} bytes")
print(f"First 3 bytes: {raw[:3].hex().upper()} (BOM: {raw[:3].b == b'\\xef\\xbb\\xbf'})".replace("b'", ""))
# Simpler check
if raw[:3] == b'\xef\xbb\xbf':
    print("  ❌ BOM STILL PRESENT!")
    sys.exit(1)
else:
    print("  ✅ No BOM (UTF-8)")

print(f"First 30 bytes hex: {raw[:30].hex(' ').upper()}")
print(f"Last 30 bytes hex: {raw[-30:].hex(' ').upper()}")

# 显示关键章节确认结构完整
print(f"\n=== Final Section Headers ===")
final_lines = new_text.splitlines()
for i, line in enumerate(final_lines, 1):
    s = line.rstrip()
    if s.startswith('## ') or s.startswith('# '):
        print(f"L{i:4d}: {s[:90]}")
