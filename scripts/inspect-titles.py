#!/usr/bin/env python3
import json
with open('docs/.docindex.json','r',encoding='utf-8') as f:
    idx=json.load(f)
spec=idx['files']['specs/changes/10-app-shell/spec.md']
print('spec.md C15 titles:')
for h in spec.get('headings',[]):
    t=h.get('title','')
    if 'C15' in t or '17.' in t or '18.' in t or 'GlobalTabBar' in t or 'FlexContainer' in t or 'leafScope' in t.lower() or 'leaf' in t.lower():
        line = h.get('line',0)
        end_line = h.get('end_line',0)
        print(f'  L{line}-L{end_line}: {t}')

print()
print('--- validation-rules.md C15 titles ---')
vr=idx['files']['specs/changes/10-app-shell/contracts/validation-rules.md']
for h in vr.get('headings',[]):
    t=h.get('title','')
    if 'C15' in t or 'FlexContainer' in t or 'leafScope' in t.lower():
        line = h.get('line',0)
        print(f'  L{line}: {t}')

print()
print('--- design.md SplitResizeHandle ---')
ds=idx['files']['specs/changes/10-app-shell/design.md']
for h in ds.get('headings',[]):
    t=h.get('title','')
    if 'SplitResizeHandle' in t or 'C15' in t:
        line = h.get('line',0)
        print(f'  L{line}: {t}')
