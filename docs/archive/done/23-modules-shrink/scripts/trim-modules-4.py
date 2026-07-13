#!/usr/bin/env python3
"""23-modules-shrink 四次精修: 01-asset 301→≤300, 移除 1 个空行"""
import os

BASE = r'd:\workspace\ai-dev\AIGCMediaDesktop\docs\modules'
TARGET = 300


def safe_read(path):
    with open(path, 'r', encoding='utf-8') as f:
        return f.read()


def safe_write(path, content):
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(content)


def verify_no_bom(path):
    with open(path, 'rb') as f:
        head = f.read(3)
    if head == b'\xef\xbb\xbf':
        raise RuntimeError(f'BOM detected in {path}')
    return head


def count_lines(text):
    if not text:
        return 0
    return text.count('\n') + (0 if text.endswith('\n') else 1)


f1 = os.path.join(BASE, '01-asset-management.md')
c1 = safe_read(f1)
print(f'01 起始行数: {count_lines(c1)}')

# 移除 1 个空行: §12.3 末尾 `> **注**` 与 §12.4 之间
# 找到 '原型文件路径通过 doc-map-manager 索引 `02-asset-management prototypes` 间接查询。\n\n### 12.4 关联 spec'
# 替换为不带空行
old2 = '原型文件路径通过 doc-map-manager 索引 `02-asset-management prototypes` 间接查询。\n\n### 12.4 关联 spec'
new2 = '原型文件路径通过 doc-map-manager 索引 `02-asset-management prototypes` 间接查询。\n### 12.4 关联 spec'
assert old2 in c1, 'old2 not found'
c1 = c1.replace(old2, new2)
print(f'  移除空行: {count_lines(c1)} 行')

safe_write(f1, c1)
verify_no_bom(f1)
final_lines = count_lines(c1)
print(f'01 最终行数: {final_lines}')
assert final_lines <= TARGET, f'01-asset: {final_lines} > {TARGET}'
print('✅ 01-asset 四次精修完成')
