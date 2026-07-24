#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Quick DB integrity check + history.md §17 verification."""
import sqlite3, os, re, sys

DB = r'D:\workspace\ai-dev\AIGCMediaDesktop\src-tauri\app_data.db'
HISTORY = r'D:\workspace\ai-dev\AIGCMediaDesktop\docs\specs\changes\.history.md'

print("=" * 60)
print("1. DB 真实数据验证 (D:\\models 端到端)")
print("=" * 60)
conn = sqlite3.connect(DB)
cur = conn.cursor()
print("scan_history schema:")
for row in cur.execute('PRAGMA table_info(scan_history)').fetchall():
    print(f"  {row}")
print()
print("models schema (first 8 cols):")
for row in cur.execute('PRAGMA table_info(models)').fetchall()[:8]:
    print(f"  {row}")
print()
print(f"Total models:        {cur.execute('SELECT COUNT(*) FROM models').fetchone()[0]}")
print(f"With BLAKE3:         {cur.execute('SELECT COUNT(*) FROM models WHERE blake3_hash IS NOT NULL').fetchone()[0]}")
print(f"With model_type:     {cur.execute('SELECT COUNT(*) FROM models WHERE model_type IS NOT NULL').fetchone()[0]}")
print(f"With aux files:      cm_info={cur.execute('SELECT COUNT(*) FROM models WHERE cm_info_path IS NOT NULL').fetchone()[0]}, preview={cur.execute('SELECT COUNT(*) FROM models WHERE preview_image_path IS NOT NULL').fetchone()[0]}, yaml={cur.execute('SELECT COUNT(*) FROM models WHERE yaml_path IS NOT NULL').fetchone()[0]}")
print()
print("By model_type:")
for row in cur.execute('SELECT model_type, COUNT(*) FROM models GROUP BY model_type').fetchall():
    print(f"  {row[0]:<12}|{row[1]}")
print()
print("scan_history (latest 6):")
cols = [d[1] for d in cur.execute('PRAGMA table_info(scan_history)').fetchall()]
print(f"  columns: {cols}")
# Build a safe SELECT with available columns
select_cols = [c for c in ['id', 'scan_id', 'files_found', 'files_added', 'models_added', 'status', 'duration_sec', 'duration_ms', 'started_at', 'created_at'] if c in cols]
print(f"  using cols: {select_cols}")
print(f"  {' | '.join([f'{c:<14}' for c in select_cols])}")
for row in cur.execute(f'SELECT {",".join(select_cols)} FROM scan_history ORDER BY id DESC LIMIT 6').fetchall():
    print(f"  {' | '.join([f'{str(v)[:14]:<14}' for v in row])}")
conn.close()

print()
print("=" * 60)
print("2. .history.md §17 段验证")
print("=" * 60)
with open(HISTORY, 'r', encoding='utf-8') as f:
    content = f.read()
lines = content.splitlines()
print(f"Total lines: {len(lines)}")
sections = re.findall(r'## §[^\n]+', content)
print(f"## § sections: {len(sections)}")
print("Last 8 § sections:")
for s in sections[-8:]:
    print(f"  {s}")

# Find §17 specifically
if '## §17' in content:
    idx = content.index('## §17')
    print(f"\n[OK] §17 found at offset {idx}")
    # Print first 20 lines of §17
    chunk = content[idx:idx+3000]
    chunk_lines = chunk.splitlines()[:25]
    for ln in chunk_lines:
        print(f"  {ln[:120]}")
else:
    print("\n[FAIL] §17 NOT found in .history.md")
    sys.exit(1)
