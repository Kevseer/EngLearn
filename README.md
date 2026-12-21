# EngLearn — Vocabulary Learning Mobile App

EngLearn is an offline-first mobile app built with **Expo + React Native + TypeScript** for learning English vocabulary based on the Oxford Word Lists (A1 → C1). It combines flashcards, a matching mini-game, a contextual reading exercise, a vocabulary-based placement test, and a hard-words review mode.

> Türkçe için bkz. [README.tr.md](README.tr.md)

---

## Highlights

- **4,500 words** across 5 CEFR levels (A1, A2, B1, B2, C1), each with **60 chapters × 15 words**.
- **3 mini-rounds per chapter:** 5 flashcards → matching game, three times, then a success screen and a contextual reading. Cards you miss repeat until you know them.
- **Pronunciation (text-to-speech):** listen to words, example sentences and whole stories, with US/UK accent and slow mode (uses the device's speech engine via `expo-speech`).
- **Daily goal:** 10 / 15 / 30 / 45 unique words per day, with a progress bar on the home screen.
- **Undo:** take back an accidental swipe, in both study and review.
- **Vocabulary-based placement test (Find My Level)** with a 100-question bank; balanced random selection (2 per level).
- **Hard-words review mode:** words swiped "Don't know" are collected and reviewed from the home screen, most-missed first. "Got It" removes a word from the list.
- **Interactive reading:** every chapter has its own story with a Turkish translation; tap a highlighted word for its meaning and pronunciation.
- **Chapter completion tracking:** completed chapter buttons turn green with a check icon.
- **Swipe UX:** one-time tutorial overlay + first-card hint + on-screen buttons (`DON'T KNOW` / `UNDO` / `I KNOW`).
- **Confetti** celebration on chapter completion.
- Progress is persisted locally (Zustand + AsyncStorage).
- **Fully offline** — no backend, no API keys, no telemetry.

---

## Tech Stack

- **Expo SDK 54** (managed → prebuild generates `android/` when needed)
- **React Native 0.81**, **React 19**, **TypeScript** (strict)
- **Expo Router 6** (file-based routing)
- **Zustand 5** + `zustand/middleware` `persist` + `@react-native-async-storage/async-storage`
- `react-native-gesture-handler` + `react-native-reanimated` (custom swipe deck), `react-native-confetti-cannon`
- `expo-speech` for pronunciation, `expo-haptics` for tactile feedback

External tooling used at **build time only** (regenerable, not required at runtime):

- **Datamuse API** — fetched once for synonyms/antonyms (`scripts/fetchSynonyms.js`) and parts of speech (`scripts/fetchPOS.js`). Output is committed into the JSON data; no runtime API calls.

---

## Prerequisites

- **Node.js** 20.19+ LTS
- **npm** (project lockfile uses npm)
- For Android: **Android Studio**, **Android SDK** (platform-tools / `adb` on PATH), **JDK 17 or 21**
- For iOS: macOS + Xcode (project not yet validated on iOS in this repo)

---

## Quick Start

```bash
# install deps
npm install

# run on a connected device or emulator (managed Expo)
npx expo start
```

Then press `a` for Android (requires emulator running or device connected via `adb`) or scan the QR with **Expo Go**.

> Note: Expo Go works for development. To produce a **standalone installable APK**, see "Build a Local APK" below.

---

## Build a Local APK (Android)

This produces a real, installable `.apk` that runs without Metro / Expo Go.

```powershell
# 1) Ensure the Android SDK and adb are on PATH (Windows example)
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:Path += ";$env:LOCALAPPDATA\Android\Sdk\platform-tools"

# 2) Generate the native android/ folder (one-time per fresh clone)
npx expo prebuild --platform android

# 3) Build a signed-with-debug-key release APK
cd android
.\gradlew assembleRelease
cd ..

# 4) Install on a connected device
adb devices                              # list devices
adb -s <device-id> install -r android\app\build\outputs\apk\release\app-release.apk
```

The APK lands at:

```
android/app/build/outputs/apk/release/app-release.apk
```

> First Gradle build takes ~5–15 min (dependency resolution). Subsequent builds are much faster.

---

## App Flow

```
Home (daily goal + level + chapter grid)
   ├── Find My Level  → 10-question vocab test → result + answer review → home pill "Recommended Level: B1"
   ├── Review Hard Words (N)  → swipe through missed words, most-missed first
   └── Chapter
        ├── Flashcards (5)  → Matching (5)
        ├── Flashcards (5)  → Matching (5)
        ├── Flashcards (5)  → Matching (5)
        ├── Success screen (confetti)
        └── Reading (story using the chapter's words; listen, translate, tap words)
              └── FINISH CHAPTER  → marks chapter green, returns home
```

---

## Repository Layout

```
app/                  Expo Router screens
  _layout.tsx           Root Stack registration
  index.tsx             Home (daily goal, levels, chapters, review/test buttons)
  flashcards.tsx        Study rounds (5 cards, undo)
  matching.tsx          Matching mini-game
  success.tsx           Chapter success screen (confetti)
  reading.tsx           Interactive story + FINISH CHAPTER
  review.tsx            Hard-words review mode
  onboarding.tsx        Find My Level placement test

components/
  SwipeCardDeck.tsx     Gesture-based swipe deck with undo
  FlashcardItem.tsx     Flashcard faces + audio controls

assets/
  bee.png               Home illustration
  images/               App icons, splash, adaptive icons
  data/
    A1.json … C1.json   Word data (5 × 900) + embedded readings (5 × 60)
    placement.json      100-question placement bank
    seviye_kelimeleri/  Source Oxford PDFs (kept for re-generation)

store/
  useVocabularyStore.ts Zustand store + persisted state

utils/
  wordHelper.ts         Chapter/group helpers, ID lookup, readings
  placement.ts          Balanced selection (2/level) + scoring
  speech.ts             Text-to-speech wrapper
  text.ts               Locale-safe casing (Turkish İ/I) + local date key

hooks/                  Color scheme hook (used by root layout)
scripts/                Data pipeline (see below)
android/                Native project (generated by expo prebuild, git-ignored)
```

---

## Data Pipeline (scripts/)

The committed JSON under `assets/data/` is the source of truth; you don't need any script to run the app. Since v2.0, example sentences and readings are individually written content, not template output.

> ⚠️ `buildWords.js`, `shuffleWords.js`, `buildSentences.js` and `buildReadings.js` belong to the v1 generation flow. Re-running them **overwrites the v2 content**.

**Current (checks and maintenance)**

| Script | Purpose |
|---|---|
| `auditContentQuality.js` | Quality audit of words, sentences, readings and placement data |
| `verifyShuffle.js` | 60×15 per level, no duplicates, mixed initials |
| `verifyReadings.js`, `auditReadings.js`, `auditSynonyms.js` | Reading and synonym/antonym checks (written for v1) |
| `buildPlacement.js` | Regenerates the placement bank from word data |
| `repairOxfordMeanings.py` | Re-extracts Turkish meanings and POS from the Oxford PDFs (needs PyMuPDF) |
| `exportShards.py`, `mergeContentShards.py` | Export words in shards and merge the written sentences/readings back (shard files live in `.cache/`, not in the repo) |
| `buildGoldenIcons.py` | Generates app icons and splash from `assets/image.png` (needs Pillow, NumPy) |

**Legacy (v1 generation)**

| Script | Purpose |
|---|---|
| `buildWords.js`, `manualWords.js` | PDF text + manual additions → 900 words per level |
| `shuffleWords.js` | Seeded shuffle (not idempotent) |
| `fetchPOS.js`, `fetchSynonyms.js` | One-time Datamuse fetches |
| `buildSentences.js`, `buildReadings.js` | Template-based sentences and readings |

[READING_CHECKPOINT.md](READING_CHECKPOINT.md) documents the v1 template-based reading system and is kept for history.

---

## Persisted State

Stored in `AsyncStorage` (key: `vocabulary-storage`) via Zustand `persist.partialize`:

- `userLevel` — recommended level from Find My Level
- `placementResult` — last test result (answers, score, completedAt) for review
- `completedChapters` — `{ 'A2-11': true, ... }` for green chapter buttons
- `failedWords` — `{ 'A1-12-3': 2, ... }` for the review mode
- `streak`, `lastStreakDate` — consecutive "I know" swipes; reset on a miss or a new day
- `dailyGoal`, `dailyWordsCount`, `dailyWordsDate`, `dailyLearnedIds` — daily goal progress
- `speechAccent`, `speechSlow` — pronunciation preferences
- `hasSeenSwipeTutorial` — one-time tutorial flag

Active chapter data (current deck, group index, reading text) is held in RAM only.

---

## Scripts

```bash
npm start         # expo start
npm run android   # expo run:android (rebuild + install)
npm run ios       # expo run:ios
npm run web       # expo start --web
npm run lint      # expo lint (ESLint + expo config)
```

---

## License

Not yet specified. MIT is a common default for small projects.
