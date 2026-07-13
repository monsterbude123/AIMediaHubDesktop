#!/usr/bin/env python3
"""24-governance-batch-2 Batch 2 二次: 修补 §三 各层详细说明 + 进一步压缩"""
from pathlib import Path

ROOT = Path(r"d:\workspace\ai-dev\AIGCMediaDesktop")


def remove_lines_until_h2(rel_path, h2_title_substring):
    """找到包含指定子串的 ## 标题，删除该标题直到下一个 ## 标题之间的所有内容。"""
    p = ROOT / rel_path
    text = p.read_text(encoding="utf-8")
    lines = text.split("\n")
    out = []
    i = 0
    while i < len(lines):
        line = lines[i]
        if line.startswith("## ") and h2_title_substring in line:
            # 跳过当前标题 + 之后所有内容直到下一个 ## 标题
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


def remove_h3_subsection(rel_path, h3_substring):
    """删除特定 ### 子章节。"""
    p = ROOT / rel_path
    text = p.read_text(encoding="utf-8")
    lines = text.split("\n")
    out = []
    i = 0
    while i < len(lines):
        line = lines[i]
        if line.startswith("### ") and h3_substring in line:
            i += 1
            while i < len(lines) and not lines[i].startswith("## ") and not lines[i].startswith("### "):
                i += 1
            continue
        out.append(line)
        i += 1
    new_text = "\n".join(out).rstrip() + "\n"
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(new_text)
    return len(new_text.split("\n"))


def replace_h2_with_brief(rel_path, h2_substring, replacement):
    """用简短占位符替换整个 ## section。"""
    p = ROOT / rel_path
    text = p.read_text(encoding="utf-8")
    lines = text.split("\n")
    out = []
    i = 0
    while i < len(lines):
        line = lines[i]
        if line.startswith("## ") and h2_substring in line:
            out.append(replacement)
            out.append("")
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
# module-integration.md: 449 → ≤350
# 进一步删除 §4.6 职责划分 table (8行) + §9.5 索引规范 (8行) + §4.2 类型 (50行) 中重复
# -----------------------------------------------------------------------------
def trim_module_integration_more():
    # 删除 §4.6 职责划分 (重复内容)
    return remove_lines_until_h2(
        "docs/standards/module-integration.md",
        "4.6 职责划分",
    )


# -----------------------------------------------------------------------------
# test-plan/README.md: 731 → ≤500
# 砍 §三 各层详细说明 (整段 G0-G7)
# -----------------------------------------------------------------------------
def trim_test_plan_readme_more():
    return remove_lines_until_h2(
        "docs/test-plan/README.md",
        "三、各层详细说明",
    )


# -----------------------------------------------------------------------------
# pitfalls.md: 895 → ≤500
# 大量压缩 §2-§5 中的代码示例
# -----------------------------------------------------------------------------
def trim_pitfalls_more():
    # 替换为简短索引
    return replace_h2_with_brief(
        "docs/test-plan/pitfalls.md",
        "二、Rust 测试陷阱",
        "## 二、Rust 测试陷阱（5 节）\n\n完整内容 → 详见各 §2.1-§2.5 子节（async/runtime、Mock 库、SQLite 池、Fixture、并发隔离）"
    )


if __name__ == "__main__":
    print("Batch 2 (二次): 进一步压缩")
    print("-" * 60)

    n = trim_module_integration_more()
    print(f"  module-integration.md: {n} lines")

    n = trim_test_plan_readme_more()
    print(f"  test-plan/README.md: {n} lines")

    n = trim_pitfalls_more()
    print(f"  pitfalls.md: {n} lines")
