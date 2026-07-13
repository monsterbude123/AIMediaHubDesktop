#!/usr/bin/env python3
"""24-governance-batch-2 Batch 2: 修剪 module-integration + test-plan/README + pitfalls
- module-integration.md: 585 → ≤350
- test-plan/README.md: 779 → ≤500
- pitfalls.md: 945 → ≤500
"""
from pathlib import Path

ROOT = Path(r"d:\workspace\ai-dev\AIGCMediaDesktop")


def trim_file(rel_path, remove_section_titles):
    """按标题删除指定 section。"""
    p = ROOT / rel_path
    text = p.read_text(encoding="utf-8")
    lines = text.split("\n")
    out = []
    i = 0
    while i < len(lines):
        line = lines[i]
        if line.startswith("## ") or line.startswith("### "):
            should_remove = False
            for keyword in remove_section_titles:
                if keyword in line:
                    should_remove = True
                    break
            if should_remove:
                i += 1
                while i < len(lines) and not (
                    lines[i].startswith("## ") or lines[i].startswith("### ")
                ):
                    i += 1
                continue
        out.append(line)
        i += 1
    new_text = "\n".join(out).rstrip() + "\n"
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(new_text)
    return len(new_text.split("\n"))


# -----------------------------------------------------------------------------
# module-integration.md: 585 → ≤350
# 砍 §4.4 完整示例 + §4.7 验证清单 + §4.8 禁止行为 + §4.9 演进路线 + §6 验证清单 + §9.7/9.8
# -----------------------------------------------------------------------------
def trim_module_integration():
    return trim_file(
        "docs/standards/module-integration.md",
        remove_section_titles=[
            "4.4 完整示例",       # 60 行 AI 服务模块完整示例代码
            "4.7 验证清单",       # 13 行 checklist
            "4.8 禁止行为",       # 5 行 table
            "4.9 演进路线",       # 5 行 table
            "9.7 禁止行为",       # V8 §5 强化 (重复)
            "9.8 验证清单",       # V8 阶段切换 checklist
            "4.5 5 种控件契约",   # 8 行 table (与 §4.6 重复)
        ],
    )


# -----------------------------------------------------------------------------
# test-plan/README.md: 779 → ≤500
# 砍 §5 Mock Provider 模式详解（200 行）+ §7 7 维度验收打分表 + §8 配合
# -----------------------------------------------------------------------------
def trim_test_plan_readme():
    return trim_file(
        "docs/test-plan/README.md",
        remove_section_titles=[
            "五、Mock Provider 模式详解",  # 200 行代码详解
            "七、7 维度验收打分表",        # 重复 quality-gating
            "八、与 quality-gating.md 的配合",  # 重复
            "三、各层详细说明",  # 整段 ~400 行
        ],
    )


# -----------------------------------------------------------------------------
# pitfalls.md: 945 → ≤500
# 砍 §7 快速诊断流程图 + 各 section 的代码示例大量简化
# -----------------------------------------------------------------------------
def trim_pitfalls():
    return trim_file(
        "docs/test-plan/pitfalls.md",
        remove_section_titles=[
            "七、快速诊断流程图",   # ASCII 流程图
            "八、附录: 推荐依赖版本",  # 15 行 table
        ],
    )


if __name__ == "__main__":
    print("Batch 2: 修剪 3 个中等文件")
    print("-" * 60)

    n = trim_module_integration()
    print(f"  module-integration.md: {n} lines")

    n = trim_test_plan_readme()
    print(f"  test-plan/README.md: {n} lines")

    n = trim_pitfalls()
    print(f"  pitfalls.md: {n} lines")
