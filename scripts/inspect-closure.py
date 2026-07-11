#!/usr/bin/env python3
"""inspect-closure.py — 查看 10-app-shell closure-checklist.md 中 P0/C15 标题（开发辅助工具）。

> 索引源：`docs/.docmap/docmap.db`（SQLite，`doc-map-manager` 技能产物）。
> 技能入口：`~/.trae-cn/skills/doc-map-manager/`。
"""
import sqlite3
from pathlib import Path

DB = Path('docs/.docmap/docmap.db')
TARGET = 'archive/done/10-app-shell/closure-checklist.md'
KEYS = ('P0-1', 'P0-11', 'P0-12', 'P0-13', 'P0-14', 'C15')


def main() -> None:
    if not DB.exists():
        raise SystemExit(f"[ERROR] SQLite 索引不存在: {DB}（请先 build-index.py 重建）")
    conn = sqlite3.connect(DB)
    cur = conn.execute(
        "SELECT line, title FROM headings "
        "WHERE file_path = ? ORDER BY line",
        (TARGET,),
    )
    rows = cur.fetchall()
    conn.close()
    if not rows:
        print(f"(无内容) {TARGET}")
        return
    print(f"{TARGET} P0 + C15 标题：")
    for line, title in rows:
        if any(k in title for k in KEYS):
            print(f"  L{line}: {title}")


if __name__ == "__main__":
    main()
