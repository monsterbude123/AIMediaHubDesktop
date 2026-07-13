#!/usr/bin/env python3
"""移除 UTF-8 BOM（EF BB BF）"""
import sys
from pathlib import Path

ROOT = Path(r"d:\workspace\ai-dev\AIGCMediaDesktop")
targets = [
    "docs/ARCHITECTURE.md",
    "docs/adr.md",
    "docs/specs/.state-card.md",
    "docs/plans/09-model-management-design.md",
    "docs/standards/queue-integration.md",
    "docs/standards/module-integration.md",
    "docs/INDEX.md",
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
    "docs/test-plan/README.md",
    "docs/test-plan/pitfalls.md",
    "docs/test-plan/quality-gating.md",
]

for path_str in targets:
    p = ROOT / path_str
    if not p.exists():
        continue
    with open(p, 'rb') as f:
        data = f.read()
    if data[:3] == b'\xef\xbb\xbf':
        # Remove BOM
        new_data = data[3:]
        with open(p, 'wb') as f:
            f.write(new_data)
        print(f"  ✓ BOM removed: {path_str}")
    else:
        print(f"  - no BOM: {path_str}")
