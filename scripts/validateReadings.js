/*
 * validateReadings.js — Okuma parçalarını uygulamanın kendi vurgulama kuralıyla doğrular.
 *
 *  node scripts/validateReadings.js content/pilot_readings.json   # aday dosya(lar)
 *  node scripts/validateReadings.js                               # assets/data içindeki 300 parça
 *
 * Hata:
 *  - 15 hedef kelimenin tamamı, sözcük türüne uygun bir biçimde geçmeli
 *  - vurgulanan hiçbir biçim kartın sözcük türüyle çelişmemeli (ör. isim kartı için "-ing" / "-ly")
 *  - uzunluk seviye aralığında (±5 pay) olmalı
 *  - yazım standardı: Oxford "-ize" + İngiliz yazımı (colour, neighbour, analyse)
 *  - metin ve çeviri dolu olmalı
 * Cümle sayısı eşitliği ARANMAZ. Anlam/homograf uyumu otomatik denetlenemez (editör turu).
 */
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];
const CHAPTER_SIZE = 15;
const WORD_RANGE = { A1: [95, 115], A2: [110, 135], B1: [125, 150], B2: [140, 165], C1: [150, 175] };
const TOLERANCE = 5;

// -ise ile biten Oxford-dışı yazımlar ve Amerikan yazımları
const SPELLING =
  /\b(?:(?:organ|apolog|real|recogn|emphas|summar|minim|maxim|priorit|critic|special|modern|memor|visual|harmon|stabil|util|civil|author|character|categor|custom|final|general|global|legal|local|mobil|neutral|normal|optim|popular|privat|standard|symbol|sympath|central|commercial|digital|familiar|fertil|immun|industrial|initial|steril|subsid|scrutin|jeopard|patron|revital|synthes|dramat|vandal|fossil|hospital|monopol)is(?:e|ed|es|ing|er|ers|able|ation|ations)|analyz(?:e|ed|es|ing)|(?:color|favorite|neighbor|harbor|honor|humor|labor|behavior|flavor|rumor|theater|center|meter|liter|fiber|traveled|traveling|jewelry|gray|mom|pajamas)(?:s|ed|ing|ful|hood)?)\b/gi;

/** Kartın sözcük türünde kabul edilen çekimler (yapım ekiyle tür değiştiren biçimler hariç). */
function fitsPos(token, card) {
  const word = card.word.toLowerCase();
  if (token === word) return true;
  const stems = [word];
  if (word.endsWith('e')) stems.push(word.slice(0, -1));
  if (/[aeiou][bcdfghjklmnpqrstvwxz]$/.test(word)) stems.push(word + word[word.length - 1]);
  const yStem = word.endsWith('y') ? word.slice(0, -1) : null;

  const regular = [];
  if (card.pos === 'noun') {
    regular.push(`${word}s`, `${word}es`);
    if (yStem) regular.push(`${yStem}ies`);
  } else if (card.pos === 'verb') {
    regular.push(`${word}s`, `${word}es`, `${word}d`, ...stems.flatMap((x) => [`${x}ed`, `${x}ing`]));
    if (yStem) regular.push(`${yStem}ies`, `${yStem}ied`);
  } else if (card.pos === 'adj.') {
    regular.push(...stems.flatMap((x) => [`${x}er`, `${x}est`]));
    if (yStem) regular.push(`${yStem}ier`, `${yStem}iest`);
  }
  if (card.pos === 'noun' || card.pos === 'verb') regular.push(...(IRREGULAR_FORMS[word]?.split(' ') ?? []));
  return regular.includes(token);
}

function loadTsModule(file) {
  const source = fs.readFileSync(path.join(ROOT, file), 'utf-8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const mod = { exports: {} };
  new Function('module', 'exports', js)(mod, mod.exports);
  return mod.exports;
}

const { buildInflectionLookup, IRREGULAR_FORMS, STORY_TOKEN_SPLIT } = loadTsModule('utils/inflections.ts');
const readData = (level) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'data', `${level}.json`), 'utf-8'));

const inputs = process.argv.slice(2);
const data = Object.fromEntries(LEVELS.map((level) => [level, readData(level)]));
const readings = inputs.length
  ? inputs.flatMap((file) => JSON.parse(fs.readFileSync(path.resolve(file), 'utf-8')))
  : LEVELS.flatMap((level) => data[level].readings.map((r) => ({ ...r, level })));

let failed = 0;
for (const r of readings) {
  const words = data[r.level].words.slice((r.chapter - 1) * CHAPTER_SIZE, r.chapter * CHAPTER_SIZE);
  const lookup = buildInflectionLookup(words);
  const text = String(r.text || '');
  const found = new Set();
  const wrongForms = [];
  text
    .split(STORY_TOKEN_SPLIT)
    .filter((_, i) => i % 2 === 1)
    .forEach((token) => {
      const card = lookup.get(token.toLowerCase());
      if (!card) return;
      if (fitsPos(token.toLowerCase(), card)) found.add(card.id);
      else wrongForms.push(`${token}→${card.word} (${card.pos})`);
    });
  const missing = words.filter((w) => !found.has(w.id)).map((w) => w.word);
  const count = text.split(/\s+/).filter(Boolean).length;
  const [min, max] = WORD_RANGE[r.level];
  const spelling = (text.match(SPELLING) || []).filter((m) => !words.some((w) => fitsPos(m.toLowerCase(), w)));

  const errors = [];
  if (missing.length) errors.push(`eksik [${missing.join(', ')}]`);
  if (wrongForms.length) errors.push(`tür dışı biçim [${wrongForms.join(', ')}]`);
  if (count < min - TOLERANCE || count > max + TOLERANCE) errors.push(`${count} kelime (hedef ${min}-${max} ±${TOLERANCE})`);
  if (spelling.length) errors.push(`yazım [${spelling.join(', ')}]`);
  if (!text || !r.translation) errors.push('metin veya çeviri boş');
  if (errors.length) {
    failed++;
    console.log(`HATA  ${r.level} Ch.${r.chapter}: ${errors.join('; ')}`);
  }
}

console.log(`\n${readings.length} parça: ${failed} hatalı`);
process.exit(failed > 0 ? 1 : 0);
