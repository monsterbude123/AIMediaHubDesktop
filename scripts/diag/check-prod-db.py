"""诊断:查询生产 DB 当前状态 (Phase B Step 1 实施证据)"""
import sqlite3
import os
import time

db = r'D:\workspace\ai-dev\AIGCMediaDesktop\src-tauri\app_data.db'
print('=== DB 文件信息 ===')
st = os.stat(db)
print(f'  size      = {st.st_size:,} bytes')
print(f'  mtime     = {time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(st.st_mtime))}')
print(f'  abs_path  = {db}')
print()

con = sqlite3.connect(db)
cur = con.cursor()

print('=== 所有表 ===')
for row in cur.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"):
    print(f'  {row[0]}')
print()

print('=== 关键表行数 ===')
for tbl in ['models', 'scan_history', 'storage_mounts', 'model_tags', 'tags', 'tag_categories', 'mount_scan_paths', 'plugins', 'pool_configs', 'asset_tags']:
    try:
        n = cur.execute(f'SELECT COUNT(*) FROM {tbl}').fetchone()[0]
        print(f'  {tbl:25s} = {n}')
    except Exception as e:
        print(f'  {tbl:25s} = ERR ({e})')
print()

print('=== models 表样例 (前 3 条) ===')
try:
    for row in cur.execute('SELECT id, name, file_path, file_size, hash_algorithm, substr(blake3_hash,1,12), lifecycle_state FROM models LIMIT 3'):
        print(f'  {row}')
except Exception as e:
    print(f'  ERR: {e}')
print()

print('=== scan_history 表样例 (后 3 条) ===')
try:
    for row in cur.execute('SELECT scan_id, root_path, status, models_found, models_added, completed_at FROM scan_history ORDER BY id DESC LIMIT 3'):
        print(f'  {row}')
except Exception as e:
    print(f'  ERR: {e}')
print()

print('=== storage_mounts 表全部 ===')
try:
    for row in cur.execute('SELECT id, name, base_path, is_default, enabled FROM storage_mounts'):
        print(f'  {row}')
except Exception as e:
    print(f'  ERR: {e}')
print()

print('=== 全部 models 文件名 (前 30) ===')
try:
    rows = cur.execute('SELECT name FROM models ORDER BY id').fetchall()
    for r in rows[:30]:
        print(f'  {r[0]}')
    print(f'  total = {len(rows)}')
except Exception as e:
    print(f'  ERR: {e}')

con.close()
