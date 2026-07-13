#!/usr/bin/env python3
"""24-governance-batch-2 Batch 3 (续): 修剪 16-bottom-panel-queue.md
16-bottom-panel-queue.md: 737 → ≤300
砍 §8-§13 实施记录 + Review + Archive Details
"""
from pathlib import Path

ROOT = Path(r"d:\workspace\ai-dev\AIGCMediaDesktop")


def trim_16():
    p = ROOT / "docs/modules/16-bottom-panel-queue.md"
    text = p.read_text(encoding="utf-8")
    lines = text.split("\n")
    out = []
    i = 0
    while i < len(lines):
        line = lines[i]
        # 删除 §0 设计动机
        if line.startswith("## 0. 设计动机"):
            i += 1
            while i < len(lines) and not lines[i].startswith("## "):
                i += 1
            continue
        # 删除 §7 Finding (Reviewer 报告)
        if line.startswith("## 7. 已知 Finding"):
            i += 1
            while i < len(lines):
                i += 1
            continue
        # 删除 §8 测试策略
        if line.startswith("## 8. 测试策略"):
            i += 1
            while i < len(lines) and not lines[i].startswith("## "):
                i += 1
            continue
        # 删除 §9 复用关系
        if line.startswith("## 9. 复用关系"):
            i += 1
            while i < len(lines) and not lines[i].startswith("## "):
                i += 1
            continue
        # 删除 §10 安全
        if line.startswith("## 10. 安全"):
            i += 1
            while i < len(lines) and not lines[i].startswith("## "):
                i += 1
            continue
        # 删除 §11 关键数据
        if line.startswith("## 11. 关键数据"):
            i += 1
            while i < len(lines) and not lines[i].startswith("## "):
                i += 1
            continue
        # 删除 §12 实施状态
        if line.startswith("## 12. 实施状态"):
            i += 1
            while i < len(lines) and not lines[i].startswith("## "):
                i += 1
            continue
        # 删除 §13 Archive Details
        if line.startswith("## 13. Archive Details"):
            i += 1
            while i < len(lines):
                i += 1
            continue
        out.append(line)
        i += 1
    new_text = "\n".join(out).rstrip() + "\n"
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(new_text)
    return len(new_text.split("\n"))


if __name__ == "__main__":
    n = trim_16()
    print(f"16-bottom-panel-queue.md: {n} lines")
