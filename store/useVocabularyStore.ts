import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { SpeechAccent } from '../utils/speech';
import { getLocalDateKey } from '../utils/text';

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

// Seviye tespit (placement) testi sonucu — kalıcı saklanır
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

interface VocabularyState {
  level: string | null;
  chapter: number | null;
  words: Word[];
  reading: Reading | null;
  // failedWords kalıcı hafızada (AsyncStorage) tutulacak: { 'A1-1-1': 2, 'A1-1-3': 1 }
  failedWords: Record<string, number>;

  totalSteps: number;
  wrongAnswers: number;

  // O anki mini-tur (5 kelime) ve hangi tur olduğumuz (0, 1, 2)
  currentBatch: Word[];
  groupIndex: number;

  // Streak sistemi (yerel saat dilimi bazlı YYYY-MM-DD)
  streak: number;
  lastStreakDate: string | null;

  // Onboarding seviye belirleme testinin önerdiği seviye (kalıcı)
  userLevel: string | null;

  // Tamamlanan bölümler (kalıcı): { 'A2-11': true }
  completedChapters: Record<string, boolean>;

  // Seviye tespit testi son sonucu (kalıcı)
  placementResult: PlacementResult | null;

  // Flashcard swipe öğreticisi gösterildi mi? (kalıcı)
  hasSeenSwipeTutorial: boolean;

  // Offline TTS seslendirme tercihleri (kalıcı)
  speechAccent: SpeechAccent;
  speechSlow: boolean;

  loadChapter: (level: string, chapter: number, chapterData: { words: Word[]; reading?: Reading | null }) => void;
  addFailedWord: (wordId: string) => void;
  removeFailedWord: (wordId: string) => void;
  clearFailedWords: () => void;
  recordStepResult: (isCorrect: boolean) => void;
  resetChapterProgress: () => void;
  setCurrentBatch: (batch: Word[]) => void;
  nextGroup: () => void;
  addLearnedWord: () => void;
  resetStreak: () => void;
  resetStreakIfNewDay: () => void;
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

      userLevel: null,
      completedChapters: {},
      placementResult: null,
      hasSeenSwipeTutorial: false,

      speechAccent: 'en-US',
      speechSlow: false,

      loadChapter: (level, chapter, chapterData) => {
        const words = [...chapterData.words];
        set({
          level,
          chapter,
          words,
          reading: chapterData.reading || null,
          groupIndex: 0,
          currentBatch: [],
          totalSteps: 0,
          wrongAnswers: 0,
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

      clearFailedWords: () => set({ failedWords: {} }),

      recordStepResult: (isCorrect) =>
        set((state) => ({
          totalSteps: state.totalSteps + 1,
          wrongAnswers: isCorrect ? state.wrongAnswers : state.wrongAnswers + 1,
        })),

      resetChapterProgress: () => set({ totalSteps: 0, wrongAnswers: 0 }),

      setCurrentBatch: (batch) => set({ currentBatch: batch }),

      nextGroup: () =>
        set((state) => ({
          groupIndex: state.groupIndex + 1,
          currentBatch: [],
        })),

      addLearnedWord: () =>
        set((state) => {
          const today = getLocalDateKey();
          const isSameDay = state.lastStreakDate === today;
          return {
            streak: isSameDay ? state.streak + 1 : 1,
            lastStreakDate: today,
          };
        }),

      resetStreak: () => set({ streak: 0, lastStreakDate: getLocalDateKey() }),

      resetStreakIfNewDay: () => {
        const state = get();
        const today = getLocalDateKey();
        if (state.lastStreakDate && state.lastStreakDate !== today) {
          set({ streak: 0, lastStreakDate: today });
        }
      },

      setUserLevel: (level) => set({ userLevel: level }),

      markChapterComplete: (level, chapter) =>
        set((state) => ({
          completedChapters: { ...state.completedChapters, [`${level}-${chapter}`]: true },
        })),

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
        userLevel: state.userLevel,
        completedChapters: state.completedChapters,
        placementResult: state.placementResult,
        hasSeenSwipeTutorial: state.hasSeenSwipeTutorial,
        speechAccent: state.speechAccent,
        speechSlow: state.speechSlow,
      }),
    }
  )
);
