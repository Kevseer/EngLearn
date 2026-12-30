/*
 * validateReadings.js — Okuma parçalarını uygulamanın kendi vurgulama kuralıyla doğrular.
 *
 *  node scripts/validateReadings.js content/pilot_readings.json   # aday dosya
 *  node scripts/validateReadings.js                               # assets/data içindeki 300 parça
 *
 * Kural (hata): 15 hedef kelimenin tamamı metinde vurgulanabilir olmalı; metin ve çeviri dolu olmalı.
 * Bilgi (uyarı): kelime sayısı seviye aralığının dışındaysa. Cümle sayısı eşitliği ARANMAZ.
 */
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];
const CHAPTER_SIZE = 15;
const WORD_RANGE = { A1: [70, 120], A2: [80, 135], B1: [100, 160], B2: [110, 180], C1: [120, 200] };

function loadTsModule(file) {
  const source = fs.readFileSync(path.join(ROOT, file), 'utf-8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const mod = { exports: {} };
  new Function('module', 'exports', js)(mod, mod.exports);
  return mod.exports;
}

const { buildInflectionLookup, STORY_TOKEN_SPLIT } = loadTsModule('utils/inflections.ts');
const readData = (level) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'data', `${level}.json`), 'utf-8'));

const input = process.argv[2];
const data = Object.fromEntries(LEVELS.map((level) => [level, readData(level)]));
const readings = input
  ? JSON.parse(fs.readFileSync(path.resolve(input), 'utf-8'))
  : LEVELS.flatMap((level) => data[level].readings.map((r) => ({ ...r, level })));

let failed = 0;
let warned = 0;
for (const r of readings) {
  const words = data[r.level].words.slice((r.chapter - 1) * CHAPTER_SIZE, r.chapter * CHAPTER_SIZE);
  const lookup = buildInflectionLookup(words);
  const found = new Set(
    String(r.text || '')
      .split(STORY_TOKEN_SPLIT)
      .filter((_, i) => i % 2 === 1)
      .map((token) => lookup.get(token.toLowerCase())?.id)
  );
  const missing = words.filter((w) => !found.has(w.id)).map((w) => w.word);
  const count = String(r.text || '').split(/\s+/).filter(Boolean).length;
  const [min, max] = WORD_RANGE[r.level];
  const tag = `${r.level} Ch.${r.chapter}`;

  if (missing.length > 0 || !r.text || !r.translation) {
    failed++;
    console.log(`HATA  ${tag}: ${missing.length ? `eksik [${missing.join(', ')}]` : 'metin veya çeviri boş'}`);
  }
  if (count < min || count > max) {
    warned++;
    console.log(`UYARI ${tag}: ${count} kelime (hedef ${min}-${max})`);
  }
}

console.log(`\n${readings.length} parça: ${failed} hatalı, ${warned} uzunluk uyarısı`);
process.exit(failed > 0 ? 1 : 0);
