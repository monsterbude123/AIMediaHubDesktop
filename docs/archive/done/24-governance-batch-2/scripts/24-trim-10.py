#!/usr/bin/env python3
"""24-governance-batch-2 Batch 3: 修剪 10-app-shell.md
10-app-shell.md: 717 → ≤300
砍 §11-§15 增量批次（C11-C15）+ §4.1/4.2 ASCII + §4.3/4.4 代码
"""
from pathlib import Path

ROOT = Path(r"d:\workspace\ai-dev\AIGCMediaDesktop")


def trim_10_app_shell():
    p = ROOT / "docs/modules/10-app-shell.md"
    text = p.read_text(encoding="utf-8")
    lines = text.split("\n")
    out = []
    i = 0
    while i < len(lines):
        line = lines[i]
        # 删除 §11-§15 整段（C11-C15 增量批次）
        if line.startswith("## §11 ") or line.startswith("## §12 ") or line.startswith("## §13 ") or \
           line.startswith("## §14 ") or line.startswith("## §15 "):
            # 跳过当前标题到下一个 ## 之前
            i += 1
            while i < len(lines) and not lines[i].startswith("## "):
                i += 1
            continue
        # 删除 §4.1 ASCII Workbench 容器架构（22 行 ASCII mockup）
        if line.startswith("### 4.1 Workbench 容器架构"):
            i += 1
            while i < len(lines) and not lines[i].startswith("### ") and not lines[i].startswith("## "):
                i += 1
            continue
        # 删除 §4.2 4 Store 数据流 ASCII (32 行)
        if line.startswith("### 4.2 4 Store 数据流"):
            i += 1
            while i < len(lines) and not lines[i].startswith("### ") and not lines[i].startswith("## "):
                i += 1
            continue
        # 删除 §4.3 TypeScript 代码 (SplitNode 树模型)
        if line.startswith("### 4.3 SplitNode 递归树模型"):
            i += 1
            while i < len(lines) and not lines[i].startswith("### ") and not lines[i].startswith("## "):
                i += 1
            continue
        # 删除 §4.4 TypeScript 代码 (模块注册协议)
        if line.startswith("### 4.4 模块注册协议"):
            i += 1
            while i < len(lines) and not lines[i].startswith("### ") and not lines[i].startswith("## "):
                i += 1
            continue
        out.append(line)
        i += 1
    new_text = "\n".join(out).rstrip() + "\n"
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(new_text)
    return len(new_text.split("\n"))


if __name__ == "__main__":
    n = trim_10_app_shell()
    print(f"10-app-shell.md: {n} lines")
