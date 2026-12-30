# EngLearn — Kelime Öğrenme Mobil Uygulaması

EngLearn, Oxford Word List'lerine (A1 → C1) dayalı İngilizce kelime öğrenmek için **Expo + React Native + TypeScript** ile yazılmış, çevrimdışı çalışan bir mobil uygulamadır. Flashcard'lar, eşleştirme mini oyunu, bağlamsal okuma, kelime tabanlı seviye tespit testi ve zor kelimeler için tekrar modu içerir.

> For English see [README.md](README.md)

---

## Öne Çıkanlar

- **4.500 kelime**, 5 CEFR seviyesinde (A1, A2, B1, B2, C1) — her seviye **60 chapter × 15 kelime**.
- **Chapter başına 3 mini-tur:** 5 flashcard → eşleştirme (üç kez), ardından başarı ekranı ve bağlamsal okuma. Bilemediğin kartlar, bilene kadar tekrar gelir.
- **Telaffuz (metin okuma):** kelimeleri, örnek cümleleri ve hikayelerin tamamını dinle; yavaş mod ve US/UK aksan butonu (`expo-speech` ile cihazın ses motoru; buton yalnızca cihaz hem en-US hem en-GB sesi listeliyorsa görünür).
- **Günlük hedef:** günde 10 / 15 / 30 / 45 farklı kelime; ana ekranda ilerleme çubuğu.
- **Geri alma:** yanlışlıkla yapılan swipe, hem çalışmada hem tekrarda geri alınabilir.
- **Kelime tabanlı seviye tespit testi (Find My Level)** — 100 soruluk lokal bank, her seviyeden 2 soru ile dengeli seçim.
- **Zor kelimeler tekrar modu:** "Don't know" denen kelimeler birikir ve ana ekrandan, en çok hata yapılan önce gelecek şekilde tekrar edilir. "Got It" kelimeyi listeden çıkarır.
- **Etkileşimli okuma:** her chapter'ın Türkçe çevirili kendi hikayesi var; vurgulu kelimeye dokununca anlamı ve telaffuzu gelir.
- **Kaldığın yerden devam:** her chapter hangi aşamada kaldığını (flashcard, eşleştirme, success veya okuma), turda kalan kartları ve eşleşen çiftleri hatırlar. Yarım kalan chapter'lar listede işaretlenir.
- **Chapter tamamlama takibi:** bitirilen chapter butonları yeşile döner, onay simgesi eklenir.
- **Swipe UX:** tek seferlik öğretici overlay + ilk kartta ipucu + ekran butonları (`DON'T KNOW` / `UNDO` / `I KNOW`).
- **Konfeti** kutlaması (chapter bitince).
- İlerleme cihazda kalıcı olarak saklanır (Zustand + AsyncStorage).
- **Tamamen çevrimdışı** — backend yok, API anahtarı yok, telemetri yok.

---

## Teknoloji

- **Expo SDK 54** (managed → gerektiğinde `npx expo prebuild` ile `android/` üretilir)
- **React Native 0.81**, **React 19**, **TypeScript** (strict)
- **Expo Router 6** (dosya tabanlı routing)
- **Zustand 5** + `zustand/middleware` `persist` + `@react-native-async-storage/async-storage`
- `react-native-gesture-handler` + `react-native-reanimated` (özel swipe destesi), `react-native-confetti-cannon`
- Telaffuz: `expo-speech`, dokunsal geri bildirim: `expo-haptics`

Yalnızca **build zamanında** kullanılan, runtime'da gerekli olmayan araçlar:

- **Datamuse API** — synonym/antonym (`scripts/fetchSynonyms.js`) ve sözcük türü (`scripts/fetchPOS.js`) için bir kez çekilir; sonuç JSON verisine işlenir. Çalışma anında API çağrısı yapılmaz.

---

## Gereksinimler

- **Node.js** 20.19+ LTS
- **npm** (proje lockfile'ı npm kullanır)
- Android için: **Android Studio**, **Android SDK** (PATH'te `adb`), **JDK 17 veya 21**
- iOS için: macOS + Xcode (bu repoda iOS henüz doğrulanmadı)

---

## Hızlı Başlangıç

```bash
# bağımlılıkları yükle
npm install

# bağlı cihaz veya emülatörde çalıştır (managed Expo)
npx expo start
```

Sonra Android için `a`'ya bas (emülatör açık veya cihaz `adb` ile bağlı olmalı) ya da **Expo Go** ile QR'ı tara.

> Not: Geliştirme için Expo Go yeterlidir. **Bağımsız kurulabilir APK** üretmek için aşağıdaki adımları izleyin.

---

## Yerel APK Üretme (Android)

Metro/Expo Go gerektirmeden çalışan gerçek, kurulabilir bir `.apk` üretir.

```powershell
# 1) Android SDK ve adb PATH'te olsun (Windows örneği)
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:Path += ";$env:LOCALAPPDATA\Android\Sdk\platform-tools"

# 2) Native android/ klasörünü oluştur (her temiz klonda bir kez)
npx expo prebuild --platform android

# 3) Debug imzasıyla release APK build et
cd android
.\gradlew assembleRelease
cd ..

# 4) Bağlı cihaza kur
adb devices                              # cihazları listele
adb -s <cihaz-id> install -r android\app\build\outputs\apk\release\app-release.apk
```

APK şu konumda oluşur:

```
android/app/build/outputs/apk/release/app-release.apk
```

> İlk Gradle build ~5–15 dakika sürer (bağımlılık çözümleme). Sonraki build'ler çok daha hızlıdır.

---

## Uygulama Akışı

```
Ana Ekran (günlük hedef + seviye + chapter grid)
   ├── Find My Level     → 10 soruluk vocab testi → sonuç + cevap incelemesi → "Recommended Level: B1" rozeti
   ├── Review Hard Words (N)  → bilinemeyen kelimeler, en çok hata yapılan önce
   └── Chapter
        ├── Flashcard (5)  → Eşleştirme (5)
        ├── Flashcard (5)  → Eşleştirme (5)
        ├── Flashcard (5)  → Eşleştirme (5)
        ├── Success ekranı (konfeti)
        └── Reading (chapter kelimeleriyle hikaye; dinle, çevir, kelimeye dokun)
              └── FINISH CHAPTER  → chapter'ı yeşil işaretler, ana ekrana döner
```

---

## Dizin Yapısı

```
app/                  Expo Router ekranları
  _layout.tsx           Kök Stack kaydı
  index.tsx             Ana ekran (günlük hedef, seviyeler, chapter'lar, review/test butonları)
  flashcards.tsx        Çalışma turları (5 kart, geri alma)
  matching.tsx          Eşleştirme mini oyunu
  success.tsx           Chapter bitiş ekranı (konfeti)
  reading.tsx           Etkileşimli hikaye + FINISH CHAPTER
  review.tsx            Zor kelimeler tekrar modu
  onboarding.tsx        Find My Level seviye testi

components/
  SwipeCardDeck.tsx     Gesture tabanlı, geri almalı swipe destesi
  FlashcardItem.tsx     Flashcard yüzleri + ses kontrolleri

content/              300 okuma parçasının kaynağı (pilot + batches) ve yazım notları

assets/
  bee.png               Ana ekran illüstrasyonu
  images/               Uygulama ikonları, splash, adaptive icon'lar
  data/
    A1.json … C1.json   Kelime verisi (5 × 900) + gömülü reading'ler (5 × 60)
    placement.json      100 soruluk yerleştirme bankası
    seviye_kelimeleri/  Kaynak Oxford PDF'leri (yeniden üretim için saklanır)

store/
  useVocabularyStore.ts Zustand store + kalıcı state

utils/
  wordHelper.ts         Chapter/grup yardımcıları, ID lookup, reading okuyucu
  placement.ts          Dengeli soru seçimi (2/seviye) + puanlama
  speech.ts             Metin okuma sarmalayıcısı
  inflections.ts        Hikayede vurgulama için kelime biçimi eşleme (doğrulayıcı da kullanır)
  text.ts               Locale güvenli büyük/küçük harf (İ/I) + yerel tarih anahtarı

hooks/                  use-can-toggle-accent (US/UK butonunu gösterir)
scripts/                Veri pipeline'ı (aşağıda)
android/                Native proje (expo prebuild ile üretilir, git'e girmez)
```

---

## Veri Üretim Pipeline'ı (scripts/)

Uygulamayı çalıştırmak için hiçbir script gerekmez: yalnızca `assets/data/` altındaki commit'lenmiş JSON'u okur. v2.0'dan itibaren örnek cümleler ve okuma parçaları şablon çıktısı değil, tek tek yazılmış içeriktir. Hikayeleri `content/` altında düzenleyin, doğrulayın, sonra `applyReadings.js` ile veriye yazın (yazım kuralları: [READING_CHECKPOINT.md](READING_CHECKPOINT.md)).

> ⚠️ `buildWords.js`, `shuffleWords.js`, `buildSentences.js` ve `buildReadings.js` v1 üretim akışına aittir. Yeniden çalıştırmak **v2 içeriğinin üzerine yazar** (`buildReadings.js` `--force` ister; `mergeContentShards.py` reading'lere yalnızca `--overwrite-readings` ile dokunur).

**Güncel (denetim ve bakım)**

| Script | Amaç |
|---|---|
| `validateReadings.js` | Hikaye kontrolü: 15 hedef kelime, vurgulama ve sözcük türü uyumu, seviyeye göre uzunluk, yazım |
| `applyReadings.js` | `content/` altındaki hikayeleri `assets/data/*.json` içine yazar |
| `auditContentQuality.js` | Kelime, cümle, okuma ve placement verisinin kalite denetimi |
| `verifyShuffle.js` | Her seviye 60×15, duplicate yok, baş harfler karışık |
| `auditSynonyms.js` | Synonym/antonym kontrolü (internet gerekir: Datamuse API'ye sorgu atar) |
| `buildPlacement.js` | Placement bankını kelime verisinden yeniden üretir |
| `repairOxfordMeanings.py` | Türkçe anlam ve sözcük türlerini Oxford PDF'lerinden yeniden çıkarır (PyMuPDF gerekir) |
| `exportShards.py`, `mergeContentShards.py` | Kelimeleri parçalar halinde dışa aktarır, yazılan cümle/reading'leri geri birleştirir (parça dosyaları `.cache/` altında, repoda yok) |
| `buildGoldenIcons.py` | `assets/image.png`'den ikon ve splash üretir (Pillow, NumPy gerekir) |

**Eski (v1 üretimi)**

| Script | Amaç |
|---|---|
| `buildWords.js`, `manualWords.js` | PDF metni + elle eklemeler → seviye başına 900 kelime |
| `shuffleWords.js` | Seed'li karıştırma (idempotent değil) |
| `fetchPOS.js`, `fetchSynonyms.js` | Bir kerelik Datamuse çekimleri |
| `buildSentences.js`, `buildReadings.js` | Şablon tabanlı cümle ve okuma parçaları |
| `verifyReadings.js`, `auditReadings.js` | Şablon reading'lerinin kontrolleri; `verifyReadings.js` eski uzunluk sınırlarını kullanır ve güncel hikayelerde başarısız olur |

---

## Kalıcı State

`AsyncStorage`'da (anahtar: `vocabulary-storage`) Zustand `persist.partialize` ile saklanan alanlar:

- `userLevel` — Find My Level'den önerilen seviye
- `placementResult` — son test sonucu (cevaplar, puan, completedAt) — incelemek için
- `completedChapters` — `{ 'A2-11': true, ... }` — yeşil chapter butonları için
- `chapterProgress` — chapter bazında devam noktası (aşama, set, kalan ve bilinemeyen kartlar, eşleşen çiftler, skor sayaçları)
- `failedWords` — `{ 'A1-12-3': 2, ... }` — review modu için
- `streak`, `lastStreakDate` — art arda "I know" sayısı; hata yapınca veya yeni günde sıfırlanır
- `dailyGoal`, `dailyWordsCount`, `dailyWordsDate`, `dailyLearnedIds` — günlük hedef ilerlemesi
- `speechAccent`, `speechSlow` — telaffuz tercihleri
- `hasSeenSwipeTutorial` — tek seferlik öğretici bayrağı

Aktif chapter verisi (kelimeler, reading metni, mevcut beşli) RAM'de tutulur ve chapter açılınca JSON ile `chapterProgress`'ten yeniden kurulur.

---

## NPM Komutları

```bash
npm start         # expo start
npm run android   # expo run:android (build + kurulum)
npm run ios       # expo run:ios
npm run web       # expo start --web
npm run lint      # expo lint (ESLint + expo config)
```

---

## Lisans

Henüz belirtilmedi. Küçük projeler için MIT yaygın bir tercihtir.
