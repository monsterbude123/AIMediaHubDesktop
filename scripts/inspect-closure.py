#!/usr/bin/env python3
import json
with open('docs/.docindex.json','r',encoding='utf-8') as f:
    idx=json.load(f)
cc=idx['files'].get('specs/changes/10-app-shell/closure-checklist.md')
if cc:
    print('closure-checklist.md titles (P0 + C15):')
    for h in cc.get('headings',[]):
        t=h.get('title','')
        if 'P0-1' in t or 'P0-11' in t or 'P0-12' in t or 'P0-13' in t or 'P0-14' in t or 'C15' in t:
            line = h.get('line',0)
            print(f'  L{line}: {t}')
