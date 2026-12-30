# Reading Sistemi — Checkpoint

Her bölümün okuma parçası, o bölümün 15 kelimesini kart anlamıyla kullanan tek bir kısa hikayedir.

## Kaynak ve uygulama

- Kaynak: `content/pilot_readings.json` + `content/batches/*.json`
- Doğrulama: `node scripts/validateReadings.js <dosya...>` (argümansız: `assets/data` içindeki 300 parça)
- Veriye yazma: `node scripts/applyReadings.js` (yalnızca `readings[]` alanı değişir)
- Uygulama şeması: `{ chapter, title, text, translation }`; okuyucu `utils/wordHelper.ts`
- Vurgulama kuralı: `utils/inflections.ts` (uygulama ve doğrulayıcı aynı kuralı kullanır)

## Yazım kuralları

1. Kelime sayısı: A1 95–115, A2 110–135, B1 125–150, B2 140–165, C1 150–175 (±5).
2. Her hedef kelime kartın sözcük türü ve birincil Türkçe anlamıyla kullanılır. Metinde geçen her
   tekrarı da vurgulandığı için aynı anlamda olmalıdır.
3. Ağır konular saygılı bir tonda işlenebilir; kanlı veya grafik şiddet yazılmaz (mağaza derecesi 3+).
4. Yazım: İngiliz yazımı + Oxford `-ize` (`analyse`, `colour`, `neighbour`). İsimler çeşitlendirilir.
5. Tek karakter, tek olay, tutarlı zaman ve mantık, gerçek bir son. Türkçe doğal olmalı;
   cümle sayısı eşitliği aranmaz.
6. Eleştiriden geçemeyip yeniden yazılan her hikaye ikinci bir kontrol turundan geçer.

Otomatik doğrulayıcı anlam (homograf) uyumunu denetleyemez; bu kontrol editör turunda yapılır.

## Eski şablon sistemi

`scripts/buildReadings.js` ve `scripts/mergeContentShards.py` hikayelerin üzerine yazmaması için
sırasıyla `--force` ve `--overwrite-readings` bayraklarının arkasına alındı.
