#!/usr/bin/env python3
"""24-governance-batch-2 Batch 1: 修剪 00/03/08/15 modules
- 00-plugin-system.md: 367 → ≤300
- 03-task-queue.md: 358 → ≤300
- 08-diagnostic.md: 339 → ≤300
- 15-bottom-panel-problems.md: 360 → ≤300
"""
from pathlib import Path

ROOT = Path(r"d:\workspace\ai-dev\AIGCMediaDesktop")


def trim_file(rel_path, remove_section_titles, max_lines=None):
    """按标题删除指定 section。remove_section_titles 是匹配标题前缀的关键字集合。"""
    p = ROOT / rel_path
    text = p.read_text(encoding="utf-8")
    lines = text.split("\n")
    out = []
    i = 0
    while i < len(lines):
        line = lines[i]
        # 匹配待删除 section
        if line.startswith("## "):
            should_remove = False
            for keyword in remove_section_titles:
                if keyword in line:
                    should_remove = True
                    break
            if should_remove:
                # skip until next ## section
                i += 1
                while i < len(lines) and not lines[i].startswith("## "):
                    i += 1
                continue
        out.append(line)
        i += 1
    new_text = "\n".join(out).rstrip() + "\n"
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(new_text)
    return len(new_text.split("\n"))


def trim_file_lines_around(rel_path, marker_func):
    """根据 marker_func 标记要删除的行的范围。marker_func(line) 返回 True 表示要删除。"""
    p = ROOT / rel_path
    text = p.read_text(encoding="utf-8")
    lines = text.split("\n")
    out = []
    skip_next = 0
    for i, line in enumerate(lines):
        if skip_next > 0:
            skip_next -= 1
            continue
        if marker_func(line, i, lines):
            # skip until next blank line + ## section
            while i < len(lines) and not lines[i].startswith("## "):
                i += 1
            continue
        out.append(line)
    new_text = "\n".join(out).rstrip() + "\n"
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(new_text)
    return len(new_text.split("\n"))


# -----------------------------------------------------------------------------
# 00-plugin-system.md: 367 → ≤300
# 砍 §9 代码实现路径 + §10 Phase 范围
# -----------------------------------------------------------------------------
def trim_00():
    # 二次修剪：删除 §6.3 Error Boundary 代码 + §6.4 速率限制代码
    p = ROOT / "docs/modules/00-plugin-system.md"
    text = p.read_text(encoding="utf-8")
    lines = text.split("\n")
    out = []
    i = 0
    while i < len(lines):
        line = lines[i]
        # 删除 §6.3 Error Boundary 整段（含代码块）
        if line.startswith("### 6.3 "):
            i += 1
            while i < len(lines) and not (lines[i].startswith("### 6.4") or lines[i].startswith("## ")):
                i += 1
            continue
        # 删除 §6.4 API 速率限制
        if line.startswith("### 6.4 "):
            i += 1
            while i < len(lines) and not lines[i].startswith("## "):
                i += 1
            continue
        out.append(line)
        i += 1
    new_text = "\n".join(out).rstrip() + "\n"
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(new_text)
    return len(new_text.split("\n"))


# -----------------------------------------------------------------------------
# 03-task-queue.md: 358 → ≤300
# 砍 §12 Phase 范围 + §变更记录 + §9 任务重试策略
# -----------------------------------------------------------------------------
def trim_03():
    return trim_file(
        "docs/modules/03-task-queue.md",
        remove_section_titles=[
            "9. 任务重试策略",
            "10. 队列防饥饿",
            "12. Phase 范围",
            "变更记录",
        ],
    )


# -----------------------------------------------------------------------------
# 08-diagnostic.md: 339 → ≤300
# 砍 §6 实施产物 + §7 7 维度验收 + §8 9 个 TDD 修复链 + §10 跨 change 联动 + §11 V2 路线图 + §12 相关文件
# -----------------------------------------------------------------------------
def trim_08():
    return trim_file(
        "docs/modules/08-diagnostic.md",
        remove_section_titles=[
            "6. 实施产物",
            "7. 7 维度验收",
            "8. 9 个 TDD 修复链",
            "10. 跨 change 联动",
            "11. V2 路线图",
            "12. 相关文件",
        ],
    )


# -----------------------------------------------------------------------------
# 15-bottom-panel-problems.md: 360 → ≤300
# 砍 §0 设计动机 (drift) + §7 已知 Finding + §8 测试策略 + §10 安全 + §11 关键数据
# -----------------------------------------------------------------------------
def trim_15():
    return trim_file(
        "docs/modules/15-bottom-panel-problems.md",
        remove_section_titles=[
            "0. 设计动机",
            "7. 已知 Finding",
            "8. 测试策略",
            "10. 安全",
            "11. 关键数据",
        ],
    )


if __name__ == "__main__":
    print("Batch 1: 修剪 4 个小幅超限 modules")
    print("-" * 60)

    n = trim_00()
    print(f"  00-plugin-system.md: {n} lines")

    n = trim_03()
    print(f"  03-task-queue.md: {n} lines")

    n = trim_08()
    print(f"  08-diagnostic.md: {n} lines")

    n = trim_15()
    print(f"  15-bottom-panel-problems.md: {n} lines")
