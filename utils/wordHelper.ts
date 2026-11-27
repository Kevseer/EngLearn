import type { Word } from '../store/useVocabularyStore';
// @ts-ignore
import A1Data from '../assets/data/A1.json';
// @ts-ignore
import A2Data from '../assets/data/A2.json';
// @ts-ignore
import B1Data from '../assets/data/B1.json';
// @ts-ignore
import B2Data from '../assets/data/B2.json';
// @ts-ignore
import C1Data from '../assets/data/C1.json';

export const CHAPTER_SIZE = 15;
export const GROUP_SIZE = 5;
export const GROUPS_PER_CHAPTER = CHAPTER_SIZE / GROUP_SIZE; // = 3

const levelDataMap: Record<string, { words?: Word[]; readings?: { chapter?: number; title?: string; text?: string; translation?: string }[] }> = {
  A1: A1Data,
  A2: A2Data,
  B1: B1Data,
  B2: B2Data,
  C1: C1Data,
};

export function getLevelWords(level: string): Word[] {
  const data = levelDataMap[level];
  if (!data || !data.words) return [];

  const uniqueWordsMap = new Map<string, Word>();
  data.words.forEach((item: Word) => {
    const wordKey = item.word.toLowerCase();
    if (!uniqueWordsMap.has(wordKey)) {
      uniqueWordsMap.set(wordKey, item);
    }
  });

  return Array.from(uniqueWordsMap.values());
}

export function getChapters(level: string): number[] {
  const words = getLevelWords(level);
  const numChapters = Math.ceil(words.length / CHAPTER_SIZE);
  return Array.from({ length: numChapters }, (_, i) => i + 1);
}

export function getWordsByIds(ids: string[]): Word[] {
  if (!ids || ids.length === 0) return [];
  const byLevel: Record<string, Set<string>> = {};
  for (const id of ids) {
    const level = id.split('-')[0];
    if (!byLevel[level]) byLevel[level] = new Set();
    byLevel[level].add(id);
  }
  const result: Word[] = [];
  for (const level of Object.keys(byLevel)) {
    const data = levelDataMap[level];
    if (!data || !data.words) continue;
    for (const w of data.words) {
      if (byLevel[level].has(w.id)) result.push(w);
    }
  }
  return result;
}

/**
 * Zor kelimeleri hata sayısına göre azalan sırada (en çok hata yapılan en üstte) döndürür.
 */
export function getHardWordsSorted(failedWords: Record<string, number>): Word[] {
  const ids = Object.keys(failedWords);
  if (ids.length === 0) return [];
  const words = getWordsByIds(ids);
  return words.sort((a, b) => {
    const diff = (failedWords[b.id] || 0) - (failedWords[a.id] || 0);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });
}

export function getChapterWords(level: string, chapter: number): Word[] {
  const words = getLevelWords(level);
  const startIndex = (chapter - 1) * CHAPTER_SIZE;
  return words.slice(startIndex, startIndex + CHAPTER_SIZE);
}

export function getChapterGroups(level: string, chapter: number): Word[][] {
  const words = getChapterWords(level, chapter);
  const groups: Word[][] = [];
  for (let i = 0; i < words.length; i += GROUP_SIZE) {
    groups.push(words.slice(i, i + GROUP_SIZE));
  }
  return groups;
}

export function getGroupWords(level: string, chapter: number, groupIndex: number): Word[] {
  const words = getChapterWords(level, chapter);
  const startIndex = groupIndex * GROUP_SIZE;
  return words.slice(startIndex, startIndex + GROUP_SIZE);
}

export function getChapterReading(level: string, chapter: number) {
  const data = levelDataMap[level];
  const readings = data && data.readings;
  const r = readings && readings[chapter - 1];

  if (r && r.text) {
    return {
      title: r.title || `${level} Chapter ${chapter} - Reading Practice`,
      text: r.text,
      translation: r.translation || '',
    };
  }

  const words = getChapterWords(level, chapter);
  if (!words || words.length === 0) {
    return {
      title: `${level} Chapter ${chapter}`,
      text: 'No reading available for this chapter.',
      translation: 'Bu bölüm için okuma parçası yok.',
    };
  }
  return {
    title: `${level} Chapter ${chapter} - Reading Practice`,
    text: words.map((w) => w.sentence).join(' '),
    translation: words.map((w) => `${w.word} = ${w.translation}`).join(' · '),
  };
}
