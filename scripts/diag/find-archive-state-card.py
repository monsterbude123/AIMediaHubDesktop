#!/usr/bin/env python
"""Restore the deleted archive .state-card.md from git dangling blobs."""
import subprocess, os

BLOBS = [
    '0a00285e3a51edbeda5d9dca42fecf823c748801',
    '3e2062334dc528ae6c8940339f59e5d200e43709',
    '8da01935f1eb0363a7168e1f9f61ba94a9ad1bc5',
    'c0c05409c44ad65c4d9eb63927f0d024cc5b1b71',
    'd9004333cedb9591f8c3c80e57586e9b78f84da1',
    'ef4087118cffe898558cc2901e2c8ce6f55923d4',
    '21c122830e6637c12e8331ba492be1b6ccef03cc',
    '28a16ef869c734bc5f09f669632509c41ef55ff4',
    '39811888fbdba6a8cb35e1bc51c3de0898ff746d',
    '94a18a5630a3bba33e7994b9911dc0225844da2d',
]

print("Scanning dangling blobs for archive 09 .state-card.md (~14KB)...")
print("-" * 60)
candidates = []
for b in BLOBS:
    result = subprocess.run(['git', 'cat-file', '-s', b], capture_output=True, text=True)
    if result.returncode == 0:
        size = int(result.stdout.strip())
        if 10000 < size < 25000:  # state-card is 14-20KB
            candidates.append((b, size))

candidates.sort(key=lambda x: -x[1])
print(f"Candidates (10-25KB, state-card size range):")
for b, sz in candidates:
    print(f"  {b}  {sz} bytes")

if not candidates:
    print("No suitable blob found.")
    exit(1)

# Show first 200 chars of largest candidate
for b, sz in candidates:
    print(f"\n=== {b} ({sz} bytes) preview ===")
    result = subprocess.run(['git', 'cat-file', '-p', b], capture_output=True, text=True)
    preview = result.stdout[:600]
    print(preview)
    print("..." if len(result.stdout) > 600 else "")
