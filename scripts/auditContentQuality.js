/*
 * auditContentQuality.js — EngLearn v2.0 İçerik Kalitesi Denetim Scripti
 *
 * A1.json ... C1.json (4.500 kelime + 300 okuma parçası) ve placement.json verilerini
 * dilbilimsel doğallık, CEFR seviye uyumu, Türkçe tipografi/OCR kirliliği ve
 * okuma parçası bütünlüğü açısından denetler.
 *
 * Çalıştırma: node scripts/auditContentQuality.js
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'assets', 'data');
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];

const MECHANICAL_SENTENCE_PATTERNS = [
  { name: 'I can see the X from here', re: /^I can see the .+ from here\.$/i },
  { name: 'She talked about the X for a long time', re: /^She talked about the .+ for a long time\.$/i },
  { name: 'This is a/an X that everyone knows', re: /^This is an? .+ that everyone knows\.$/i },
  { name: 'We learned about the X at school', re: /^We learned about (the )?.+ at school\.$/i },
  { name: 'We talked about X for a long time', re: /^We talked about .+ for a long time\.$/i },
  { name: 'She needs more X today', re: /^She needs more .+ today\.$/i },
  { name: 'X is important to everyone', re: /^.+ is important to everyone\.$/i },
  { name: 'Meta-word quote template', re: /^(The word ".+" is common|We often use ".+"|Try to use ".+"|".+" appears in many|This sentence uses the word|Here we see ".+")/i },
  { name: 'Robotic verb template (intransitive/bare)', re: /^(They like to .+ every day|He will .+ after lunch|We need to .+ together|I want to .+ right now)\.$/i },
  { name: 'Robotic adjective template', re: /^(The room was very .+ today|She felt .+ after the trip|It looks .+ to me|Everyone was .+ about the news)\.$/i },
  { name: 'Robotic adverb template', re: /^(He spoke .+ during the meeting|She finished the work .+|They moved .+ across the room|It happened .+, as expected)\.$/i },
];

const MECHANICAL_READING_PATTERNS = [
  /First we noticed an? .+, and then we saw an? .+ nearby\./i,
  /While we talked, someone mentioned .+ and also .+\./i,
  /We even used the small word ".+" while talking\./i,
  /Someone wrote ".+" on the board as an example\./i,
  /We practiced the word ".+" out loud\./i,
  /During the day, we had to .+ and then .+ all together\./i,
  /Everything around us looked .+ and just a little .+\./i,
  /For a moment, the whole day felt .+ and .+ at the same time\./i,
];

function audit() {
  const summary = {
    totalWords: 0,
    mechanicalSentences: 0,
    metaQuotedSentences: 0,
    shortOrEmptySentences: 0,
    turkishDotlessCapitalI: 0,
    corruptedMeanings: 0,
    duplicateFirstMeaning: 0,
    emptySynonymsAndOpposites: 0,
    totalReadings: 0,
    mechanicalReadings: 0,
    glossaryDumpTranslations: 0,
    patternBreakdown: {},
    samples: {
      mechanicalSentences: [],
      turkishCapitalI: [],
      corruptedMeanings: [],
      absurdReadings: [],
    },
  };

  for (const lvl of LEVELS) {
    const filePath = path.join(DATA_DIR, `${lvl}.json`);
    const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));

    for (const w of data.words || []) {
      summary.totalWords++;
      const s = (w.sentence || '').trim();

      if (s.length < 12) {
        summary.shortOrEmptySentences++;
      }

      let matchedMechanical = false;
      for (const pat of MECHANICAL_SENTENCE_PATTERNS) {
        if (pat.re.test(s)) {
          matchedMechanical = true;
          summary.patternBreakdown[pat.name] = (summary.patternBreakdown[pat.name] || 0) + 1;
          if (pat.name.includes('Meta-word')) summary.metaQuotedSentences++;
          if (summary.samples.mechanicalSentences.length < 15) {
            summary.samples.mechanicalSentences.push(`[${lvl}] ${w.word} (${w.translation}) -> "${s}"`);
          }
          break;
        }
      }
      if (matchedMechanical) summary.mechanicalSentences++;

      // Türkçe 'İ' yerine yanlışlıkla 'I' ile başlayan bozuk büyük harf kontrolü
      // (Gerçekten noktasız 'I' ile başlayan Türkçe kökler hariç tutulur: Isıtmak, Isırmak, Ilıman, Işık, Iska vb.)
      const VALID_TR_DOTLESS_I = /^(Isı|Isi|Isır|Iska|Islak|Islah|Islık|Ismarla|Israr|Issız|Işık|Işıltı|Işıma|Işın|Ilık|Ilıman|Ilımlı|Irmak|Irk|Izgara|Izdırap|Istakoz|Ispanak|Itır)/;
      const checkTrI = (str) =>
        /^I[a-zçğıöşü]/.test(str) &&
        !VALID_TR_DOTLESS_I.test(str) &&
        (/[çğıöşü]/.test(str) || /^I(zin|ş|ç|ht|lk|yi|lgi|nsan|stek|fade|mkan|nce|nşa|spat|tiraz|z|laç|lişki|letişim|leri|lke|mza|nanç|ndirim|nkar|nsaf|ntikam|plik|rade|sim|skele|sraf|stisna|thalat|tibar|tiraf|vme|zlenim)/i.test(str));
      if (checkTrI(w.translation || '')) {
        summary.turkishDotlessCapitalI++;
        if (summary.samples.turkishCapitalI.length < 12) {
          summary.samples.turkishCapitalI.push(`[${lvl}] ${w.word}: "${w.translation}"`);
        }
      }

      // Bozuk (eşleşmeyen) parantez, köşeli parantez kalıntısı veya düzensiz fiil çekimi kalıntısı
      const hasCorrupted = (w.meanings || []).some(
        (m) =>
          /[\[\]]/.test(m) ||
          (m.split('(').length !== m.split(')').length) ||
          /^[a-zA-Z/]+\s*-\s*[a-zA-Z/]+$/.test(m.trim()) ||
          m.length <= 1
      );
      if (hasCorrupted) {
        summary.corruptedMeanings++;
        if (summary.samples.corruptedMeanings.length < 12) {
          summary.samples.corruptedMeanings.push(`[${lvl}] ${w.word}: ${JSON.stringify(w.meanings)}`);
        }
      }

      if (w.meanings && w.meanings[0] === w.translation) {
        summary.duplicateFirstMeaning++;
      }

      if ((!w.synonyms || w.synonyms.length === 0) && (!w.opposites || w.opposites.length === 0)) {
        summary.emptySynonymsAndOpposites++;
      }
    }

    for (const r of data.readings || []) {
      summary.totalReadings++;
      const text = r.text || '';
      const tr = r.translation || '';

      const isMechanical = MECHANICAL_READING_PATTERNS.some((re) => re.test(text));
      if (isMechanical) {
        summary.mechanicalReadings++;
        if (summary.samples.absurdReadings.length < 6) {
          summary.samples.absurdReadings.push(`[${lvl} Ch.${r.chapter}] ${text.slice(0, 220)}...`);
        }
      }

      // Çeviri alanı hikaye çevirisi yerine "Word = Anlam · Word = Anlam" formatında mı?
      if (tr.includes(' = ') && tr.includes(' · ')) {
        summary.glossaryDumpTranslations++;
      }
    }
  }

  console.log('================================================================');
  console.log('        ENGLEARN v2.0 — İÇERİK KALİTESİ DENETİM RAPORU          ');
  console.log('================================================================');
  console.log(`Toplam Kelime Sayısı                 : ${summary.totalWords}`);
  console.log(`Mekanik/Şablon Örnek Cümle           : ${summary.mechanicalSentences} (%${((summary.mechanicalSentences / summary.totalWords) * 100).toFixed(1)})`);
  console.log(`  └─ Meta-Alıntı ("The word X...")   : ${summary.metaQuotedSentences}`);
  console.log(`Türkçe 'I/İ' Büyük Harf Hatası       : ${summary.turkishDotlessCapitalI}`);
  console.log(`OCR/Parantez Kirliliği Olan Anlamlar : ${summary.corruptedMeanings}`);
  console.log(`Arka Yüz Çift Anlam Çakışması        : ${summary.duplicateFirstMeaning}`);
  console.log(`Eş/Zıt Anlamlısı Boş Kelimeler       : ${summary.emptySynonymsAndOpposites}`);
  console.log('----------------------------------------------------------------');
  console.log(`Toplam Okuma Parçası (Reading)       : ${summary.totalReadings}`);
  console.log(`Kalıp/Kopuk Okuma Parçası            : ${summary.mechanicalReadings} (%${((summary.mechanicalReadings / summary.totalReadings) * 100).toFixed(1)})`);
  console.log(`Hikaye Çevirisi Yerine Sözlük Dökümü : ${summary.glossaryDumpTranslations} (%${((summary.glossaryDumpTranslations / summary.totalReadings) * 100).toFixed(1)})`);
  console.log('----------------------------------------------------------------');
  console.log('\n[Şablon Dağılımı]:');
  for (const [k, v] of Object.entries(summary.patternBreakdown)) {
    console.log(`  - ${k}: ${v}`);
  }
  console.log('\n[Örnek Mekanik/Anlamsız Cümleler]:');
  summary.samples.mechanicalSentences.forEach((s) => console.log('  • ' + s));
  console.log('\n[Örnek Türkçe İ/I Hataları]:');
  summary.samples.turkishCapitalI.forEach((s) => console.log('  • ' + s));
  console.log('\n[Örnek Bozuk Anlam Kayıtları]:');
  summary.samples.corruptedMeanings.forEach((s) => console.log('  • ' + s));
  console.log('\n[Örnek Kopuk Okuma Parçaları]:');
  summary.samples.absurdReadings.forEach((s) => console.log('  • ' + s));
  console.log('================================================================');
}

audit();
