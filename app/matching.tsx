import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getChapterKey, useVocabularyStore } from '../store/useVocabularyStore';
import { toEnUpper } from '../utils/text';
import { GROUPS_PER_CHAPTER, getGroupWords } from '../utils/wordHelper';

interface MatchItem {
  id: string;
  text: string;
}

function shuffle<T>(array: T[]): T[] {
  const a = [...array];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function MatchingGame() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { level, chapter } = useLocalSearchParams<{ level: string; chapter: string }>();

  const currentBatch = useVocabularyStore((state) => state.currentBatch);
  const groupIndex = useVocabularyStore((state) => state.groupIndex);
  const nextGroup = useVocabularyStore((state) => state.nextGroup);
  const recordStepResult = useVocabularyStore((state) => state.recordStepResult);
  const saveChapterProgress = useVocabularyStore((state) => state.saveChapterProgress);

  const effectiveBatch = useMemo(() => {
    if (currentBatch && currentBatch.length > 0) return currentBatch;
    if (level && chapter) return getGroupWords(String(level), Number(chapter), groupIndex);
    return [];
  }, [chapter, currentBatch, groupIndex, level]);

  const [leftWords, setLeftWords] = useState<MatchItem[]>([]);
  const [rightWords, setRightWords] = useState<MatchItem[]>([]);
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const [matchedPairs, setMatchedPairs] = useState<string[]>([]);
  const [errorPair, setErrorPair] = useState<{ left: string; right: string } | null>(null);

  const isContinuingRef = useRef(false);
  const matchedRef = useRef<string[]>([]);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (effectiveBatch.length > 0) {
      const left = effectiveBatch.map((w) => ({ id: w.id, text: w.word }));
      const right = effectiveBatch.map((w) => ({ id: w.id, text: w.translation }));

      setLeftWords(shuffle(left));
      setRightWords(shuffle(right));
      const saved =
        useVocabularyStore.getState().chapterProgress[getChapterKey(String(level), String(chapter))];
      const restored =
        saved?.phase === 'matching'
          ? saved.matchedIds.filter((id) => effectiveBatch.some((w) => w.id === id))
          : [];
      matchedRef.current = restored;
      setMatchedPairs(restored);
      setSelectedLeft(null);
      setSelectedRight(null);
      setErrorPair(null);
      isContinuingRef.current = false;
    }
  }, [effectiveBatch, level, chapter]);

  // Başarı ekranından geri dönüldüğünde "Continue" ve kapatma butonu kilitli kalmasın
  useFocusEffect(
    useCallback(() => {
      isContinuingRef.current = false;
    }, [])
  );

  useEffect(() => {
    if (!selectedLeft || !selectedRight) return;

    if (selectedLeft === selectedRight) {
      recordStepResult(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (!matchedRef.current.includes(selectedLeft)) {
        matchedRef.current = [...matchedRef.current, selectedLeft];
      }
      setMatchedPairs(matchedRef.current);
      saveChapterProgress({ phase: 'matching', matchedIds: matchedRef.current });
      setSelectedLeft(null);
      setSelectedRight(null);
    } else {
      recordStepResult(false);
      saveChapterProgress({ phase: 'matching', matchedIds: matchedRef.current });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setErrorPair({ left: selectedLeft, right: selectedRight });

      errorTimerRef.current = setTimeout(() => {
        setErrorPair(null);
        setSelectedLeft(null);
        setSelectedRight(null);
      }, 450);
    }
  }, [selectedLeft, selectedRight, recordStepResult, saveChapterProgress]);

  const allMatched = leftWords.length > 0 && matchedPairs.length === leftWords.length;

  const handleSelectLeft = (id: string) => {
    if (errorPair) return;
    Haptics.selectionAsync();
    setSelectedLeft((prev) => (prev === id ? null : id));
  };

  const handleSelectRight = (id: string) => {
    if (errorPair) return;
    Haptics.selectionAsync();
    setSelectedRight((prev) => (prev === id ? null : id));
  };

  const handleContinue = () => {
    if (isContinuingRef.current) return;
    isContinuingRef.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    if (groupIndex >= GROUPS_PER_CHAPTER - 1) {
      saveChapterProgress({ phase: 'success' });
      router.push({
        pathname: '/success',
        params: { level: String(level), chapter: String(chapter) },
      });
    } else {
      nextGroup();
      saveChapterProgress({
        phase: 'cards',
        roundIds: [],
        roundDone: 0,
        roundFailedIds: [],
        matchedIds: [],
      });
      router.back();
    }
  };

  const handleExit = () => {
    if (isContinuingRef.current) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.dismissAll();
    router.push('/');
  };

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: Math.max(insets.top, 16) + 10,
          paddingBottom: Math.max(insets.bottom, 16) + 12,
        },
      ]}
    >
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={handleExit}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <MaterialCommunityIcons name="close" size={28} color="#FFF" />
        </TouchableOpacity>
        <Text style={styles.setIndicator}>
          {level} - Ch {chapter}  ·  Set {groupIndex + 1} / {GROUPS_PER_CHAPTER}
        </Text>
        <View style={{ width: 28 }} />
      </View>

      <Text style={styles.title}>{toEnUpper('Match the Words')}</Text>
      <Text style={styles.subtitle}>Tap one from each side to match</Text>

      <ScrollView
        contentContainerStyle={styles.scrollArea}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={styles.gameArea}>
          {/* SOL SÜTUN (İNGİLİZCE) */}
          <View style={styles.column}>
            {leftWords.map((item) => {
              const isMatched = matchedPairs.includes(item.id);
              const isSelected = selectedLeft === item.id;
              const isError = errorPair?.left === item.id;

              return (
                <TouchableOpacity
                  key={`left-${item.id}`}
                  disabled={isMatched || !!errorPair}
                  activeOpacity={0.8}
                  style={[
                    styles.card,
                    isSelected && styles.cardSelected,
                    isMatched && styles.cardMatched,
                    isError && styles.cardError,
                  ]}
                  onPress={() => handleSelectLeft(item.id)}
                >
                  <Text
                    style={[styles.cardText, isMatched && styles.textMatched]}
                    numberOfLines={2}
                    adjustsFontSizeToFit
                  >
                    {item.text}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* SAĞ SÜTUN (TÜRKÇE) */}
          <View style={styles.column}>
            {rightWords.map((item) => {
              const isMatched = matchedPairs.includes(item.id);
              const isSelected = selectedRight === item.id;
              const isError = errorPair?.right === item.id;

              return (
                <TouchableOpacity
                  key={`right-${item.id}`}
                  disabled={isMatched || !!errorPair}
                  activeOpacity={0.8}
                  style={[
                    styles.card,
                    isSelected && styles.cardSelected,
                    isMatched && styles.cardMatched,
                    isError && styles.cardError,
                  ]}
                  onPress={() => handleSelectRight(item.id)}
                >
                  <Text
                    style={[styles.cardText, isMatched && styles.textMatched]}
                    numberOfLines={2}
                    adjustsFontSizeToFit
                  >
                    {item.text}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </ScrollView>

      {allMatched && (
        <TouchableOpacity
          style={styles.continueBtn}
          activeOpacity={0.85}
          onPress={handleContinue}
        >
          <Text style={styles.continueText}>{toEnUpper('Continue')}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000', paddingHorizontal: 20 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  setIndicator: { color: '#888', fontSize: 13, fontWeight: '600' },
  title: { color: '#FFD700', fontSize: 26, fontWeight: 'bold', textAlign: 'center' },
  subtitle: { color: '#888', fontSize: 14, textAlign: 'center', marginBottom: 26, marginTop: 6 },
  scrollArea: { flexGrow: 1, justifyContent: 'center' },
  gameArea: { flexDirection: 'row', justifyContent: 'space-between' },
  column: { width: '48%' },

  card: {
    backgroundColor: '#111',
    paddingHorizontal: 10,
    paddingVertical: 14,
    borderRadius: 16,
    marginBottom: 14,
    borderWidth: 2,
    borderColor: '#333',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 72,
  },
  cardSelected: {
    borderColor: '#FFD700',
    backgroundColor: '#1A1800',
  },
  cardMatched: {
    borderColor: '#4CAF50',
    backgroundColor: '#0E2010',
  },
  cardError: {
    borderColor: '#F44336',
    backgroundColor: '#2A0D0D',
  },
  cardText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  textMatched: {
    color: '#4CAF50',
  },

  continueBtn: {
    backgroundColor: '#FFD700',
    paddingVertical: 18,
    borderRadius: 30,
    marginTop: 12,
    alignItems: 'center',
  },
  continueText: {
    color: '#000',
    fontSize: 17,
    fontWeight: 'bold',
  },
});
