#!/usr/bin/env python
"""Find the .state-card.md blob in .git/lost-found/other/."""
import subprocess, os

other_dir = '.git/lost-found/other'
if not os.path.isdir(other_dir):
    print(f'{other_dir} does not exist')
    exit(1)

print("Scanning .git/lost-found/other/ for '09-model-management — State Card'...")
print("-" * 70)

candidates = []
for f in os.listdir(other_dir):
    full_path = os.path.join(other_dir, f)
    if not os.path.isfile(full_path):
        continue
    size = os.path.getsize(full_path)
    # state-card is ~14-25KB
    if 10000 < size < 30000:
        with open(full_path, 'rb') as fp:
            head = fp.read(500)
        try:
            head_text = head.decode('utf-8', errors='replace')
        except:
            continue
        if '09-model-management' in head_text and 'State Card' in head_text:
            candidates.append((f, size, head_text[:300]))

print(f"Found {len(candidates)} candidates:")
for f, sz, preview in candidates:
    print(f"\n=== {f} ({sz} bytes) ===")
    print(preview)
    print("...")
