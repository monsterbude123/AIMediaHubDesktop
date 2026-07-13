"""24 V1 最终修复：
1. ARCHITECTURE.md 去 BOM
2. adr.md 修 19 路径（archive 在 docs/archive/done/，不在工程根 archive/done/）
"""
import os

# 1. ARCHITECTURE.md 去 BOM
p = 'docs/ARCHITECTURE.md'
data = open(p, 'rb').read()
if data[:3] == b'\xef\xbb\xbf':
    data = data[3:]
    open(p, 'wb').write(data)
    print(f'  {p}: BOM removed, {len(data)} bytes')
else:
    print(f'  {p}: no BOM')

# 2. adr.md 修 19 路径
p = 'docs/adr.md'
text = open(p, 'r', encoding='utf-8').read()
# 把 ../archive/done/19-source-health-monitor/ 改为 archive/done/19-source-health-monitor/（adr.md 在 docs/ 下，archive 在 docs/archive/）
old = '../archive/done/19-source-health-monitor/'
new = 'archive/done/19-source-health-monitor/'
if old in text:
    text = text.replace(old, new)
    open(p, 'w', encoding='utf-8').write(text)
    print(f'  {p}: 19 路径 {old!r} -> {new!r}')
else:
    print(f'  {p}: 19 路径已是 {new!r} 或不匹配')

# 3. 验证 BOM 全部干净
print()
print('=== 最终 BOM 检查 ===')
for f in ['docs/ARCHITECTURE.md', 'docs/adr.md', 'docs/specs/.state-card.md',
          'docs/modules/00-plugin-system.md', 'docs/modules/16-bottom-panel-queue.md']:
    head = open(f, 'rb').read(3)
    bom = '❌ BOM' if head == b'\xef\xbb\xbf' else '✅'
    n = open(f, 'r', encoding='utf-8').read().count('\n') + 1
    print(f'  {bom:5s} {n:5d}  {f}')
