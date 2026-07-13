#!/usr/bin/env python3
"""24-governance-batch-2 Batch 2 第三次: 强力修剪"""
from pathlib import Path

ROOT = Path(r"d:\workspace\ai-dev\AIGCMediaDesktop")


def remove_orphaned_g0_to_g7():
    """直接删除 ### G0 到 ## 四 之间的所有内容（orphaned G0-G7 子章节）"""
    p = ROOT / "docs/test-plan/README.md"
    text = p.read_text(encoding="utf-8")
    lines = text.split("\n")
    out = []
    i = 0
    in_g_section = False
    while i < len(lines):
        line = lines[i]
        if line.startswith("### G0:") or line.startswith("### G1:") or line.startswith("### G2:") or \
           line.startswith("### G3:") or line.startswith("### G4:") or line.startswith("### G5:") or \
           line.startswith("### G6:") or line.startswith("### G7:"):
            in_g_section = True
        if in_g_section:
            # skip until next ## (top-level)
            if line.startswith("## "):
                in_g_section = False
                out.append(line)
                i += 1
                continue
            i += 1
            continue
        out.append(line)
        i += 1
    new_text = "\n".join(out).rstrip() + "\n"
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(new_text)
    return len(new_text.split("\n"))


def remove_module_integration_4_6():
    """删除 module-integration.md 的 ### 4.6 职责划分（### 级别，不是 ##）"""
    p = ROOT / "docs/standards/module-integration.md"
    text = p.read_text(encoding="utf-8")
    lines = text.split("\n")
    out = []
    i = 0
    while i < len(lines):
        line = lines[i]
        # 删除 ### 4.6 职责划分（铁律）
        if line.startswith("### 4.6 职责划分"):
            i += 1
            while i < len(lines) and not lines[i].startswith("### ") and not lines[i].startswith("## "):
                i += 1
            continue
        # 删除 ### 4.2 注册 API (table)
        if line.startswith("### 4.2 注册 API"):
            i += 1
            while i < len(lines) and not lines[i].startswith("### ") and not lines[i].startswith("## "):
                i += 1
            continue
        # 删除 ### 4.3 注册步骤 (steps)
        if line.startswith("### 4.3 注册步骤"):
            i += 1
            while i < len(lines) and not lines[i].startswith("### ") and not lines[i].startswith("## "):
                i += 1
            continue
        # 删除 ### 4.1 类型定义 (代码)
        if line.startswith("### 4.1 类型定义"):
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


def trim_pitfalls_more():
    """进一步压缩 pitfalls.md §2-§5"""
    p = ROOT / "docs/test-plan/pitfalls.md"
    text = p.read_text(encoding="utf-8")
    lines = text.split("\n")
    out = []
    i = 0
    while i < len(lines):
        line = lines[i]
        # 删除 §2.2 Mock 库陷阱 (150 行)
        if line.startswith("### 2.2 Mock 库选择与常见陷阱"):
            i += 1
            while i < len(lines) and not lines[i].startswith("### ") and not lines[i].startswith("## "):
                i += 1
            continue
        # 删除 §2.4 Test Fixture 目录管理 (60 行)
        if line.startswith("### 2.4 Test Fixture 目录管理"):
            i += 1
            while i < len(lines) and not lines[i].startswith("### ") and not lines[i].startswith("## "):
                i += 1
            continue
        # 删除 §3.1 jsdom 详细 mock 代码 (60 行)
        if line.startswith("### 3.1 jsdom 不支持的特性"):
            i += 1
            while i < len(lines) and not lines[i].startswith("### ") and not lines[i].startswith("## "):
                i += 1
            continue
        # 删除 §3.4 Mock Tauri (80 行)
        if line.startswith("### 3.4 Mock Tauri"):
            i += 1
            while i < len(lines) and not lines[i].startswith("### ") and not lines[i].startswith("## "):
                i += 1
            continue
        # 删除 §4.1 Tauri WebView (40 行)
        if line.startswith("### 4.1 Playwright 与 Tauri"):
            i += 1
            while i < len(lines) and not lines[i].startswith("### ") and not lines[i].startswith("## "):
                i += 1
            continue
        # 删除 §5.1 骨架 vs 实现 (30 行)
        if line.startswith("### 5.1 骨架 vs 实现的分界线"):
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
    print("Batch 2 (三次): 强力修剪")
    print("-" * 60)

    n = remove_orphaned_g0_to_g7()
    print(f"  test-plan/README.md: {n} lines")

    n = remove_module_integration_4_6()
    print(f"  module-integration.md: {n} lines")

    n = trim_pitfalls_more()
    print(f"  pitfalls.md: {n} lines")
