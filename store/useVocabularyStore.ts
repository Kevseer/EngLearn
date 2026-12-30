import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { SpeechAccent } from '../utils/speech';
import { getLocalDateKey } from '../utils/text';

const DAILY_GOAL_PRESETS = [10, 15, 30, 45] as const;

const createSafeAsyncStorage = () => ({
  getItem: async (name: string) => {
    try {
      return await AsyncStorage.getItem(name);
    } catch (error) {
      console.warn('AsyncStorage unavailable, using fallback storage:', error);
      return null;
    }
  },
  setItem: async (name: string, value: string) => {
    try {
      await AsyncStorage.setItem(name, value);
    } catch (error) {
      console.warn('AsyncStorage unavailable, skipping persist write:', error);
    }
  },
  removeItem: async (name: string) => {
    try {
      await AsyncStorage.removeItem(name);
    } catch (error) {
      console.warn('AsyncStorage unavailable, skipping remove:', error);
    }
  },
});

export interface Word {
  id: string;
  word: string;
  pos?: string;
  phonetic?: string;
  translation: string;
  meanings: string[];
  sentence: string;
  synonyms: string[];
  opposites: string[];
}

export interface Reading {
  title: string;
  text: string;
  translation: string;
}

export interface PlacementAnswer {
  questionId: string;
  word: string;
  level: string;
  question: string;
  options: string[];
  selectedAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
}

export interface PlacementResult {
  recommendedLevel: string;
  score: number;
  correctCount: number;
  totalCount: number;
  completedAt: string;
  answers: PlacementAnswer[];
}

export type ChapterPhase = 'cards' | 'matching' | 'success' | 'reading';

/** Yarım kalan bir bölümün kalıcı devam noktası. */
export interface ChapterProgress {
  phase: ChapterPhase;
  groupIndex: number;
  /** Aktif turda henüz kaydırılmamış kartlar (boşsa setin tamamı). */
  roundIds: string[];
  /** Aktif turda kaydırılmış kart sayısı (başlıktaki "Card x / y" için). */
  roundDone: number;
  /** "Bilmiyorum" denip sonraki tura kalacak kartlar. */
  roundFailedIds: string[];
  /** Eşleştirmede bulunan çiftler. */
  matchedIds: string[];
  totalSteps: number;
  wrongAnswers: number;
  /** Bölümün kelimeleri değişirse kaydı geçersiz saymak için. */
  wordIds: string[];
  updatedAt: string;
}

export type ChapterProgressPatch = Partial<
  Pick<ChapterProgress, 'phase' | 'roundIds' | 'roundDone' | 'roundFailedIds' | 'matchedIds'>
>;

export function getChapterKey(level: string, chapter: number | string): string {
  return `${level}-${chapter}`;
}

export interface UndoStepPayload {
  wasRight: boolean;
  wordId: string;
  prevStreak: number;
  prevFailedCount: number | undefined;
  wasNewlyCountedDaily: boolean;
}

interface VocabularyState {
  level: string | null;
  chapter: number | null;
  words: Word[];
  reading: Reading | null;
  failedWords: Record<string, number>;

  totalSteps: number;
  wrongAnswers: number;

  currentBatch: Word[];
  groupIndex: number;

  // Streak sistemi (yerel saat dilimi bazlı YYYY-MM-DD)
  streak: number;
  lastStreakDate: string | null;

  // Günlük kelime hedefi sistemi (kalıcı, yerel saat dilimi bazlı)
  dailyGoal: number;
  dailyWordsCount: number;
  dailyWordsDate: string | null;
  dailyLearnedIds: Record<string, boolean>;

  userLevel: string | null;
  completedChapters: Record<string, boolean>;
  chapterProgress: Record<string, ChapterProgress>;
  placementResult: PlacementResult | null;
  hasSeenSwipeTutorial: boolean;

  speechAccent: SpeechAccent;
  speechSlow: boolean;

  loadChapter: (level: string, chapter: number, chapterData: { words: Word[]; reading?: Reading | null }) => void;
  addFailedWord: (wordId: string) => void;
  removeFailedWord: (wordId: string) => void;
  restoreFailedWordCount: (wordId: string, prevCount: number | undefined) => void;
  clearFailedWords: () => void;
  recordStepResult: (isCorrect: boolean) => void;
  resetChapterProgress: () => void;
  saveChapterProgress: (patch: ChapterProgressPatch) => void;
  setCurrentBatch: (batch: Word[]) => void;
  nextGroup: () => void;
  addLearnedWord: (wordId?: string) => boolean;
  undoFlashcardStep: (payload: UndoStepPayload) => void;
  resetStreak: () => void;
  resetStreakIfNewDay: () => void;
  syncDailyProgress: () => void;
  cycleDailyGoal: () => void;
  setUserLevel: (level: string) => void;
  markChapterComplete: (level: string, chapter: number) => void;
  isChapterComplete: (level: string, chapter: number) => boolean;
  setPlacementResult: (result: PlacementResult) => void;
  setSwipeTutorialSeen: () => void;
  toggleSpeechAccent: () => void;
  toggleSpeechSlow: () => void;
}

export const useVocabularyStore = create<VocabularyState>()(
  persist(
    (set, get) => ({
      level: null,
      chapter: null,
      words: [],
      reading: null,
      failedWords: {},
      totalSteps: 0,
      wrongAnswers: 0,

      currentBatch: [],
      groupIndex: 0,

      streak: 0,
      lastStreakDate: null,

      dailyGoal: 15,
      dailyWordsCount: 0,
      dailyWordsDate: null,
      dailyLearnedIds: {},

      userLevel: null,
      completedChapters: {},
      chapterProgress: {},
      placementResult: null,
      hasSeenSwipeTutorial: false,

      speechAccent: 'en-US',
      speechSlow: false,

      loadChapter: (level, chapter, chapterData) => {
        const words = [...chapterData.words];
        const key = getChapterKey(level, chapter);
        const saved = get().chapterProgress[key];
        const isValid =
          !!saved &&
          saved.wordIds.length === words.length &&
          saved.wordIds.every((id, i) => id === words[i].id);
        const { [key]: _stale, ...otherProgress } = get().chapterProgress;

        set({
          level,
          chapter,
          words,
          reading: chapterData.reading || null,
          groupIndex: isValid ? saved.groupIndex : 0,
          currentBatch: [],
          totalSteps: isValid ? saved.totalSteps : 0,
          wrongAnswers: isValid ? saved.wrongAnswers : 0,
          ...(saved && !isValid ? { chapterProgress: otherProgress } : null),
        });
      },

      addFailedWord: (wordId) =>
        set((state) => {
          if (!wordId) return state;
          const currentCount = state.failedWords[wordId] || 0;
          return {
            failedWords: {
              ...state.failedWords,
              [wordId]: currentCount + 1,
            },
          };
        }),

      removeFailedWord: (wordId) =>
        set((state) => {
          if (!wordId || !(wordId in state.failedWords)) return state;
          const { [wordId]: _removed, ...rest } = state.failedWords;
          return { failedWords: rest };
        }),

      restoreFailedWordCount: (wordId, prevCount) =>
        set((state) => {
          if (!wordId) return state;
          if (prevCount === undefined || prevCount <= 0) {
            const { [wordId]: _removed, ...rest } = state.failedWords;
            return { failedWords: rest };
          }
          return {
            failedWords: {
              ...state.failedWords,
              [wordId]: prevCount,
            },
          };
        }),

      clearFailedWords: () => set({ failedWords: {} }),

      recordStepResult: (isCorrect) =>
        set((state) => ({
          totalSteps: state.totalSteps + 1,
          wrongAnswers: isCorrect ? state.wrongAnswers : state.wrongAnswers + 1,
        })),

      resetChapterProgress: () => set({ totalSteps: 0, wrongAnswers: 0 }),

      saveChapterProgress: (patch) =>
        set((state) => {
          if (!state.level || !state.chapter || state.words.length === 0) return state;
          const key = getChapterKey(state.level, state.chapter);
          const previous = state.chapterProgress[key];
          return {
            chapterProgress: {
              ...state.chapterProgress,
              [key]: {
                ...(previous ?? {
                  phase: 'cards',
                  roundIds: [],
                  roundDone: 0,
                  roundFailedIds: [],
                  matchedIds: [],
                }),
                ...patch,
                groupIndex: state.groupIndex,
                totalSteps: state.totalSteps,
                wrongAnswers: state.wrongAnswers,
                wordIds: state.words.map((w) => w.id),
                updatedAt: new Date().toISOString(),
              },
            },
          };
        }),

      setCurrentBatch: (batch) => set({ currentBatch: batch }),

      nextGroup: () =>
        set((state) => ({
          groupIndex: state.groupIndex + 1,
          currentBatch: [],
        })),

      addLearnedWord: (wordId) => {
        const today = getLocalDateKey();
        let newlyCounted = false;
        set((state) => {
          const isSameStreakDay = state.lastStreakDate === today;
          const isSameGoalDay = state.dailyWordsDate === today;
          const baseLearnedIds = isSameGoalDay ? state.dailyLearnedIds : {};
          const baseCount = isSameGoalDay ? state.dailyWordsCount : 0;

          let nextCount = baseCount;
          let nextLearnedIds = baseLearnedIds;

          if (!wordId) {
            nextCount = baseCount + 1;
            newlyCounted = true;
          } else if (!baseLearnedIds[wordId]) {
            nextCount = baseCount + 1;
            nextLearnedIds = { ...baseLearnedIds, [wordId]: true };
            newlyCounted = true;
          }

          return {
            streak: isSameStreakDay ? state.streak + 1 : 1,
            lastStreakDate: today,
            dailyWordsDate: today,
            dailyWordsCount: nextCount,
            dailyLearnedIds: nextLearnedIds,
          };
        });
        return newlyCounted;
      },

      undoFlashcardStep: ({ wasRight, wordId, prevStreak, prevFailedCount, wasNewlyCountedDaily }) =>
        set((state) => {
          const nextTotalSteps = Math.max(0, state.totalSteps - 1);
          const nextWrong = wasRight ? state.wrongAnswers : Math.max(0, state.wrongAnswers - 1);

          let nextFailedWords = state.failedWords;
          if (!wasRight && wordId) {
            if (prevFailedCount === undefined || prevFailedCount <= 0) {
              const { [wordId]: _removed, ...rest } = state.failedWords;
              nextFailedWords = rest;
            } else {
              nextFailedWords = { ...state.failedWords, [wordId]: prevFailedCount };
            }
          }

          let nextDailyCount = state.dailyWordsCount;
          let nextDailyIds = state.dailyLearnedIds;
          if (wasRight && wasNewlyCountedDaily) {
            nextDailyCount = Math.max(0, state.dailyWordsCount - 1);
            if (wordId && state.dailyLearnedIds[wordId]) {
              const { [wordId]: _removedId, ...restIds } = state.dailyLearnedIds;
              nextDailyIds = restIds;
            }
          }

          return {
            totalSteps: nextTotalSteps,
            wrongAnswers: nextWrong,
            streak: prevStreak,
            failedWords: nextFailedWords,
            dailyWordsCount: nextDailyCount,
            dailyLearnedIds: nextDailyIds,
          };
        }),

      resetStreak: () => set({ streak: 0, lastStreakDate: getLocalDateKey() }),

      resetStreakIfNewDay: () => {
        const state = get();
        const today = getLocalDateKey();
        const updates: Partial<VocabularyState> = {};
        if (state.lastStreakDate && state.lastStreakDate !== today) {
          updates.streak = 0;
          updates.lastStreakDate = today;
        }
        if (state.dailyWordsDate && state.dailyWordsDate !== today) {
          updates.dailyWordsDate = today;
          updates.dailyWordsCount = 0;
          updates.dailyLearnedIds = {};
        }
        if (Object.keys(updates).length > 0) {
          set(updates);
        }
      },

      syncDailyProgress: () => {
        get().resetStreakIfNewDay();
      },

      cycleDailyGoal: () =>
        set((state) => {
          const idx = DAILY_GOAL_PRESETS.indexOf(state.dailyGoal as (typeof DAILY_GOAL_PRESETS)[number]);
          const nextGoal = DAILY_GOAL_PRESETS[(idx + 1) % DAILY_GOAL_PRESETS.length];
          return { dailyGoal: nextGoal };
        }),

      setUserLevel: (level) => set({ userLevel: level }),

      markChapterComplete: (level, chapter) =>
        set((state) => {
          const key = getChapterKey(level, chapter);
          const { [key]: _finished, ...chapterProgress } = state.chapterProgress;
          return {
            completedChapters: { ...state.completedChapters, [key]: true },
            chapterProgress,
          };
        }),

      isChapterComplete: (level, chapter) => !!get().completedChapters[`${level}-${chapter}`],

      setPlacementResult: (result) =>
        set({ placementResult: result, userLevel: result.recommendedLevel }),

      setSwipeTutorialSeen: () => set({ hasSeenSwipeTutorial: true }),

      toggleSpeechAccent: () =>
        set((state) => ({
          speechAccent: state.speechAccent === 'en-US' ? 'en-GB' : 'en-US',
        })),

      toggleSpeechSlow: () =>
        set((state) => ({
          speechSlow: !state.speechSlow,
        })),
    }),
    {
      name: 'vocabulary-storage',
      storage: createJSONStorage(createSafeAsyncStorage),
      partialize: (state) => ({
        failedWords: state.failedWords,
        streak: state.streak,
        lastStreakDate: state.lastStreakDate,
        dailyGoal: state.dailyGoal,
        dailyWordsCount: state.dailyWordsCount,
        dailyWordsDate: state.dailyWordsDate,
        dailyLearnedIds: state.dailyLearnedIds,
        userLevel: state.userLevel,
        completedChapters: state.completedChapters,
        chapterProgress: state.chapterProgress,
        placementResult: state.placementResult,
        hasSeenSwipeTutorial: state.hasSeenSwipeTutorial,
        speechAccent: state.speechAccent,
        speechSlow: state.speechSlow,
      }),
    }
  )
);
