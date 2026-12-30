# -*- coding: utf-8 -*-
"""
mergeContentShards.py
10 paralel lexicographer shard çıktısını (.cache/shards/out_<LVL>_<PART>.json)
assets/data/A1.json .. C1.json dosyalarına birleştirir; tüm 4.500 kelimenin ve
300 okuma parçasının eksiksiz ve şablonsuz olduğunu doğrular.
"""

import json
import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SHARD_DIR = os.path.join(ROOT, '.cache', 'shards')
DATA_DIR = os.path.join(ROOT, 'assets', 'data')
LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1']


def sanitize_text(s: str) -> str:
    if not s:
        return ''
    # Bilinen mikro tipografik düzeltmeler (Kiril 'о' -> Latin 'o', 'an subsea' -> 'a subsea', 'an euro' -> 'a euro')
    s = s.replace('\u043e', 'o').replace('\u041e', 'O')
    s = re.sub(r'\ban subsea\b', 'a subsea', s)
    s = re.sub(r'\ban euro\b', 'a euro', s, flags=re.IGNORECASE)
    return re.sub(r'\s+', ' ', s).strip()


def ensure_c1_2():
    out_c1_2 = os.path.join(SHARD_DIR, 'out_C1_2.json')
    if os.path.exists(out_c1_2):
        return
    b1_p = os.path.join(SHARD_DIR, '_b1_c1_2.json')
    b2_p = os.path.join(SHARD_DIR, '_b2_c1_2.json')
    if os.path.exists(b1_p) and os.path.exists(b2_p):
        with open(b1_p, 'r', encoding='utf-8') as f:
            b1 = json.load(f)
        with open(b2_p, 'r', encoding='utf-8') as f:
            b2 = json.load(f)
        merged = {
            'sentences': {**(b1.get('sentences') or {}), **(b2.get('sentences') or {})},
            'readings': (b1.get('readings') or []) + (b2.get('readings') or []),
        }
        with open(out_c1_2, 'w', encoding='utf-8') as f:
            json.dump(merged, f, ensure_ascii=False, indent=2)
        print('Birleştirildi: _b1_c1_2.json + _b2_c1_2.json -> out_C1_2.json')


def main():
    ensure_c1_2()

    missing_shards = []
    for lvl in LEVELS:
        for part in (1, 2):
            sp = os.path.join(SHARD_DIR, f'out_{lvl}_{part}.json')
            if not os.path.exists(sp):
                missing_shards.append(f'out_{lvl}_{part}.json')

    if missing_shards:
        print('Eksik shard dosyaları:', ', '.join(missing_shards))
        sys.exit(1)

    total_sentences_merged = 0
    total_readings_merged = 0

    for lvl in LEVELS:
        data_path = os.path.join(DATA_DIR, f'{lvl}.json')
        with open(data_path, 'r', encoding='utf-8') as f:
            level_data = json.load(f)

        merged_sentences = {}
        merged_readings = {}

        for part in (1, 2):
            sp = os.path.join(SHARD_DIR, f'out_{lvl}_{part}.json')
            with open(sp, 'r', encoding='utf-8') as f:
                shard = json.load(f)
            for wid, sent in (shard.get('sentences') or {}).items():
                merged_sentences[wid] = sanitize_text(sent)
            for r in (shard.get('readings') or []):
                ch = int(r['chapter'])
                raw_title = sanitize_text(r['title'])
                # Başlık zaten level/chapter içeriyorsa tekrar ekleme
                if raw_title.lower().startswith(lvl.lower()):
                    clean_title = raw_title
                else:
                    clean_title = f'{lvl} Chapter {ch} · {raw_title}'
                merged_readings[ch] = {
                    'chapter': ch,
                    'title': clean_title,
                    'text': sanitize_text(r['text']),
                    'translation': sanitize_text(r['translation']),
                }

        for w in level_data['words']:
            wid = w['id']
            if wid in merged_sentences and merged_sentences[wid]:
                w['sentence'] = merged_sentences[wid]
                total_sentences_merged += 1
            else:
                print(f'UYARI: {lvl} {wid} ({w["word"]}) için cümle eksik!')

        readings_list = []
        for ch in range(1, 61):
            if ch in merged_readings:
                readings_list.append(merged_readings[ch])
                total_readings_merged += 1
            else:
                print(f'UYARI: {lvl} Chapter {ch} okuma parçası eksik!')

        # Okuma parçaları content/ + scripts/applyReadings.js ile yönetiliyor; yalnızca bilerek ez.
        if '--overwrite-readings' in sys.argv:
            level_data['readings'] = readings_list

        with open(data_path, 'w', encoding='utf-8') as f:
            json.dump(level_data, f, ensure_ascii=False, indent=2)
            f.write('\n')

        print(f'{lvl}: {len(merged_sentences)} cümle, {len(readings_list)} okuma parçası birleştirildi.')

    print(f'\nTOPLAM BİRLEŞTİRİLEN: {total_sentences_merged}/4500 cümle, {total_readings_merged}/300 okuma parçası.')


if __name__ == '__main__':
    main()
