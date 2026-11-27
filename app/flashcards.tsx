import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FlashcardItem } from '../components/FlashcardItem';
import { SwipeCardDeck, SwipeCardDeckHandle } from '../components/SwipeCardDeck';
import { Word, useVocabularyStore } from '../store/useVocabularyStore';
import { stopSpeech } from '../utils/speech';
import { toEnUpper } from '../utils/text';
import { GROUPS_PER_CHAPTER, GROUP_SIZE, getChapterReading, getChapterWords } from '../utils/wordHelper';

interface UndoHistoryEntry {
  cardIndex: number;
  card: Word;
  direction: -1 | 1;
  prevStreak: number;
  prevFailedCount: number | undefined;
  wasNewlyCountedDaily: boolean;
  wasPushedToRoundFailed: boolean;
}

export default function FlashcardsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { level, chapter } = useLocalSearchParams<{ level: string; chapter: string }>();

  const loadChapter = useVocabularyStore((state) => state.loadChapter);
  const words = useVocabularyStore((state) => state.words);
  const failedWords = useVocabularyStore((state) => state.failedWords);
  const addFailedWord = useVocabularyStore((state) => state.addFailedWord);
  const recordStepResult = useVocabularyStore((state) => state.recordStepResult);
  const setCurrentBatch = useVocabularyStore((state) => state.setCurrentBatch);
  const groupIndex = useVocabularyStore((state) => state.groupIndex);
  const addLearnedWord = useVocabularyStore((state) => state.addLearnedWord);
  const undoFlashcardStep = useVocabularyStore((state) => state.undoFlashcardStep);
  const resetStreak = useVocabularyStore((state) => state.resetStreak);
  const resetStreakIfNewDay = useVocabularyStore((state) => state.resetStreakIfNewDay);
  const streak = useVocabularyStore((state) => state.streak);
  const hasSeenSwipeTutorial = useVocabularyStore((state) => state.hasSeenSwipeTutorial);
  const setSwipeTutorialSeen = useVocabularyStore((state) => state.setSwipeTutorialSeen);

  const [deck, setDeck] = useState<Word[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [roundCounter, setRoundCounter] = useState(0);
  const [swipedInRound, setSwipedInRound] = useState(0);
  const [canUndo, setCanUndo] = useState(false);

  const [showTutorial, setShowTutorial] = useState(!hasSeenSwipeTutorial);
  const [showHint, setShowHint] = useState(true);
  const tutorialAnim = useRef(new Animated.Value(0)).current;

  const failedCardsRef = useRef<Word[]>([]);
  const undoStackRef = useRef<UndoHistoryEntry[]>([]);
  const deckRef = useRef<SwipeCardDeckHandle>(null);
  const isNavigatingRef = useRef(false);
  const activeGroupRef = useRef(-1);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  useEffect(() => {
    if (level && chapter && !isLoaded) {
      resetStreakIfNewDay();
      const chapterNumber = Number(chapter);
      const chapterWords = getChapterWords(String(level), chapterNumber);
      const chapterReading = getChapterReading(String(level), chapterNumber);

      if (chapterWords && chapterWords.length > 0) {
        loadChapter(String(level), chapterNumber, {
          words: chapterWords,
          reading: chapterReading,
        });
        setIsLoaded(true);
      }
    }
  }, [level, chapter, isLoaded, loadChapter, resetStreakIfNewDay]);

  useEffect(() => {
    if (isLoaded && words.length > 0) {
      const startIdx = groupIndex * GROUP_SIZE;
      const groupWords = words.slice(startIdx, startIdx + GROUP_SIZE);

      if (groupWords.length > 0) {
        failedCardsRef.current = [];
        undoStackRef.current = [];
        setCanUndo(false);
        isNavigatingRef.current = false;
        activeGroupRef.current = groupIndex;
        setDeck([...groupWords]);
        setSwipedInRound(0);
        setRoundCounter((prev) => prev + 1);
      }
    }
  }, [isLoaded, words, groupIndex]);

  useFocusEffect(
    useCallback(() => {
      if (isNavigatingRef.current && isLoaded && words.length > 0 && activeGroupRef.current === groupIndex) {
        isNavigatingRef.current = false;
        const startIdx = groupIndex * GROUP_SIZE;
        const groupWords = words.slice(startIdx, startIdx + GROUP_SIZE);
        if (groupWords.length > 0) {
          failedCardsRef.current = [];
          undoStackRef.current = [];
          setCanUndo(false);
          setDeck([...groupWords]);
          setSwipedInRound(0);
          setRoundCounter((prev) => prev + 1);
        }
      }
    }, [isLoaded, words, groupIndex])
  );

  useEffect(() => {
    if (!showTutorial) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(tutorialAnim, {
          toValue: 1,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(tutorialAnim, {
          toValue: -1,
          duration: 1300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(tutorialAnim, {
          toValue: 0,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [showTutorial, tutorialAnim]);

  const handleClose = () => {
    stopSpeech();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  };

  const handleSwipeLeft = useCallback(
    (card: Word, index: number) => {
      stopSpeech();
      if (showHint) setShowHint(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);

      const snapshotState = useVocabularyStore.getState();
      const prevStreak = snapshotState.streak;
      const prevFailedCount = snapshotState.failedWords[card.id];

      const alreadyInRoundFailed = failedCardsRef.current.some((c) => c.id === card.id);
      if (!alreadyInRoundFailed) {
        failedCardsRef.current.push(card);
      }

      recordStepResult(false);
      resetStreak();
      addFailedWord(card.id);

      undoStackRef.current.push({
        cardIndex: index,
        card,
        direction: -1,
        prevStreak,
        prevFailedCount,
        wasNewlyCountedDaily: false,
        wasPushedToRoundFailed: !alreadyInRoundFailed,
      });
      setCanUndo(true);
      setSwipedInRound((c) => c + 1);
    },
    [addFailedWord, recordStepResult, resetStreak, showHint]
  );

  const handleSwipeRight = useCallback(
    (card: Word, index: number) => {
      stopSpeech();
      if (showHint) setShowHint(false);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      const snapshotState = useVocabularyStore.getState();
      const prevStreak = snapshotState.streak;
      const prevFailedCount = snapshotState.failedWords[card.id];

      recordStepResult(true);
      const wasNewlyCountedDaily = addLearnedWord(card.id);

      undoStackRef.current.push({
        cardIndex: index,
        card,
        direction: 1,
        prevStreak,
        prevFailedCount,
        wasNewlyCountedDaily,
        wasPushedToRoundFailed: false,
      });
      setCanUndo(true);
      setSwipedInRound((c) => c + 1);
    },
    [addLearnedWord, recordStepResult, showHint]
  );

  const handleUndo = () => {
    if (isNavigatingRef.current || undoStackRef.current.length === 0) return;
    const last = undoStackRef.current[undoStackRef.current.length - 1];
    const restored = deckRef.current?.undoToCard(last.cardIndex, last.direction);
    if (!restored) return;

    stopSpeech();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    undoStackRef.current.pop();
    setCanUndo(undoStackRef.current.length > 0);

    if (last.wasPushedToRoundFailed) {
      failedCardsRef.current = failedCardsRef.current.filter((c) => c.id !== last.card.id);
    }

    undoFlashcardStep({
      wasRight: last.direction === 1,
      wordId: last.card.id,
      prevStreak: last.prevStreak,
      prevFailedCount: last.prevFailedCount,
      wasNewlyCountedDaily: last.wasNewlyCountedDaily,
    });

    setSwipedInRound((c) => Math.max(0, c - 1));
  };

  const handleSwipedAll = useCallback(() => {
    stopSpeech();
    if (failedCardsRef.current.length > 0) {
      const remaining = [...failedCardsRef.current];
      failedCardsRef.current = [];
      undoStackRef.current = [];
      setCanUndo(false);
      setDeck(remaining);
      setSwipedInRound(0);
      setRoundCounter((prev) => prev + 1);
      return;
    }

    if (isNavigatingRef.current) return;
    isNavigatingRef.current = true;
    undoStackRef.current = [];
    setCanUndo(false);

    const startIdx = groupIndex * GROUP_SIZE;
    const groupWords = words.slice(startIdx, startIdx + GROUP_SIZE);
    setCurrentBatch(groupWords);

    router.push({
      pathname: '/matching',
      params: { level: String(level), chapter: String(chapter) },
    });
  }, [chapter, groupIndex, level, router, setCurrentBatch, words]);

  const handleKnowButton = () => {
    if (showHint) setShowHint(false);
    deckRef.current?.swipeRight();
  };

  const handleDontKnowButton = () => {
    if (showHint) setShowHint(false);
    deckRef.current?.swipeLeft();
  };

  const dismissTutorial = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setShowTutorial(false);
    setSwipeTutorialSeen();
  };

  if (deck.length === 0) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Preparing cards...</Text>
      </View>
    );
  }

  const totalSets = Math.max(1, Math.min(GROUPS_PER_CHAPTER, Math.ceil(words.length / GROUP_SIZE)));
  const currentCardDisplay = Math.min(swipedInRound + 1, deck.length);
  const currentSetProgressPct = Math.min(100, Math.round((swipedInRound / deck.length) * 100));

  return (
    <View style={styles.container}>
      {/* Üst Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 8 }]}>
        <TouchableOpacity
          onPress={handleClose}
          style={styles.closeBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <MaterialCommunityIcons name="close" size={28} color="#FFF" />
        </TouchableOpacity>

        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle}>
            {level} - Chapter {chapter}
          </Text>
          <Text style={styles.headerSubtitle}>
            Set {groupIndex + 1} / {totalSets}  ·  Card {currentCardDisplay} / {deck.length}
          </Text>
        </View>

        <View style={styles.streakBox}>
          <MaterialCommunityIcons name="fire" size={20} color="#FFD700" />
          <Text style={styles.streakText}>{streak}</Text>
        </View>
      </View>

      {/* Bölüm İçi 3-Set İlerleme Çubuğu (Chapter Progress Bar) */}
      <View style={styles.chapterProgressRow}>
        {Array.from({ length: totalSets }, (_, idx) => {
          const isCompletedSet = idx < groupIndex;
          const isCurrentSet = idx === groupIndex;
          const fillPct = isCompletedSet ? 100 : isCurrentSet ? currentSetProgressPct : 0;

          return (
            <View key={`seg-${idx}`} style={styles.segmentTrack}>
              <View
                style={[
                  styles.segmentFill,
                  {
                    width: `${fillPct}%`,
                    backgroundColor: isCompletedSet ? '#4CAF50' : '#FFD700',
                  },
                ]}
              />
            </View>
          );
        })}
      </View>

      {/* Orta Kart Destesi */}
      <View style={styles.deckWrapper}>
        <SwipeCardDeck
          ref={deckRef}
          cards={deck}
          deckKey={`${level}-${chapter}-g${groupIndex}-r${roundCounter}`}
          leftLabel={toEnUpper('Again')}
          rightLabel={toEnUpper('I Know')}
          onSwipeLeft={handleSwipeLeft}
          onSwipeRight={handleSwipeRight}
          onSwipedAll={handleSwipedAll}
          renderCard={(card, _idx, isTop) => {
            const failCnt = failedWords[card.id] || 0;
            return (
              <FlashcardItem
                card={card}
                isTopCard={isTop}
                missedCount={failCnt >= 2 ? failCnt : 0}
              />
            );
          }}
        />
      </View>

      {/* Alt Alan: İpucu + DON'T KNOW / UNDO / I KNOW */}
      <View style={[styles.footerArea, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={styles.hintSlot}>
          {showHint && !showTutorial ? (
            <Text style={styles.hintText}>← Don&apos;t know   ·   Know →</Text>
          ) : null}
        </View>

        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.actionBtn, styles.actionBtnNo]}
            activeOpacity={0.8}
            onPress={handleDontKnowButton}
          >
            <MaterialCommunityIcons name="close" size={20} color="#F44336" />
            <Text style={[styles.actionBtnText, { color: '#F44336' }]}>
              {toEnUpper("Don't Know")}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.undoBtn, !canUndo && styles.undoBtnDisabled]}
            disabled={!canUndo}
            activeOpacity={0.75}
            onPress={handleUndo}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <MaterialCommunityIcons
              name="undo-variant"
              size={22}
              color={canUndo ? '#FFD700' : '#444'}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, styles.actionBtnYes]}
            activeOpacity={0.8}
            onPress={handleKnowButton}
          >
            <MaterialCommunityIcons name="check" size={20} color="#4CAF50" />
            <Text style={[styles.actionBtnText, { color: '#4CAF50' }]}>
              {toEnUpper('I Know')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Tek seferlik swipe öğreticisi */}
      {showTutorial && (
        <View style={styles.tutorialOverlay}>
          <Text style={styles.tutorialTitle}>How to study</Text>
          <Animated.View
            style={[
              styles.tutorialCard,
              {
                transform: [
                  {
                    translateX: tutorialAnim.interpolate({
                      inputRange: [-1, 1],
                      outputRange: [-40, 40],
                    }),
                  },
                  {
                    rotate: tutorialAnim.interpolate({
                      inputRange: [-1, 1],
                      outputRange: ['-8deg', '8deg'],
                    }),
                  },
                ],
              },
            ]}
          >
            <MaterialCommunityIcons name="gesture-swipe-horizontal" size={56} color="#FFD700" />
          </Animated.View>
          <View style={styles.tutorialRow}>
            <View style={styles.tutorialHintItem}>
              <MaterialCommunityIcons name="arrow-left-bold" size={20} color="#F44336" />
              <Text style={styles.tutorialHintText}>Swipe left if you don&apos;t know it</Text>
            </View>
            <View style={styles.tutorialHintItem}>
              <MaterialCommunityIcons name="arrow-right-bold" size={20} color="#4CAF50" />
              <Text style={styles.tutorialHintText}>Swipe right if you know it</Text>
            </View>
          </View>
          <Text style={styles.tutorialNote}>
            Tap the speaker icon to hear pronunciation, tap the card to flip it, or use Undo if you swipe by mistake.
          </Text>
          <TouchableOpacity style={styles.tutorialBtn} onPress={dismissTutorial}>
            <Text style={styles.tutorialBtnText}>{toEnUpper('Got It')}</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  loadingContainer: { flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' },
  loadingText: { color: '#FFD700', fontSize: 18, fontWeight: '600' },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingBottom: 10,
    alignItems: 'center',
    zIndex: 10,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerInfo: { alignItems: 'center' },
  headerTitle: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  headerSubtitle: { color: '#888', fontSize: 12, marginTop: 3 },
  streakBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A1A1A',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#292929',
  },
  streakText: { color: '#FFD700', fontWeight: 'bold', marginLeft: 5, fontSize: 14 },

  chapterProgressRow: {
    flexDirection: 'row',
    paddingHorizontal: 24,
    gap: 8,
    marginBottom: 4,
  },
  segmentTrack: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#1E1E1E',
    overflow: 'hidden',
  },
  segmentFill: {
    height: '100%',
    borderRadius: 3,
  },

  deckWrapper: {
    flex: 1,
    marginVertical: 4,
  },

  footerArea: {
    paddingHorizontal: 20,
    paddingTop: 2,
  },
  hintSlot: {
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  hintText: { color: '#777', fontSize: 13, fontWeight: '600' },

  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    borderRadius: 30,
    borderWidth: 2,
  },
  actionBtnNo: { borderColor: '#F44336', backgroundColor: '#240B0B' },
  actionBtnYes: { borderColor: '#4CAF50', backgroundColor: '#0C1E0E' },
  actionBtnText: { fontSize: 13, fontWeight: 'bold', marginLeft: 6 },

  undoBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#1A1800',
    borderWidth: 1.5,
    borderColor: '#FFD700',
    alignItems: 'center',
    justifyContent: 'center',
  },
  undoBtnDisabled: {
    backgroundColor: '#111',
    borderColor: '#252525',
  },

  tutorialOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.93)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 35,
    zIndex: 50,
  },
  tutorialTitle: { color: '#FFF', fontSize: 26, fontWeight: 'bold', marginBottom: 40 },
  tutorialCard: {
    width: 120,
    height: 150,
    borderRadius: 24,
    backgroundColor: '#0D0D0D',
    borderWidth: 2,
    borderColor: '#FFD700',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 45,
  },
  tutorialRow: { width: '100%', gap: 16, marginBottom: 30 },
  tutorialHintItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  tutorialHintText: { color: '#DDD', fontSize: 16 },
  tutorialNote: {
    color: '#888',
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 35,
    paddingHorizontal: 10,
    lineHeight: 20,
  },
  tutorialBtn: {
    backgroundColor: '#FFD700',
    paddingVertical: 16,
    paddingHorizontal: 70,
    borderRadius: 30,
  },
  tutorialBtnText: { color: '#000', fontSize: 16, fontWeight: 'bold' },
});
