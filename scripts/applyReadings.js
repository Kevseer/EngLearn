/*
 * applyReadings.js — content/ altındaki hikayeleri assets/data/*.json içindeki readings[] alanına yazar.
 *
 *  node scripts/applyReadings.js
 *
 * Kaynak: content/pilot_readings.json + content/batches/*.json (300 parça). Kelime verisine dokunmaz.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BATCH_DIR = path.join(ROOT, 'content', 'batches');
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];

const sources = [
  path.join(ROOT, 'content', 'pilot_readings.json'),
  ...fs.readdirSync(BATCH_DIR).filter((f) => f.endsWith('.json')).sort().map((f) => path.join(BATCH_DIR, f)),
];
const stories = new Map();
for (const file of sources) {
  for (const s of JSON.parse(fs.readFileSync(file, 'utf-8'))) {
    const key = `${s.level}-${s.chapter}`;
    if (stories.has(key)) throw new Error(`Aynı bölüm iki kez var: ${key}`);
    stories.set(key, s);
  }
}

for (const level of LEVELS) {
  const file = path.join(ROOT, 'assets', 'data', `${level}.json`);
  const raw = fs.readFileSync(file, 'utf-8');
  const data = JSON.parse(raw);
  data.readings = data.readings.map(({ chapter }) => {
    const s = stories.get(`${level}-${chapter}`);
    if (!s) throw new Error(`Hikaye yok: ${level}-${chapter}`);
    return { chapter, title: `${level} Chapter ${chapter} · ${s.title}`, text: s.text, translation: s.translation };
  });
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const out = JSON.stringify(data, null, 2).replace(/\n/g, eol) + (raw.endsWith('\n') ? eol : '');
  fs.writeFileSync(file, out);
  console.log(`${level}: ${data.readings.length} parça yazıldı`);
}
