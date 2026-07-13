#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""24 V1 修剪 — adr.md 第三次修剪：删'替代方案'段（指向 .history.md）"""
from pathlib import Path

ROOT = Path(r"d:/workspace/ai-dev/AIGCMediaDesktop")


def trim_adr_alternatives():
    p = ROOT / "docs/adr.md"
    text = p.read_text(encoding="utf-8")
    lines = text.split("\n")
    out = []
    i = 0
    while i < len(lines):
        line = lines[i]
        if line == "- **替代方案**:":
            # 输出指向 .history.md
            out.append("- **替代方案**: → 详见 [changes/.history.md](specs/changes/.history.md) 与设计讨论")
            i += 1
            # 跳过  - A) / - B) / - C) 列表
            while i < len(lines) and (
                lines[i].startswith("  - A)")
                or lines[i].startswith("  - B)")
                or lines[i].startswith("  - C)")
                or lines[i].startswith("  - D)")
            ):
                i += 1
            continue
        out.append(line)
        i += 1
    new_text = "\n".join(out)
    new_text = new_text.rstrip() + "\n"
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(new_text)
    new_lines = new_text.count("\n")
    print(f"[TRIM] {p.name}: {len(lines)-1} -> {new_lines} lines")


if __name__ == "__main__":
    trim_adr_alternatives()
