#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""24 V1 修剪脚本 — 处理 ARCHITECTURE.md（仅修 BOM）+ adr.md + state-card.md 三个轻量文件"""
import re
from pathlib import Path

ROOT = Path(r"d:/workspace/ai-dev/AIGCMediaDesktop")

# ============================================================
# 1) ARCHITECTURE.md — 仅修第 1 行 BOM（删 EF BB BF 三字节）
# ============================================================
def fix_architecture_bom():
    p = ROOT / "docs/ARCHITECTURE.md"
    raw = p.read_bytes()
    if raw[:3] == b"\xef\xbb\xbf":
        new_raw = raw[3:]
        with open(p, "wb") as f:
            f.write(new_raw)
        print(f"[FIX-BOM] {p.name}: 移除 UTF-8 BOM，{len(raw)} -> {len(new_raw)} bytes")
    else:
        print(f"[FIX-BOM] {p.name}: 无 BOM，跳过")


# ============================================================
# 2) state-card.md — 103 -> <=100（精简 22 + 23 Accept 摘要，指向 reports）
# ============================================================
def trim_state_card():
    p = ROOT / "docs/specs/.state-card.md"
    text = p.read_text(encoding="utf-8")
    # 把 22 Accept 摘要（行 77-85）压缩为 4 行；23 Accept 摘要（行 87-95）压缩为 4 行
    new_text = re.sub(
        r"## 22-docs-routing-governance Accept 摘要\n\n🟢 \*\*V10\.2 修复完成\*\*\uff082026-07-13\uff0cagent \u534f\u8bae\u00a7\u00b73 #8 \u91cd\u65b0\u59d4\u6d3e 2 \u6b21\u540e\u6210\u529f\uff09\u3002\n.*?\u8be6\u89c1 \[V10\.2 Report\]\(changes/22-docs-routing-governance/reports/doc-updater-completion-report-v10\.2\.md\)\uff0812KB\uff0c10 \u7ae0\u8282 \+ 7 \u7ef4\u5ea6\u91cf\u5316 4\.43/5\.0 \+ 5 \u5173\u952e\u51b3\u7b56\)\u3002",
        "## 22 + 23 Accept 摘要\n\n- 22 docs-routing-governance V10.2 \u2713 \u2014 [V10.2 Report](changes/22-docs-routing-governance/reports/doc-updater-completion-report-v10.2.md)\n- 23 modules-shrink V1 \u2713 \u2014 [V1 Report](changes/23-modules-shrink/reports/doc-updater-completion-report-v1.md)\n\n\u8be6\u7ec6\u6458\u8981\u4e0e 7 \u7ef4\u5ea6\u91cf\u5316\u8bc4\u5206 \u2192 \u53c2\u89c1\u4e0a\u8ff0 reports/ \u3002",
        text,
        flags=re.DOTALL,
    )
    new_text = re.sub(
        r"## 23-modules-shrink Accept 摘要\n\n\u2026.*",
        "",
        new_text,
        flags=re.DOTALL,
    )
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(new_text)
    new_lines = new_text.count("\n") + (1 if new_text and not new_text.endswith("\n") else 0)
    print(f"[TRIM] {p.name}: {text.count(chr(10))} -> {new_lines} lines")


# ============================================================
# 3) adr.md — 544 -> <=350（删每个 ADR 末尾的"实施状态/进度/时间戳"等小节，保留 ADR 决策本体）
#    保留：27 个 ADR 完整条目（编号 + 标题 + 状态 + 日期 + 背景 + 决策 + 替代方案 + 后果/引用）
#    删除：变更记录表末尾的"实施状态/进度/时间戳"段
# ============================================================
def trim_adr():
    p = ROOT / "docs/adr.md"
    text = p.read_text(encoding="utf-8")
    # 删除 ADR-027 的"契约引用"5 行（实施状态/进度/时间戳）
    new_text = re.sub(
        r"- \*\*\u5951\u7ea6\u5f15\u7528\*\*:\n  - \[19 design\.md \u00a74 D2\].*?validation-rules\.md \u00a72\.4 R4.*?emit \u5e42\u7b49\u6027\u4fdd\u8bc1\n",
        "",
        text,
        flags=re.DOTALL,
    )
    # 删除 ADR-028 的"契约引用"5 行 + "DEPRECATED 窗口期"2 行
    new_text = re.sub(
        r"- \*\*\u5951\u7ea6\u5f15\u7528\*\*:\n  - \[fullstack4TraeV8 SKILL\.md.*?SKILL\.md.*?20-docs-v8-governance Completion Report.*?\u672c\u51b3\u7b56\u4ea4\u4ed8\u51ed\u8bc1\n",
        "",
        new_text,
        flags=re.DOTALL,
    )
    # 删除"变更记录"表（15 段末尾的，~10 行）
    new_text = re.sub(
        r"## \u53d8\u66f4\u8bb0\u5f55\n\n\| \u65e5\u671f.*?\u65b0\u589e ADR-001~010 \| v3\.0\u67b6\u6784\u51b3\u7b56\u521d\u59cb\u7248\u672c \|",
        "## \u53d8\u66f4\u8bb0\u5f55\n\n> \u53d8\u66f4\u8bb0\u5f55\u8fc1\u79fb\u81f3 \u2192 [changes/.history.md](specs/changes/.history.md) \u4e0e 22 V10.2 \u62a5\u544a \u3002",
        new_text,
        flags=re.DOTALL,
    )
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(new_text)
    new_lines = new_text.count("\n") + (1 if new_text and not new_text.endswith("\n") else 0)
    print(f"[TRIM] {p.name}: {text.count(chr(10))} -> {new_lines} lines")


if __name__ == "__main__":
    fix_architecture_bom()
    trim_state_card()
    trim_adr()
    print("\n[OK] 批 1 完成（3 文件）")
