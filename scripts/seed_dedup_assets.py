#!/usr/bin/env python3
# scripts/seed_dedup_assets.py
# 25-asset-deduplication T17 — Python sqlite3 helper for E2E seed
#
# Usage:
#   python scripts/seed_dedup_assets.py --db-path app_data.db --json '[{...}, ...]'
#   python scripts/seed_dedup_assets.py --db-path app_data.db --clear
#   python scripts/seed_dedup_assets.py --db-path app_data.db --count-hash h1
#   python scripts/seed_dedup_assets.py --db-path app_data.db --count-all
#
# 设计:
#   - 仅依赖标准库 sqlite3 (Python 3.7+)
#   - 镜像 contract test 的 seed_asset_with_hash (src-tauri/tests/asset_dedup_contract_test.rs:89)
#   - INSERT OR REPLACE 模式 → 幂等
#   - WAL 模式兼容(读取对其他连接立即可见)

import argparse
import json
import sqlite3
import sys
from datetime import datetime, timezone


def get_now() -> str:
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def seed_assets(db_path: str, assets: list) -> list:
    """插入/替换资产,返回 id 列表(按入参顺序)。"""
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    try:
        cur = conn.cursor()
        now = get_now()
        ids = []
        for a in assets:
            file_path = a.get('file_path') or f"/tmp/{a['file_name']}"
            parent_path = a.get('parent_path') or '/tmp'
            file_ext = a.get('file_ext') or _guess_ext(a['file_name'], a['file_type'])
            # INSERT OR REPLACE 模式:用 file_path 作为唯一键(实际 schema 没有 UNIQUE,先尝试)
            # 简化:用 file_path 查重,有则更新,无则插入
            cur.execute(
                "SELECT id FROM assets WHERE file_path = ?",
                (file_path,),
            )
            row = cur.fetchone()
            if row is not None:
                asset_id = row['id']
                cur.execute(
                    """
                    UPDATE assets SET
                        parent_path = ?, file_name = ?, file_size = ?, file_hash = ?,
                        file_type = ?, file_ext = ?, modified_time = ?, last_scanned = ?,
                        is_favorite = ?, mount_id = ?, updated_at = ?
                    WHERE id = ?
                    """,
                    (
                        parent_path,
                        a['file_name'],
                        a['file_size'],
                        a['file_hash'],
                        a['file_type'],
                        file_ext,
                        a['modified_time'],
                        now,
                        False,
                        a['mount_id'],
                        now,
                        asset_id,
                    ),
                )
            else:
                cur.execute(
                    """
                    INSERT INTO assets (
                        file_path, parent_path, file_name, file_size, file_hash,
                        file_type, file_ext, modified_time, last_scanned,
                        is_favorite, mount_id, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        file_path,
                        parent_path,
                        a['file_name'],
                        a['file_size'],
                        a['file_hash'],
                        a['file_type'],
                        file_ext,
                        a['modified_time'],
                        now,
                        False,
                        a['mount_id'],
                        now,
                        now,
                    ),
                )
                asset_id = cur.lastrowid
            ids.append(asset_id)
        conn.commit()
        return ids
    finally:
        conn.close()


def _guess_ext(file_name: str, file_type: str) -> str:
    if '.' in file_name:
        suffix = file_name.rsplit('.', 1)[-1]
        return f'.{suffix}'
    return {
        'image': '.png',
        'video': '.mp4',
        'audio': '.mp3',
        '3d_model': '.glb',
        'text': '.txt',
    }.get(file_type, '.bin')


def clear_all(db_path: str) -> None:
    """删除所有资产(测试隔离用)。"""
    conn = sqlite3.connect(db_path)
    try:
        cur = conn.cursor()
        # 外键开启,确保 aigc_meta 等 CASCADE
        cur.execute("PRAGMA foreign_keys = ON")
        cur.execute("DELETE FROM assets")
        conn.commit()
    finally:
        conn.close()


def count_with_hash(db_path: str, file_hash: str) -> int:
    conn = sqlite3.connect(db_path)
    try:
        cur = conn.cursor()
        cur.execute("SELECT COUNT(*) FROM assets WHERE file_hash = ?", (file_hash,))
        return int(cur.fetchone()[0])
    finally:
        conn.close()


def count_all(db_path: str) -> int:
    conn = sqlite3.connect(db_path)
    try:
        cur = conn.cursor()
        cur.execute("SELECT COUNT(*) FROM assets")
        return int(cur.fetchone()[0])
    finally:
        conn.close()


def main() -> int:
    parser = argparse.ArgumentParser(description='Seed dedup test data via sqlite3')
    parser.add_argument('--db-path', required=True, help='Path to app_data.db')
    parser.add_argument('--json', help='JSON array of asset seed objects')
    parser.add_argument('--clear', action='store_true', help='Delete all assets')
    parser.add_argument('--count-hash', help='Count assets with given file_hash')
    parser.add_argument('--count-all', action='store_true', help='Count all assets')

    args = parser.parse_args()

    try:
        if args.json:
            assets = json.loads(args.json)
            ids = seed_assets(args.db_path, assets)
            print(json.dumps(ids))
            return 0
        if args.clear:
            clear_all(args.db_path)
            print('cleared')
            return 0
        if args.count_hash:
            n = count_with_hash(args.db_path, args.count_hash)
            print(n)
            return 0
        if args.count_all:
            n = count_all(args.db_path)
            print(n)
            return 0
        parser.print_help()
        return 2
    except Exception as e:
        print(f'ERROR: {e}', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
