#!/usr/bin/env python
"""Search git reflog and all objects for the archive 09 .state-card.md."""
import subprocess

# Get all blobs (reachable + unreachable)
result = subprocess.run(['git', 'rev-list', '--all', '--objects', '--unreachable'], capture_output=True, text=True)
all_objects = result.stdout.strip().split('\n')

# Get all reflog entries
reflog_result = subprocess.run(['git', 'reflog', '--all'], capture_output=True, text=True)
print("=== Reflog (last 20) ===")
for line in reflog_result.stdout.strip().split('\n')[:20]:
    print(line)
print()

# Filter blobs that might be .state-card.md (by checking content)
print("=== Searching all blobs for '09-model-management — State Card' header ===")
found = []
for obj in all_objects:
    parts = obj.strip().split()
    if len(parts) < 2:
        continue
    sha = parts[0]
    path = ' '.join(parts[1:])
    if not path:
        # Unreachable blob, just SHA
        cat = subprocess.run(['git', 'cat-file', '-t', sha], capture_output=True, text=True)
        if cat.stdout.strip() != 'blob':
            continue
        size = subprocess.run(['git', 'cat-file', '-s', sha], capture_output=True, text=True)
        try:
            sz = int(size.stdout.strip())
        except:
            continue
        if 10000 < sz < 25000:
            content = subprocess.run(['git', 'cat-file', '-p', sha], capture_output=True, text=True)
            if '09-model-management' in content.stdout[:500] and 'State Card' in content.stdout[:500]:
                found.append((sha, sz, 'unreachable'))
    elif '.state-card.md' in path and '09-model-management' in path:
        size = subprocess.run(['git', 'cat-file', '-s', sha], capture_output=True, text=True)
        try:
            sz = int(size.stdout.strip())
        except:
            continue
        found.append((sha, sz, path))

print(f"Found {len(found)} candidates:")
for sha, sz, path in found:
    print(f"  {sha}  {sz} bytes  {path}")
