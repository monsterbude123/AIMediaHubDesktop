"""archive 实际位置 + ARCHITECTURE BOM 检查"""
import os
for p in ['archive/done/19-source-health-monitor', 'docs/archive/done/19-source-health-monitor', 'archive/done', 'docs/archive/done']:
    print(f'  {p}: {"EXISTS" if os.path.exists(p) else "NOT EXISTS"}')
print()
data = open('docs/ARCHITECTURE.md', 'rb').read(20)
print(f'ARCHITECTURE.md head: {data[:5].hex()} (BOM={data[:3]==bytes.fromhex("efbbbf")})')
print(f'  first text: {data[:50]!r}')
