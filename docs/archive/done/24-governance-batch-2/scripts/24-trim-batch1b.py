#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""24 V1 修剪 — state-card.md + adr.md（用直接重写策略，删目标小节）"""
from pathlib import Path

ROOT = Path(r"d:/workspace/ai-dev/AIGCMediaDesktop")


def trim_state_card():
    p = ROOT / "docs/specs/.state-card.md"
    text = p.read_text(encoding="utf-8")
    lines = text.split("\n")
    # 找出"## 22-docs-routing-governance Accept 摘要"和"## 23-modules-shrink Accept 摘要"两段，将它们合并精简
    out = []
    skip_until = None
    in_22_or_23 = False
    for i, line in enumerate(lines):
        if line.startswith("## 22-docs-routing-governance Accept 摘要"):
            # 输出精简版
            out.append("## 22 + 23 Accept 摘要")
            out.append("")
            out.append("- 22 docs-routing-governance V10.2 ✓ — [V10.2 Report](changes/22-docs-routing-governance/reports/doc-updater-completion-report-v10.2.md)")
            out.append("- 23 modules-shrink V1 ✓ — [V1 Report](changes/23-modules-shrink/reports/doc-updater-completion-report-v1.md)")
            out.append("")
            out.append("详细摘要与 7 维度量化评分 → 参见上述 reports/ 与 changes/.history.md。")
            # 跳到 23 Accept 摘要结束
            in_22_or_23 = True
            continue
        if in_22_or_23:
            if line.startswith("## 23-modules-shrink Accept 摘要"):
                continue
            if line.startswith("## ") and "Accept 摘要" not in line and "22-docs" not in line and "23-modules" not in line:
                in_22_or_23 = False
                out.append(line)
                continue
            # 跳过 22 Accept 摘要内部的所有行
            continue
        out.append(line)
    new_text = "\n".join(out)
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(new_text)
    new_lines = new_text.count("\n") + (1 if new_text and not new_text.endswith("\n") else 0)
    print(f"[TRIM] {p.name}: {len(lines)-1} -> {new_lines} lines")


def trim_adr():
    p = ROOT / "docs/adr.md"
    text = p.read_text(encoding="utf-8")
    lines = text.split("\n")
    out = []
    skip_until = None
    in_change_log = False
    i = 0
    while i < len(lines):
        line = lines[i]
        # ADR-027 后的"契约引用" 5 行（"  - [19 design.md §4 D2]..." 开始到  "  - [19 validation-rules.md §2.4 R4]..." 结束）
        if line == "- **契约引用**:" and i + 1 < len(lines) and "fullstack" not in lines[i+1] and "[19" in lines[i+1]:
            # 跳到下一段标题
            i += 1
            while i < len(lines) and lines[i].startswith("  - [19"):
                i += 1
            continue
        # ADR-028 后的"契约引用" 5 行（"  - [fullstack4TraeV8 SKILL.md..." 开始到 "[20-docs-v8-governance Completion Report]..." 结束）
        if line == "- **契约引用**:" and i + 1 < len(lines) and "fullstack4TraeV8" in lines[i+1]:
            i += 1
            while i < len(lines) and lines[i].startswith("  - [fullstack") or (i < len(lines) and lines[i].startswith("  - [20")):
                i += 1
            continue
        # "变更记录" 段（标题 + 表格）→ 精简
        if line == "## 变更记录":
            out.append("## 变更记录")
            out.append("")
            out.append("> 变更记录迁移至 → [changes/.history.md](specs/changes/.history.md) 与 22 V10.2 报告。")
            i += 1
            # 跳过整个表格
            while i < len(lines) and (lines[i].startswith("|") or lines[i].strip() == ""):
                i += 1
            continue
        out.append(line)
        i += 1
    new_text = "\n".join(out)
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(new_text)
    new_lines = new_text.count("\n") + (1 if new_text and not new_text.endswith("\n") else 0)
    print(f"[TRIM] {p.name}: {len(lines)-1} -> {new_lines} lines")


if __name__ == "__main__":
    trim_state_card()
    trim_adr()
    print("\n[OK] 批 1 重做完成")
