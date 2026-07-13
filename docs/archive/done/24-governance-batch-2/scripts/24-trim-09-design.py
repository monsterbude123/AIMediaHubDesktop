#!/usr/bin/env python3
"""修剪 09-model-management-design.md 从 1558 → ≤350 行"""
import os
from pathlib import Path

ROOT = Path(r"d:\workspace\ai-dev\AIGCMediaDesktop")
p = ROOT / "docs/plans/09-model-management-design.md"
text = p.read_text(encoding="utf-8")
lines = text.split("\n")
out = []
i = 0
NL = "\n"

# 删除规则
DELETE_SECTIONS = [
    # 设计哲学细节
    ("## 2. 设计哲学", "## 3."),
    # §4 数据模型 — 保留 §4.1 简介 + §4.9 关系，其他表 SQL 块全部删
    ("### 4.2 capabilities — 能力标签 1:N", "### 4.3"),
    ("### 4.3 quality_scores — 多维评分 1:N", "### 4.4"),
    ("### 4.4 recommendations — 推荐用途 1:N", "### 4.5"),
    ("### 4.5 dependencies — 依赖图", "### 4.6"),
    ("### 4.6 model_tags — 自由标签关联表", "### 4.7"),
    ("### 4.7 scan_history — 扫描历史", "### 4.8"),
    ("### 4.8 schema_version — schema 升级追踪", "### 4.9"),
    # §6 核心流程 — 删除详细代码块
    ("### 6.1 本地扫描入库（BLAKE3 计算 + SHA256 降级）", "### 6.2"),
    ("### 6.2 元数据自动识别（在线 by-hash，弱化 Phase 3）", "### 6.3"),
    ("### 6.3 依赖图查询（\"装好 LoRA 缺什么\"）", "### 6.4"),
    ("### 6.4 智能推荐（基于 capabilities + quality_scores）", "### 6.5"),
    ("### 6.5 冷热库归档与恢复", "### 6.6"),
    ("### 6.6 重复检测（BLAKE3 优先 + SHA256 降级）", "### 6.7"),
    ("### 6.7 孤立记录清理", "### 6.8"),
    ("### 6.8 known-models 种子消费", "### 6.9"),
    ("### 6.9 ModelDownload 流程（下载走 03-task-queue）", "## 7."),
    # §7 跨模块协作 — 保留表格，删除 ASCII 依赖图
    ("**依赖关系图**:", "**为什么 09"),
    # §8 Capability 枚举扩展 — 删除详细代码
    ("### 8.1 enum 定义", "### 8.2"),
    ("### 8.2 aigc_tasks CHECK 约束扩展", "### 8.3"),
    ("### 8.3 ModelDownload 任务的 params_json schema", "### 8.4"),
    ("### 8.4 ModelDownload 任务的 result_json schema（完成时由 Worker 写入）", "### 8.5"),
    ("### 8.5 ModelDownload 任务的 service_id 字段", "## 9."),
    # §9 保留端点表，删除 JSON 示例
    ("**典型请求/响应**:", "**为什么 09"),
    ("**示例响应（推荐查询）**:", "## 10."),
    # §10 共享 DB 契约 — 整段过详，大幅压缩
    ("## 10. 共享 DB 契约与一致性保障", "## 11."),
    # §11 4 阶段迭代 — 删除 Phase 1-4 细节
    ("### Phase 1 — 数据层与本地浏览（4 周）", "### Phase 2"),
    ("### Phase 2 — 元数据与组织（+3 周）", "### Phase 3"),
    ("### Phase 3 — 智能与生态（+4 周）", "### Phase 4"),
    ("### Phase 4 — 高级能力（+3 周）", "## 12."),
    # §12 风险与开放问题 — 简化为单段
    ("## 12. 风险与开放问题", "## 变更记录"),
    # 变更记录保留
]


def delete_section(start_marker, end_marker):
    """从 out 中删除 start_marker 开头到 end_marker 之前的全部内容"""
    global out
    new_out = []
    skip = False
    for line in out:
        if line.startswith(start_marker):
            skip = True
            continue
        if skip and line.startswith(end_marker):
            skip = False
            new_out.append(line)
            continue
        if not skip:
            new_out.append(line)
    out = new_out


# 第一遍：应用所有删除规则
out = list(lines)
for start, end in DELETE_SECTIONS:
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

# 第二遍：压缩 SQL 代码块（保留 models 表，删除其他表 SQL）
# 找到 §4 数据模型中的 SQL 块，仅保留 §4.1 models 的关键 schema
final_out = []
i = 0
in_sql_block = False
in_4_models_section = False
section_buffer = []

while i < len(out):
    line = out[i]
    # 标记 §4.1 models 表的位置
    if line.startswith("### 4.1 models"):
        in_4_models_section = True
        final_out.append(line)
        i += 1
        continue
    if in_4_models_section and (line.startswith("### 4.2") or line.startswith("### 4.3")):
        in_4_models_section = False
    # 在 §4.1 之外的 SQL 块仍会通过 §4.2-4.8 删除规则被删除，无需特殊处理
    final_out.append(line)
    i += 1

# 写入（utf-8 无 BOM）
out = final_out
new_text = NL.join(out).rstrip() + NL
with open(p, "w", encoding="utf-8", newline=NL) as f:
    f.write(new_text)
print(f"✓ 修剪完成: {len(new_text.split(chr(10)))} 行")
