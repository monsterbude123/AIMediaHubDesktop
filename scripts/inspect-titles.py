#!/usr/bin/env python3
"""inspect-titles.py — 查看 10-app-shell spec/validation-rules/design 中 C15/17/18 标题（开发辅助工具）。

> 索引源：`docs/.docmap/docmap.db`（SQLite，`doc-map-manager` 技能产物）。
> 技能入口：`~/.trae-cn/skills/doc-map-manager/`。
"""
import sqlite3
from pathlib import Path

DB = Path('docs/.docmap/docmap.db')

SPEC_TARGETS = [
    ('archive/done/10-app-shell/spec.md', 'spec.md C15 标题', ('C15', '17.', '18.', 'GlobalTabBar', 'FlexContainer', 'leaf', 'Leaf')),
    ('archive/done/10-app-shell/contracts/validation-rules.md', 'validation-rules.md C15 标题', ('C15', 'FlexContainer', 'leafScope', 'LeafScope')),
    ('archive/done/10-app-shell/design.md', 'design.md SplitResizeHandle / C15', ('SplitResizeHandle', 'C15')),
]

LEAF_KEYS = ('leafScope', 'LeafScope', 'leaf', 'Leaf')


def _match(title: str, keys: tuple[str, ...]) -> bool:
    t_low = title.lower()
    for k in keys:
        if k == 'leaf' or k == 'Leaf':
            if k.lower() in t_low:
                return True
        elif k.lower() == 'leafscope':
            if 'leafscope' in t_low:
                return True
        elif k in title:
            return True
    return False


def main() -> None:
    if not DB.exists():
        raise SystemExit(f"[ERROR] SQLite 索引不存在: {DB}（请先 build-index.py 重建）")
    conn = sqlite3.connect(DB)
    for target, header, keys in SPEC_TARGETS:
        print(f"--- {header} ---")
        cur = conn.execute(
            "SELECT line, end_line, title FROM headings "
            "WHERE file_path = ? ORDER BY line",
            (target,),
        )
        rows = cur.fetchall()
        if not rows:
            print(f"  (无内容) {target}")
            continue
        for line, end_line, title in rows:
            if _match(title, keys):
                if end_line:
                    print(f"  L{line}-L{end_line}: {title}")
                else:
                    print(f"  L{line}: {title}")
        print()
    conn.close()


if __name__ == "__main__":
    main()
