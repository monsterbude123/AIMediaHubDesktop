import sys, json
d = json.load(sys.stdin)
ms = d['data']['models']
print(f'API total: {d["data"]["total"]}')
print(f'page returned: {len(ms)}')
if ms:
    m = ms[0]
    print(f'sample: id={m["id"]} name={m["name"]} size={m.get("file_size")} state={m["lifecycle_state"]} hash_algo={m["hash_algorithm"]} blake3_len={len(m.get("blake3_hash") or "")}')
