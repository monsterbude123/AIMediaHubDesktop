#!/usr/bin/env python3
"""从 docs/.docmap/docmap.db (skill SQLite) 导出 JSON 三件套 + DOCSMAP.md
   与历史 commit 1f92dad / 87eefea 保持格式一致（version 2.1）。
"""
import sqlite3
import json
import re
from datetime import datetime, timezone
from collections import OrderedDict
from pathlib import Path

DB_PATH = 'docs/.docmap/docmap.db'
DOCS_DIR = 'docs'
INDEX_PATH = 'docs/.docindex.json'
MAP_PATH = 'docs/.docmap.json'
DOCSMAP_PATH = 'docs/DOCSMAP.md'

# 简易分词（仅取中英数字，过滤 1 字符噪声）
STOP = set('的 了 是 在 和 与 及 或 a an the of in on at to for with as is are was were be been being')
WORD_RE = re.compile(r'[A-Za-z][A-Za-z0-9_]+|[\u4e00-\u9fa5]{2,}')


def tokenize(text: str) -> list[str]:
    if not text:
        return []
    toks = WORD_RE.findall(text)
    out = []
    for t in toks:
        t_low = t.lower()
        if t_low in STOP:
            continue
        if len(t) < 2:
            continue
        out.append(t_low)
    return out


def get_total_lines(rel_path: str) -> int:
    """从磁盘读取文件的实际行数。"""
    p = Path(DOCS_DIR) / rel_path
    try:
        with open(p, 'r', encoding='utf-8', errors='replace') as f:
            return sum(1 for _ in f)
    except Exception:
        return 0


def extract_section_text(rel_path: str, start_line: int, end_line: int, max_chars: int = 200) -> str:
    """读取文件 [start_line, end_line] 区间的正文摘要。"""
    p = Path(DOCS_DIR) / rel_path
    try:
        with open(p, 'r', encoding='utf-8', errors='replace') as f:
            lines = f.readlines()
        s = max(0, start_line - 1)
        e = min(len(lines), end_line if end_line > 0 else len(lines))
        chunk = lines[s:e]
        # 跳过纯标题/列表/空行
        parts = []
        for ln in chunk:
            t = ln.strip()
            if not t or t.startswith(('#', '---', '===', '```', '>')) or t.startswith(('|', '-', '*', '+')):
                continue
            parts.append(t)
            if len(' '.join(parts)) > max_chars:
                break
        text = ' '.join(parts)
        if len(text) > max_chars:
            text = text[:max_chars - 3] + '...'
        return text
    except Exception:
        return ''


def make_slug(text: str) -> str:
    """把标题转成 GitHub 风格锚点（中文保留，简化为 hex hash 兜底）。"""
    import hashlib
    s = text.strip().lower()
    # 简单策略：保留 ascii/数字/中文，空格转 -
    out = []
    for c in s:
        if c.isalnum() or c in ' -_':
            out.append(c)
    s2 = "".join(out).replace(' ', '-')
    if not s2:
        return hashlib.md5(text.encode("utf-8")).hexdigest()[:8]
    return s2[:80]


def main():
    conn = sqlite3.connect(DB_PATH)
    # files（注意：sqlite 中没有 total_lines 列）
    files_data = OrderedDict()
    cur = conn.execute("SELECT path, source_dir, summary FROM files ORDER BY path")
    file_rows = cur.fetchall()
    # headings
    hcur = conn.execute(
        "SELECT file_path, source_dir, line, end_line, level, title, breadcrumb "
        "FROM headings ORDER BY file_path, line"
    )
    h_by_file = OrderedDict()
    for r in hcur.fetchall():
        fp, sd, line, end_line, level, title, breadcrumb = r
        h_by_file.setdefault(fp, []).append({
            "level": level,
            "title": title,
            "line": line,
            "end_line": end_line,
            "parent_index": -1,
            "breadcrumb": breadcrumb,
        })
    # 计算 parent_index
    for fp, hs in h_by_file.items():
        stack = []
        for i, h in enumerate(hs):
            while stack and hs[stack[-1]]["level"] >= h["level"]:
                stack.pop()
            h["parent_index"] = stack[-1] if stack else -1
            stack.append(i)

    for r in file_rows:
        rel, sd, summary = r
        # rel 形如 "adr.md" 或 "specs/changes/10-app-shell/spec.md"
        full_path = f"docs/{rel}"
        total_lines = get_total_lines(rel)
        headings = h_by_file.get(rel, [])
        files_data[rel] = {
            "path": full_path,
            "total_lines": total_lines,
            "headings": headings,
            "source_dir": sd,
        }

    conn.close()

    # 写 .docindex.json
    idx = {
        "version": "2.1",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "files": files_data,
    }
    with open(INDEX_PATH, "w", encoding="utf-8") as f:
        json.dump(idx, f, ensure_ascii=False, indent=2)
    print(f"[OK] {INDEX_PATH} files={len(files_data)}")

    # 构建 inverted_index + topics + sections
    inverted = OrderedDict()
    topics_per_file = {}
    sections_per_file = {}
    for rel, fd in files_data.items():
        # 收 summary 中的词
        for t in tokenize(fd.get("summary", "")):
            inverted.setdefault(t, []).append({
                "file": rel,
                "line": 1,
                "title": fd["path"],
                "source": "summary",
            })
        # 标题中的词
        topics = set()
        for h in fd.get("headings", []):
            for t in tokenize(h.get("title", "")):
                inverted.setdefault(t, []).append({
                    "file": rel,
                    "line": h["line"],
                    "title": h.get("title", ""),
                    "source": "title",
                })
            for t in tokenize(h.get("title", ""))[:3]:
                topics.add(t)
        topics_per_file[rel] = sorted(topics)[:10]
        sections_per_file[rel] = []
        for h in fd.get("headings", []):
            sec_text = extract_section_text(rel, h["line"], h.get("end_line", 0), max_chars=200)
            sections_per_file[rel].append({
                "line": h["line"],
                "end_line": h.get("end_line", 0),
                "title": h.get("title", ""),
                "summary": sec_text,
                "refs": [],
            })

    # 写 .docmap.json
    map_data = OrderedDict()
    for rel, fd in files_data.items():
        map_data[rel] = {
            "path": fd["path"],
            "summary": fd.get("summary", ""),
            "topics": topics_per_file.get(rel, []),
            "total_lines": fd["total_lines"],
            "heading_count": len(fd.get("headings", [])),
            "sections": sections_per_file.get(rel, []),
        }
    docmap = {
        "version": "2.1",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "files": map_data,
        "inverted_index": inverted,
    }
    with open(MAP_PATH, "w", encoding="utf-8") as f:
        json.dump(docmap, f, ensure_ascii=False, indent=2)
    print(f"[OK] {MAP_PATH} files={len(map_data)} inv_tokens={len(inverted)}")

    # 写 DOCSMAP.md
    now = datetime.now().strftime("%Y-%m-%d %H:%M")
    lines = [
        "# 文档地图 (DOCSMAP)",
        "",
        f"> 自动生成于 {now}  ",
        f"> ⚠️ 此文件由 doc-map-manager 技能 (SQLite) + 导出脚本自动生成，请勿手动编辑。",
        f"> 生成命令: `python scripts/export-docmap-json.py` (从 `.docmap/docmap.db` 导出)",
        "",
        "---",
        "",
        "## 文件总览",
        "",
        "| # | 文件 | 行数 | 标题数 | 摘要 |",
        "|---|------|------|--------|------|",
    ]
    for i, (rel, fd) in enumerate(files_data.items(), 1):
        summary = (fd.get("summary", "") or "").replace("|", "\\|").replace("\n", " ")
        if len(summary) > 80:
            summary = summary[:77] + "..."
        if not summary:
            summary = "(无摘要)"
        title_count = len(fd.get("headings", []))
        lines.append(f"| {i} | [{rel}]({rel}) | {fd['total_lines']} | {title_count} | {summary} |")
    lines.append("")
    lines.append("---")
    lines.append("")
    lines.append("## 文件结构（标题树）")
    lines.append("")
    for i, (rel, fd) in enumerate(files_data.items(), 1):
        lines.append(f"### [{rel}]({rel}) ({fd['total_lines']} lines)")
        lines.append("")
        for h in fd.get("headings", []):
            lvl = h.get("level", 1)
            title = h.get("title", "")
            line = h.get("line", 0)
            end_line = h.get("end_line", 0)
            indent = "  " * (lvl - 1)
            slug = make_slug(title)
            lines.append(f"{indent}- **L{line}-L{end_line}**: [{title}](#{slug})")
        lines.append("")
    lines.append("---")
    lines.append("")
    lines.append("## 主题索引")
    lines.append("")
    lines.append(f"共 {len(inverted)} 个词条:")
    lines.append("")
    sample = sorted(inverted.keys())
    for tok in sample:
        refs = inverted[tok][:5]
        ref_str = ", ".join(f"[{r['file']}]({r['file']})" for r in refs)
        lines.append(f"- **{tok}** → {ref_str}")
    lines.append("")
    with open(DOCSMAP_PATH, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    print(f"[OK] {DOCSMAP_PATH}")


if __name__ == "__main__":
    main()
