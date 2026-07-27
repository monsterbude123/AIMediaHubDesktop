"""Spec 格式校验器 — 校验 spec.md 门禁项。

用法:
  python scripts/spec-validate.py <spec_path> --mode full | quick

门禁:
  - Requirements ≥ 2
  - 每个 Requirement ≥ 1 个 Scenario
  - E2E ≥ 3 (full mode)
  - Invariants ≥ 2
  - Acceptance ≥ 3 (full mode)
  - 状态非 Stub
"""

from __future__ import annotations
import re
import sys
from pathlib import Path

def parse_sections(text: str) -> dict:
    """解析 spec.md 主要段落。"""
    sections = {}
    # Requirement blocks
    sections["requirements"] = re.findall(
        r'^###\s+Requirement:\s+(REQ-\d+.+?)(?=\n###\s+Requirement:|\n##\s|\Z)',
        text, re.MULTILINE | re.DOTALL
    )
    # Scenarios
    sections["scenarios"] = re.findall(
        r'^####\s+Scenario:',
        text, re.MULTILINE
    )
    # E2E
    sections["e2e"] = re.findall(
        r'^-\s*\[[ x]\]\s+\*\*Playwright:',
        text, re.MULTILINE
    )
    # Invariants
    sections["invariants"] = re.findall(
        r'^-\s+\*\*INV-',
        text, re.MULTILINE
    )
    # Acceptance
    sections["acceptance"] = re.findall(
        r'^\d+\.\s+\*\*.+?\*\*:',
        text, re.MULTILINE
    )
    # Status
    m = re.search(r'\*\*状态\*\*:\s*(.+)', text)
    sections["status"] = m.group(1).strip() if m else "unknown"
    return sections

def validate(path: Path, mode: str = "full") -> tuple[list[tuple[bool, str]], bool]:
    """返回 (结果列表, 全部通过)."""
    if not path.exists():
        return [((False, f"文件不存在: {path}"))], False

    text = path.read_text(encoding="utf-8")
    s = parse_sections(text)
    results: list[tuple[bool, str]] = []
    all_pass = True

    # 1. Requirements ≥ 2
    n_req = len(s["requirements"])
    ok = n_req >= 2
    results.append((ok, f"Requirements: {n_req}/2 {'✅' if ok else '❌'}"))
    if not ok:
        all_pass = False

    # 2. Each Requirement ≥ 1 Scenario
    req_with_scenarios = 0
    for req_block in s["requirements"]:
        n_sc = len(re.findall(r'^####\s+Scenario:', req_block, re.MULTILINE))
        if n_sc >= 1:
            req_with_scenarios += 1
    ok = req_with_scenarios == n_req
    results.append((ok, f"Requirements with ≥1 Scenario: {req_with_scenarios}/{n_req} {'✅' if ok else '❌'}"))
    if not ok:
        all_pass = False

    # 3. E2E ≥ 3 (full mode)
    n_e2e = len(s["e2e"])
    ok = n_e2e >= 3 if mode == "full" else n_e2e >= 1
    results.append((ok, f"E2E: {n_e2e}/{3} {'✅' if ok else '❌'}"))
    if not ok:
        all_pass = False

    # 4. Invariants ≥ 2
    n_inv = len(s["invariants"])
    ok = n_inv >= 2
    results.append((ok, f"Invariants: {n_inv}/2 {'✅' if ok else '❌'}"))
    if not ok:
        all_pass = False

    # 5. Acceptance ≥ 3 (full mode)
    n_acc = len(s["acceptance"])
    ok = n_acc >= 3 if mode == "full" else n_acc >= 1
    results.append((ok, f"Acceptance: {n_acc}/3 {'✅' if ok else '❌'}"))
    if not ok:
        all_pass = False

    # 6. Status not Stub
    status = s["status"]
    ok = "stub" not in status.lower()
    results.append((ok, f"Status: '{status}' {'✅' if ok else '❌ (含 Stub)'}"))
    if not ok:
        all_pass = False

    # 7. Scenarios total (info only)
    n_sc_all = len(s["scenarios"])
    results.append((True, f"Scenarios total: {n_sc_all} (info)"))

    return results, all_pass

def main():
    if len(sys.argv) < 2:
        print("用法: python scripts/spec-validate.py <spec_path> [--mode full|quick]")
        sys.exit(1)

    path = Path(sys.argv[1])
    mode = "full"
    for i, a in enumerate(sys.argv):
        if a == "--mode" and i + 1 < len(sys.argv):
            mode = sys.argv[i + 1]

    results, all_pass = validate(path, mode)

    print(f"=== spec-validate: {path.name} (mode={mode}) ===")
    for ok, msg in results:
        print(f"  {msg}")
    print()
    if all_pass:
        print("✅ 全部门禁通过")
        return 0
    else:
        print("❌ 存在不通过门禁")
        return 1

if __name__ == "__main__":
    sys.exit(main())
