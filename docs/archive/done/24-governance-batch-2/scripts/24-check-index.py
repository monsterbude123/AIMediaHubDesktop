"""Check the docmap index for 24-governance-batch-2 verification."""
import sqlite3

db = r"d:\workspace\ai-dev\AIGCMediaDesktop\docs\.docmap\docmap.db"
conn = sqlite3.connect(db)
cur = conn.cursor()

# Show tables
cur.execute("SELECT name FROM sqlite_master WHERE type='table'")
tables = [r[0] for r in cur.fetchall()]
print(f"tables: {tables}")

# Show schema for headings
cur.execute("PRAGMA table_info(headings)")
for r in cur.fetchall():
    print(f"  {r}")

# Count 07-comfyui headings
cur.execute("SELECT COUNT(*) FROM headings WHERE file_path LIKE '%07-comfyui%'")
print(f"07-comfyui headings: {cur.fetchone()[0]}")

# Check that 07-comfyui-integration is in the index
cur.execute("SELECT file_path, line, title FROM headings WHERE file_path LIKE '%07-comfyui-integration%' LIMIT 5")
for r in cur.fetchall():
    print(f"  index entry: {r[0]} L{r[1]} - {r[2]}")

# Count files in our target set
targets = [
    "ARCHITECTURE.md",
    "adr.md",
    "specs/.state-card.md",
    "plans/09-model-management-design.md",
    "standards/queue-integration.md",
    "standards/module-integration.md",
    "test-plan/README.md",
    "test-plan/pitfalls.md",
    "test-plan/quality-gating.md",
    "modules/00-plugin-system.md",
    "modules/01-asset-management.md",
    "modules/02-ai-services.md",
    "modules/03-task-queue.md",
    "modules/04-tag-system.md",
    "modules/05-shared-module.md",
    "modules/06-aigc-capabilities.md",
    "modules/07-comfyui-integration.md",
    "modules/08-diagnostic.md",
    "modules/09-model-management.md",
    "modules/10-app-shell.md",
    "modules/15-bottom-panel-problems.md",
    "modules/16-bottom-panel-queue.md",
    "INDEX.md",
]
print()
print("=" * 60)
print("Target file index status:")
for t in targets:
    cur.execute("SELECT COUNT(*) FROM headings WHERE file_path LIKE ?", (f"%{t}",))
    count = cur.fetchone()[0]
    status = "OK" if count > 0 else "MISSING"
    print(f"  {status:8s} {count:4d} headings  {t}")

conn.close()
