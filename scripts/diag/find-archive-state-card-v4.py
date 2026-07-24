#!/usr/bin/env python
"""Find the .state-card.md blob with Phase B content (latest)."""
import subprocess, os

other_dir = '.git/lost-found/other'
print("Scanning ALL .git/lost-found/other/ blobs for 'Phase B 端到端' content...")
print("-" * 70)

candidates = []
for f in os.listdir(other_dir):
    full_path = os.path.join(other_dir, f)
    if not os.path.isfile(full_path):
        continue
    size = os.path.getsize(full_path)
    if 10000 < size < 50000:
        with open(full_path, 'rb') as fp:
            content = fp.read()
        try:
            text = content.decode('utf-8', errors='replace')
        except:
            continue
        if '09-model-management' in text[:500] and 'State Card' in text[:500]:
            has_phase_b = 'Phase B 端到端' in text
            has_phase_c = 'Phase C' in text
            candidates.append((f, size, has_phase_b, has_phase_c, text[:100]))

print(f"Found {len(candidates)} state-card candidates:")
for f, sz, pb, pc, preview in candidates:
    flags = []
    if pb: flags.append('B')
    if pc: flags.append('C')
    flag_str = ','.join(flags) if flags else 'NONE'
    print(f"  {f}  {sz} bytes  Phase={flag_str}  {preview[:80].strip()}")
