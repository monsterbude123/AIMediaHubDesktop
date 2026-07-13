"""检查 18 archive 实际位置 + 修 08-diagnostic.md L195 路径"""
import os
# 18 archive 位置
for p in ['docs/archive/done/18-diagnostic-issues-api/acceptance-scorecard.md',
          'docs/archive/done/18-diagnostic-issues-api',
          'docs/reports/acceptance-scorecard-2026-07-11-18-diagnostic-issues-api.md']:
    print(f'  {p}: {"EXISTS" if os.path.exists(p) else "NOT EXISTS"}')
