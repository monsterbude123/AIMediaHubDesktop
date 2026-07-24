"""verify-bd2-d-models-scan.py - 验证 D:\models 真实扫描结果"""
import sqlite3
import os

db = r"D:\workspace\ai-dev\AIGCMediaDesktop\src-tauri\app_data.db"
conn = sqlite3.connect(db)
cur = conn.cursor()

# 模型总数
cur.execute("SELECT COUNT(*) FROM models")
total = cur.fetchone()[0]
print(f"models count: {total}")

# BLAKE3 长度分布
cur.execute("SELECT LENGTH(blake3_hash), COUNT(*) FROM models WHERE hash_algorithm='blake3' GROUP BY LENGTH(blake3_hash)")
print("blake3_hash length distribution:")
for row in cur.fetchall():
    print(f"  len={row[0]}: count={row[1]}")

# 真实 hash 前 20 字符
cur.execute("SELECT name, SUBSTR(blake3_hash, 1, 20) || '...' || SUBSTR(blake3_hash, -8), file_size, lifecycle_state FROM models ORDER BY id")
print("\nmodels samples:")
for row in cur.fetchall():
    print(f"  [{row[0]}] hash={row[1]} size={row[2]} state={row[3]}")

# scan_history 状态
cur.execute("SELECT scan_id, root_path, status, models_found, models_added, models_updated, models_removed, duration_sec, completed_at FROM scan_history")
print("\nscan_history:")
for row in cur.fetchall():
    print(f"  scan_id={row[0]} root={row[1]} status={row[2]} found={row[3]} added={row[4]} updated={row[5]} removed={row[6]} dur={row[7]} completed_at={row[8]}")

# 检查 sha256_hash 必须 NULL (I1 互斥)
cur.execute("SELECT COUNT(*) FROM models WHERE hash_algorithm='blake3' AND sha256_hash IS NOT NULL")
sha_nonnull = cur.fetchone()[0]
print(f"\nI1 violation (blake3+sha256 both non-null): {sha_nonnull}")

# 验证: 等扫描完成后状态
conn.close()
