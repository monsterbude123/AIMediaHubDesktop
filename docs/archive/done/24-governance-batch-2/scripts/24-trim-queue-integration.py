#!/usr/bin/env python3
"""修剪 queue-integration.md 从 1160 → ≤500 行"""
import os
from pathlib import Path

ROOT = Path(r"d:\workspace\ai-dev\AIGCMediaDesktop")
p = ROOT / "docs/standards/queue-integration.md"
text = p.read_text(encoding="utf-8")
lines = text.split("\n")
NL = "\n"

# 删除规则（从 start 到 end 标记之前全部删除）
DELETE_RULES = [
    # §1 简化为 1.1-1.5 + 删除 1.6 复用基线
    ("### 1.6 复用基线（从 16 沉淀）", "## §2"),
    # §2 数据模型：删除详细代码块（保留各小节核心表）
    ("### 2.3 TaskStatus 联合类型（5 状态 + 2 边界态）", "### 2.4"),
    ("### 2.4 4 Kind 差异化 Payload（discriminated union）", "### 2.5"),
    ("### 2.5 17 actions 跨 module 适配", "### 2.6"),
    # §3 状态机：保留 3.1 语义 + 3.2 转换矩阵；删除代码
    ("### 3.3 canTransition 守卫实现", "### 3.4"),
    ("### 3.4 守卫失败行为", "### 3.5"),
    ("### 3.5 跨 module 状态机一致性", "## §4"),
    # §4 SSE 事件：保留 4.1-4.3 概述；删除详细 payload
    ("### 4.4 事件 Payload 模板", "### 4.5"),
    ("### 4.5 监听生命周期", "## §5"),
    # §5 UI 组件：删除详细代码（保留表格）
    ("### 5.1 TaskPlatformView 组件结构", "### 5.2"),
    ("### 5.3 5 状态派生（per-module × 4 + 整体 × 4 = 6 状态实际为 4 状态互斥）", "### 5.4"),
    ("### 5.5 5 emoji 映射（UI 组件消费）", "### 5.6"),
    ("### 5.6 module tag 图标", "### 5.7"),
    # §6 接入示例：大幅压缩
    ("### 6.1 09 模型下载接入", "### 6.2"),
    ("### 6.2 18 诊断采集接入", "### 6.3"),
    ("### 6.3 接入迁移报告路径", "## §7"),
    # §8 简化为单段
    ("### 8.2 后续演进（V2 立项参考）", "### 8.3"),
    ("### 8.3 接入标准引用路径", "## §9"),
]

# 第一遍：删除指定段
out = list(lines)
for start, end in DELETE_RULES:
    new_out = []
    skip = False
    for line in out:
        if not skip and line.startswith(start):
            skip = True
            continue
        if skip and line.startswith(end):
            skip = False
            new_out.append(line)
            continue
        if not skip:
            new_out.append(line)
    out = new_out

# 第二遍：压缩剩余的代码块
# 删除单行实现细节（被包在 ``` 块中的）— 保留 §3.1/3.2 表格
final_out = []
i = 0
in_code_block = False
code_block_buffer = []

while i < len(out):
    line = out[i]
    if line.startswith("```"):
        in_code_block = not in_code_block
        code_block_buffer = []
        if not in_code_block:
            # 检查代码块紧邻的标题和上下文
            # 决定是否跳过此代码块
            # 规则：若代码块在前一个 ### 子节中且包含类型定义，跳过
            # 为简化，统一删除所有未在保留节中的代码块
            pass
        i += 1
        continue
    if in_code_block:
        # 跳过代码块内容
        i += 1
        continue
    final_out.append(line)
    i += 1

# 第三遍：删除空行（连续空行压缩为单空行）
result = []
prev_empty = False
for line in final_out:
    if line == "":
        if prev_empty:
            continue
        prev_empty = True
        result.append(line)
    else:
        prev_empty = False
        result.append(line)

# 写入
out = result
new_text = NL.join(out).rstrip() + NL
with open(p, "w", encoding="utf-8", newline=NL) as f:
    f.write(new_text)
print(f"✓ 修剪完成: {len(new_text.split(chr(10)))} 行")
