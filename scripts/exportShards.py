# -*- coding: utf-8 -*-
import json
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SHARD_DIR = os.path.join(ROOT, '.cache', 'shards')
os.makedirs(SHARD_DIR, exist_ok=True)

for lvl in ['A1', 'A2', 'B1', 'B2', 'C1']:
    with open(os.path.join(ROOT, 'assets', 'data', f'{lvl}.json'), 'r', encoding='utf-8') as f:
        data = json.load(f)
    words = data['words']
    for part in (1, 2):
        ch_start = 1 if part == 1 else 31
        ch_end = 30 if part == 1 else 60
        lines = [f'# LEVEL {lvl} PART {part} (Chapters {ch_start}-{ch_end})']
        for ch in range(ch_start, ch_end + 1):
            idx0 = (ch - 1) * 15
            ch_words = words[idx0:idx0 + 15]
            lines.append(f'\n## Chapter {ch}')
            for w in ch_words:
                lines.append(f"{w['id']} | {w['word']} | {w.get('pos', 'noun')} | {w['translation']}")
        out_path = os.path.join(SHARD_DIR, f'input_{lvl}_{part}.txt')
        with open(out_path, 'w', encoding='utf-8') as out:
            out.write('\n'.join(lines) + '\n')

print('Exported 10 shard files cleanly.')
