#!/usr/bin/env python3
"""更精确的链接验证 — 跳过代码块内的内容"""
import re
import sys
from pathlib import Path

ROOT = Path(r"d:\workspace\ai-dev\AIGCMediaDesktop")

CHECKED = [
    "docs/ARCHITECTURE.md",
    "docs/adr.md",
    "docs/specs/.state-card.md",
    "docs/plans/09-model-management-design.md",
    "docs/standards/queue-integration.md",
    "docs/modules/00-plugin-system.md",
    "docs/modules/01-asset-management.md",
    "docs/modules/02-ai-services.md",
    "docs/modules/03-task-queue.md",
    "docs/modules/04-tag-system.md",
    "docs/modules/05-shared-module.md",
    "docs/modules/06-aigc-capabilities.md",
    "docs/modules/07-comfyui-integration.md",
    "docs/modules/08-diagnostic.md",
    "docs/modules/09-model-management.md",
    "docs/modules/10-app-shell.md",
    "docs/modules/15-bottom-panel-problems.md",
    "docs/modules/16-bottom-panel-queue.md",
    "docs/standards/module-integration.md",
    "docs/test-plan/README.md",
    "docs/test-plan/pitfalls.md",
    "docs/test-plan/quality-gating.md",
    "docs/INDEX.md",
]

def extract_markdown_links(text):
    """从 markdown 中提取真实链接（排除代码块）"""
    # 1. 移除代码块（```...``` 和 `...`）
    code_block_re = re.compile(r'```[\s\S]*?```', re.MULTILINE)
    inline_code_re = re.compile(r'`[^`\n]+`')
    text_no_codeblocks = code_block_re.sub('', text)
    text_no_code = inline_code_re.sub('', text_no_codeblocks)
    # 2. 提取 markdown 链接 [text](path)
    return re.findall(r'\]\(([^)]+\.(?:md|json|sql))\)', text_no_code)

print("=" * 80)
print("精确链接验证（跳过代码块）")
print("=" * 80)

total = 0
broken = 0
for path_str in CHECKED:
    p = ROOT / path_str
    if not p.exists():
        continue
    with open(p, 'r', encoding='utf-8') as f:
        text = f.read()
    refs = extract_markdown_links(text)
    file_broken = []
    for ref in refs:
        if ref.startswith(('http', 'https', '#', 'mailto')):
            continue
        if ref.startswith('/'):
            target = ROOT / ref.lstrip('/')
        else:
            target = (p.parent / ref).resolve()
        total += 1
        if not target.exists():
            if 'archive' in str(target):
                continue
            broken += 1
            file_broken.append(f"{ref} → {target}")

    if file_broken:
        print(f"  ❌ {path_str}: {len(file_broken)} broken")
        for b in file_broken:
            print(f"      {b}")
    else:
        print(f"  ✅ {path_str}: 0 broken ({len(refs)} links)")

print("=" * 80)
print(f"Total: {total} links, {broken} broken")
print("=" * 80)
