#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""24 V1 修剪 — adr.md 进一步修剪：删每条 ADR 的'后果'段 + 重复行清理"""
import re
from pathlib import Path

ROOT = Path(r"d:/workspace/ai-dev/AIGCMediaDesktop")


def trim_adr_aggressive():
    p = ROOT / "docs/adr.md"
    text = p.read_text(encoding="utf-8")
    lines = text.split("\n")
    out = []
    i = 0
    while i < len(lines):
        line = lines[i]
        # 删"- **后果**:" 段（通常 4-7 行：✅/⚠️ 列表）
        if line == "- **后果**:":
            # 输出"- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md)"
            out.append("- **后果**: → 详见 [changes/.history.md](specs/changes/.history.md) 与实施报告")
            i += 1
            # 跳过所有以 2 空格+✅/⚠️/✅/- 开头或空行
            while i < len(lines) and (
                lines[i].startswith("  - ✅")
                or lines[i].startswith("  - ⚠️")
                or lines[i].startswith("  -")
                or lines[i].strip() == ""
            ):
                # 但 - 单独占一行（如 - **决策**）需要停止
                if lines[i].startswith("  - **") and not (lines[i].startswith("  - ✅") or lines[i].startswith("  - ⚠️")):
                    break
                i += 1
            continue
        # 清理文件末尾的重复"变更记录迁移"行
        if "变更记录迁移至 →" in line and i > 0 and "变更记录迁移至 →" in out[-1]:
            i += 1
            continue
        out.append(line)
        i += 1
    new_text = "\n".join(out)
    # 移除文末多余空行
    new_text = new_text.rstrip() + "\n"
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(new_text)
    new_lines = new_text.count("\n")
    print(f"[TRIM] {p.name}: {len(lines)-1} -> {new_lines} lines")


if __name__ == "__main__":
    trim_adr_aggressive()
    print("\n[OK] adr.md 进一步修剪完成")
