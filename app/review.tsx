import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FlashcardItem } from '../components/FlashcardItem';
import { SwipeCardDeck, SwipeCardDeckHandle } from '../components/SwipeCardDeck';
import { Word, useVocabularyStore } from '../store/useVocabularyStore';
import { stopSpeech } from '../utils/speech';
import { toEnUpper } from '../utils/text';
import { getHardWordsSorted } from '../utils/wordHelper';

interface ReviewUndoEntry {
  cardIndex: number;
  cardId: string;
  direction: -1 | 1;
  prevFailCount: number | undefined;
}

export default function ReviewScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const failedWords = useVocabularyStore((state) => state.failedWords);
  const removeFailedWord = useVocabularyStore((state) => state.removeFailedWord);
  const addFailedWord = useVocabularyStore((state) => state.addFailedWord);
  const restoreFailedWordCount = useVocabularyStore((state) => state.restoreFailedWordCount);

  // En çok hata yapılan kelimeleri en üstte sırala (Smart Spaced-Review Sorting)
  const [failSnapshot, setFailSnapshot] = useState<Record<string, number>>(() => ({
    ...failedWords,
  }));
  const [deck, setDeck] = useState<Word[]>(() => getHardWordsSorted(failedWords));
  const [roundCounter, setRoundCounter] = useState(0);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [masteredCount, setMasteredCount] = useState(0);
  const [canUndo, setCanUndo] = useState(false);
  const [done, setDone] = useState(false);

  const deckRef = useRef<SwipeCardDeckHandle>(null);
  const undoStackRef = useRef<ReviewUndoEntry[]>([]);
  const isClosingRef = useRef(false);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  const handleSwipeRight = useCallback(
    (card: Word, index: number) => {
      stopSpeech();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const prevFailCount = useVocabularyStore.getState().failedWords[card.id];
      removeFailedWord(card.id);

      undoStackRef.current.push({
        cardIndex: index,
        cardId: card.id,
        direction: 1,
        prevFailCount,
      });
      setCanUndo(true);
      setMasteredCount((c) => c + 1);
      setReviewedCount((c) => c + 1);
    },
    [removeFailedWord]
  );

  const handleSwipeLeft = useCallback(
    (card: Word, index: number) => {
      stopSpeech();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const prevFailCount = useVocabularyStore.getState().failedWords[card.id];
      addFailedWord(card.id);

      undoStackRef.current.push({
        cardIndex: index,
        cardId: card.id,
        direction: -1,
        prevFailCount,
      });
      setCanUndo(true);
      setReviewedCount((c) => c + 1);
    },
    [addFailedWord]
  );

  const handleUndo = () => {
    if (undoStackRef.current.length === 0) return;
    const last = undoStackRef.current[undoStackRef.current.length - 1];
    const ok = deckRef.current?.undoToCard(last.cardIndex, last.direction);
    if (!ok) return;

    stopSpeech();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    undoStackRef.current.pop();
    setCanUndo(undoStackRef.current.length > 0);

    restoreFailedWordCount(last.cardId, last.prevFailCount);
    if (last.direction === 1) {
      setMasteredCount((c) => Math.max(0, c - 1));
    }
    setReviewedCount((c) => Math.max(0, c - 1));
  };

  const handleFinish = () => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    stopSpeech();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.back();
  };

  const handlePracticeRemaining = () => {
    const latestFailed = useVocabularyStore.getState().failedWords;
    const nextWords = getHardWordsSorted(latestFailed);
    if (nextWords.length === 0) {
      handleFinish();
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    undoStackRef.current = [];
    setCanUndo(false);
    setFailSnapshot({ ...latestFailed });
    setDeck(nextWords);
    setReviewedCount(0);
    setMasteredCount(0);
    setDone(false);
    setRoundCounter((prev) => prev + 1);
  };

  const remainingHardCount = Object.keys(failedWords).length;
  const progressPct = deck.length > 0 ? Math.min(100, Math.round((reviewedCount / deck.length) * 100)) : 0;

  if (deck.length === 0) {
    return (
      <View
        style={[
          styles.emptyContainer,
          {
            paddingTop: Math.max(insets.top, 20) + 20,
            paddingBottom: Math.max(insets.bottom, 20) + 20,
          },
        ]}
      >
        <MaterialCommunityIcons name="check-circle-outline" size={84} color="#4CAF50" />
        <Text style={styles.emptyTitle}>No words to review!</Text>
        <Text style={styles.emptySub}>
          Words you mark as &quot;Don&apos;t Know&quot; during study sessions will appear here, prioritized by difficulty.
        </Text>
        <TouchableOpacity style={styles.finishBtn} onPress={handleFinish}>
          <Text style={styles.finishBtnText}>{toEnUpper('Back')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Üst Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 8 }]}>
        <TouchableOpacity
          onPress={handleFinish}
          style={styles.closeBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <MaterialCommunityIcons name="close" size={28} color="#FFF" />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Review · Hard Words</Text>
          {!done && (
            <Text style={styles.headerSub}>
              Priority Order  ·  {Math.min(reviewedCount + 1, deck.length)} / {deck.length}
            </Text>
          )}
        </View>

        <View style={{ width: 38 }} />
      </View>

      {!done ? (
        <>
          <View style={styles.progressTrackWrap}>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
            </View>
          </View>

          <View style={styles.deckWrapper}>
            <SwipeCardDeck
              ref={deckRef}
              cards={deck}
              deckKey={`review-deck-${roundCounter}`}
              leftLabel={toEnUpper('Still Hard')}
              rightLabel={toEnUpper('Got It')}
              onSwipeLeft={handleSwipeLeft}
              onSwipeRight={handleSwipeRight}
              onSwipedAll={() => setDone(true)}
              renderCard={(card, _idx, isTop) => (
                <FlashcardItem
                  card={card}
                  isTopCard={isTop}
                  missedCount={failSnapshot[card.id] || 1}
                />
              )}
            />
          </View>

          <View style={[styles.footerArea, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[styles.actionBtn, styles.actionBtnNo]}
                activeOpacity={0.8}
                onPress={() => deckRef.current?.swipeLeft()}
              >
                <MaterialCommunityIcons name="refresh" size={20} color="#F44336" />
                <Text style={[styles.actionBtnText, { color: '#F44336' }]}>
                  {toEnUpper('Still Hard')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.undoBtn, !canUndo && styles.undoBtnDisabled]}
                disabled={!canUndo}
                activeOpacity={0.75}
                onPress={handleUndo}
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
                onPress={() => deckRef.current?.swipeRight()}
              >
                <MaterialCommunityIcons name="check" size={20} color="#4CAF50" />
                <Text style={[styles.actionBtnText, { color: '#4CAF50' }]}>
                  {toEnUpper('Got It')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </>
      ) : (
        <View
          style={[
            styles.emptyContainer,
            { paddingBottom: Math.max(insets.bottom, 24) + 20 },
          ]}
        >
          <MaterialCommunityIcons name="trophy-award" size={84} color="#FFD700" />
          <Text style={styles.emptyTitle}>Review Complete!</Text>
          <Text style={styles.emptySub}>
            You mastered {masteredCount} of {deck.length} reviewed words.
            {remainingHardCount > 0
              ? ` ${remainingHardCount} word${remainingHardCount === 1 ? '' : 's'} still left to practice.`
              : ' Your hard words list is now completely clear!'}
          </Text>

          {remainingHardCount > 0 && (
            <TouchableOpacity style={styles.retryBtn} onPress={handlePracticeRemaining}>
              <MaterialCommunityIcons name="refresh" size={20} color="#FFD700" />
              <Text style={styles.retryBtnText}>
                {toEnUpper(`Practice Remaining (${remainingHardCount})`)}
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.finishBtn} onPress={handleFinish}>
            <Text style={styles.finishBtnText}>{toEnUpper('Done')}</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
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
  headerCenter: { alignItems: 'center' },
  headerTitle: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  headerSub: { color: '#888', fontSize: 12, marginTop: 3 },

  progressTrackWrap: {
    paddingHorizontal: 24,
    marginBottom: 4,
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: '#1E1E1E',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: '#FFD700',
  },

  deckWrapper: { flex: 1, marginVertical: 4 },

  footerArea: {
    paddingHorizontal: 20,
    paddingTop: 10,
  },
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

  emptyContainer: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 36,
  },
  emptyTitle: { color: '#FFF', fontSize: 26, fontWeight: 'bold', marginTop: 20, textAlign: 'center' },
  emptySub: {
    color: '#999',
    fontSize: 15,
    marginTop: 12,
    textAlign: 'center',
    lineHeight: 22,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 28,
    paddingVertical: 15,
    paddingHorizontal: 28,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: '#FFD700',
    backgroundColor: '#1A1800',
  },
  retryBtnText: { color: '#FFD700', fontSize: 14, fontWeight: 'bold' },
  finishBtn: {
    backgroundColor: '#FFD700',
    paddingVertical: 16,
    paddingHorizontal: 56,
    borderRadius: 30,
    marginTop: 16,
  },
  finishBtnText: { color: '#000', fontSize: 16, fontWeight: 'bold' },
});
