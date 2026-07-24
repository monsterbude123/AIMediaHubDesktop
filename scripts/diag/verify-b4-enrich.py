"""B4 验证:enrich 后字段填充率"""
import sqlite3
from collections import Counter

db = r'D:\workspace\ai-dev\AIGCMediaDesktop\src-tauri\app_data.db'
con = sqlite3.connect(db)
cur = con.cursor()

print('=== models 全部 (id, name, type, family, framework, lifecycle) ===')
rows = cur.execute("SELECT id, name, model_type, model_family, framework, lifecycle_state FROM models ORDER BY id").fetchall()
for r in rows:
    print(f'  id={r[0]:3d} type={r[2] or "NULL":12s} family={r[3] or "NULL":15s} framework={r[4] or "NULL":12s} state={r[5]:10s} | {r[1][:40]}')

print()
print('=== 字段填充统计 ===')
total = len(rows)
type_counter = Counter(r[2] for r in rows)
family_counter = Counter(r[3] for r in rows)
framework_counter = Counter(r[4] for r in rows)

type_filled = sum(1 for r in rows if r[2])
family_filled = sum(1 for r in rows if r[3])
framework_filled = sum(1 for r in rows if r[4])

print(f'  model_type 填充: {type_filled}/{total} = {type_filled/total*100:.1f}%')
for k, v in type_counter.most_common():
    print(f'    {k or "NULL":12s} = {v}')
print(f'  model_family 填充: {family_filled}/{total} = {family_filled/total*100:.1f}%')
for k, v in family_counter.most_common():
    print(f'    {k or "NULL":18s} = {v}')
print(f'  framework 填充: {framework_filled}/{total} = {framework_filled/total*100:.1f}%')
for k, v in framework_counter.most_common():
    print(f'    {k or "NULL":12s} = {v}')

print()
print('=== scan_history (全部) ===')
for r in cur.execute("SELECT scan_id, root_path, status, models_found, models_added, models_updated, duration_sec, completed_at FROM scan_history ORDER BY id").fetchall():
    print(f'  scan_id={r[0]} status={r[2]} found={r[3]} added={r[4]} updated={r[5]} dur={r[6]}s at={r[7]}')

con.close()
