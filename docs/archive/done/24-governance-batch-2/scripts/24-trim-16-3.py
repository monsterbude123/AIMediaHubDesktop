#!/usr/bin/env python3
"""修剪 16-bottom-panel-queue.md 从 391 → ≤300 行"""
import os
from pathlib import Path

ROOT = Path(r"d:\workspace\ai-dev\AIGCMediaDesktop")
p = ROOT / "docs/modules/16-bottom-panel-queue.md"
text = p.read_text(encoding="utf-8")
lines = text.split("\n")
NL = "\n"

# 删除规则
DELETE_RULES = [
    # §6 错误处理 - 保留表格，删除 handleQueueError 细节
    ("**handleQueueError 归一化**（`src/api-client/queue.ts` L27-41）:", "---"),
    # §7 已知 Finding - 整个 P0/P1/P3 列表
    ("### 7.1 P0 闭环清单（Closure-Define 必填）", "### 7.2"),
    ("### 7.2 P1 可选闭环清单", "### 7.3"),
    ("### 7.3 P3 推迟 Finding", "详见 [closure-checklist.md]"),
]

out = list(lines)
for start, end in DELETE_RULES:
    new_out = []
    skip = False
    for line in out:
        if not skip and line.startswith(start):
            skip = True
            continue
        if skip and (line.startswith(end) or end in line):
            skip = False
            new_out.append(line)
            continue
        if not skip:
            new_out.append(line)
    out = new_out

# 压缩连续空行
result = []
prev_empty = False
for line in out:
    if line == "":
        if prev_empty:
            continue
        prev_empty = True
        result.append(line)
    else:
        prev_empty = False
        result.append(line)

out = result
new_text = NL.join(out).rstrip() + NL
with open(p, "w", encoding="utf-8", newline=NL) as f:
    f.write(new_text)
print(f"✓ 修剪完成: {len(new_text.split(chr(10)))} 行")
