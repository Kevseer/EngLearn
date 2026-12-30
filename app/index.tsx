import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useVocabularyStore } from '../store/useVocabularyStore';
import { toEnUpper } from '../utils/text';
import { GROUPS_PER_CHAPTER, getChapters } from '../utils/wordHelper';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'] as const;

export default function LevelsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const userLevel = useVocabularyStore((state) => state.userLevel);
  const failedWords = useVocabularyStore((state) => state.failedWords);
  const completedChapters = useVocabularyStore((state) => state.completedChapters);
  const chapterProgress = useVocabularyStore((state) => state.chapterProgress);
  const dailyGoal = useVocabularyStore((state) => state.dailyGoal);
  const dailyWordsCount = useVocabularyStore((state) => state.dailyWordsCount);
  const syncDailyProgress = useVocabularyStore((state) => state.syncDailyProgress);
  const cycleDailyGoal = useVocabularyStore((state) => state.cycleDailyGoal);

  const hardWordCount = Object.keys(failedWords).length;
  const [selectedLevel, setSelectedLevel] = useState<string | null>(null);
  const navLockRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      navLockRef.current = false;
      syncDailyProgress();
    }, [syncDailyProgress])
  );

  useEffect(() => {
    if (userLevel) setSelectedLevel(userLevel);
  }, [userLevel]);

  const safePush = (target: Parameters<typeof router.push>[0]) => {
    if (navLockRef.current) return;
    navLockRef.current = true;
    router.push(target);
    setTimeout(() => {
      navLockRef.current = false;
    }, 600);
  };

  const handleCycleGoal = () => {
    Haptics.selectionAsync();
    cycleDailyGoal();
  };

  const goalReached = dailyGoal > 0 && dailyWordsCount >= dailyGoal;
  const goalPct = dailyGoal > 0 ? Math.min(100, Math.round((dailyWordsCount / dailyGoal) * 100)) : 0;

  const renderChapters = (level: string) => {
    const chapters = getChapters(level);
    if (chapters.length === 0) {
      return (
        <View style={styles.comingSoonBox}>
          <Text style={styles.comingSoon}>This level will be added soon.</Text>
        </View>
      );
    }

    return (
      <View style={styles.chaptersGrid}>
        {chapters.map((ch) => {
          const completed = !!completedChapters[`${level}-${ch}`];
          const progress = chapterProgress[`${level}-${ch}`];
          const inProgress =
            !!progress &&
            (progress.phase !== 'cards' || progress.groupIndex > 0 || progress.totalSteps > 0);
          const setsDone =
            progress?.phase === 'success' || progress?.phase === 'reading'
              ? GROUPS_PER_CHAPTER
              : (progress?.groupIndex ?? 0);
          return (
            <TouchableOpacity
              key={ch}
              style={[
                styles.chapterBtn,
                completed && styles.chapterBtnDone,
                inProgress && styles.chapterBtnInProgress,
              ]}
              activeOpacity={0.75}
              onPress={() =>
                safePush({
                  pathname: '/flashcards',
                  params: {
                    level,
                    chapter: String(ch),
                    ...(progress && progress.phase !== 'cards' ? { resume: '1' } : null),
                  },
                })
              }
            >
              <Text style={[styles.chapterBtnText, completed && styles.chapterBtnTextDone]}>
                Ch {ch}
              </Text>
              {completed && (
                <MaterialCommunityIcons
                  name="check-circle"
                  size={14}
                  color="#4CAF50"
                  style={styles.chapterCheck}
                />
              )}
              {inProgress && progress.phase === 'reading' && (
                <MaterialCommunityIcons
                  name="book-open-variant"
                  size={13}
                  color="#FFD700"
                  style={styles.chapterReadingIcon}
                />
              )}
              {inProgress && (
                <View style={styles.setRow}>
                  {Array.from({ length: GROUPS_PER_CHAPTER }, (_, i) => (
                    <View
                      key={i}
                      style={[
                        styles.setSegment,
                        i === setsDone && styles.setSegmentCurrent,
                        i < setsDone && styles.setSegmentDone,
                      ]}
                    />
                  ))}
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top, 20) + 16,
            paddingBottom: Math.max(insets.bottom, 24) + 36,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Ortalanmış Uygulama Logosu */}
        <Image source={require('../assets/bee.png')} style={styles.alignedBee} />

        <Text style={styles.menuTitle}>{toEnUpper('Choose Your Level')}</Text>

        {/* Günlük Kelime Hedefi Kartı (Daily Goal Bar) */}
        <View style={[styles.dailyCard, goalReached && styles.dailyCardDone]}>
          <View style={styles.dailyHeaderRow}>
            <View style={styles.dailyTitleGroup}>
              <MaterialCommunityIcons
                name={goalReached ? 'check-decagram' : 'bullseye-arrow'}
                size={22}
                color={goalReached ? '#4CAF50' : '#FFD700'}
              />
              <View>
                <Text style={styles.dailyTitle}>
                  {goalReached ? 'Daily Goal Reached!' : "Today's Goal"}
                </Text>
                <Text style={styles.dailySubtitle}>
                  <Text style={[styles.dailyCountHighlight, goalReached && { color: '#4CAF50' }]}>
                    {dailyWordsCount}
                  </Text>{' '}
                  / {dailyGoal} words learned today
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.goalTargetPill}
              onPress={handleCycleGoal}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialCommunityIcons name="tune-variant" size={13} color="#FFD700" />
              <Text style={styles.goalTargetText}>{dailyGoal}/day</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${goalPct}%`,
                  backgroundColor: goalReached ? '#4CAF50' : '#FFD700',
                },
              ]}
            />
          </View>
        </View>

        <TouchableOpacity
          style={styles.placementBtn}
          activeOpacity={0.85}
          onPress={() => safePush('/onboarding')}
        >
          <MaterialCommunityIcons name="help-circle-outline" size={24} color="#000" />
          <Text style={styles.placementBtnText}>{toEnUpper('Find My Level')}</Text>
        </TouchableOpacity>

        {userLevel && (
          <View style={styles.currentLevelPill}>
            <MaterialCommunityIcons name="star-circle" size={16} color="#FFD700" />
            <Text style={styles.currentLevelText}>Recommended Level: </Text>
            <Text style={styles.currentLevelValue}>{userLevel}</Text>
          </View>
        )}

        {hardWordCount > 0 && (
          <TouchableOpacity
            style={styles.reviewBtn}
            activeOpacity={0.85}
            onPress={() => safePush('/review')}
          >
            <MaterialCommunityIcons name="refresh" size={22} color="#FFD700" />
            <Text style={styles.reviewBtnText}>
              {toEnUpper(`Review Hard Words (${hardWordCount})`)}
            </Text>
          </TouchableOpacity>
        )}

        {LEVELS.map((lvl) => {
          const chapters = getChapters(lvl);
          const doneCount = chapters.filter((ch) => completedChapters[`${lvl}-${ch}`]).length;

          return (
            <View key={lvl}>
              <TouchableOpacity
                style={[styles.sectionCard, selectedLevel === lvl && styles.sectionCardActive]}
                activeOpacity={0.8}
                onPress={() => setSelectedLevel(selectedLevel === lvl ? null : lvl)}
              >
                <View style={styles.sectionLeft}>
                  <View style={styles.sectionTitleRow}>
                    <Text style={styles.sectionText}>{toEnUpper(`${lvl} Vocabulary`)}</Text>
                    {userLevel === lvl && (
                      <View style={styles.recommendedBadge}>
                        <Text style={styles.recommendedText}>{toEnUpper('Recommended')}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.sectionSub}>
                    Oxford Word List{doneCount > 0 ? `  ·  ${doneCount}/${chapters.length} completed` : ''}
                  </Text>
                </View>
                <MaterialCommunityIcons
                  name={selectedLevel === lvl ? 'chevron-up' : 'chevron-down'}
                  size={34}
                  color="#FFD700"
                />
              </TouchableOpacity>

              {selectedLevel === lvl && renderChapters(lvl)}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  scrollContent: { paddingHorizontal: 26 },
  alignedBee: {
    width: 148,
    height: 148,
    alignSelf: 'center',
    marginBottom: 22,
    resizeMode: 'contain',
  },
  menuTitle: {
    color: '#FFD700',
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 22,
    letterSpacing: 0.6,
  },

  dailyCard: {
    backgroundColor: '#111',
    borderRadius: 20,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#292508',
  },
  dailyCardDone: {
    borderColor: '#2E6B32',
    backgroundColor: '#0B190C',
  },
  dailyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  dailyTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  dailyTitle: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '700',
  },
  dailySubtitle: {
    color: '#888',
    fontSize: 12,
    marginTop: 2,
  },
  dailyCountHighlight: {
    color: '#FFD700',
    fontWeight: '800',
  },
  goalTargetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#1C1C1C',
    borderWidth: 1,
    borderColor: '#333',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },
  goalTargetText: {
    color: '#DDD',
    fontSize: 11,
    fontWeight: '700',
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#222',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },

  placementBtn: {
    backgroundColor: '#FFD700',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    borderRadius: 30,
    marginBottom: 26,
  },
  placementBtnText: {
    color: '#000',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 10,
  },
  currentLevelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginTop: -14,
    marginBottom: 22,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#1A1800',
    borderWidth: 1,
    borderColor: '#FFD700',
  },
  currentLevelText: { color: '#AAA', fontSize: 13, marginLeft: 6 },
  currentLevelValue: { color: '#FFD700', fontSize: 13, fontWeight: 'bold' },
  reviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 30,
    marginTop: -6,
    marginBottom: 26,
    borderWidth: 2,
    borderColor: '#FFD700',
    backgroundColor: '#1A1800',
  },
  reviewBtnText: {
    color: '#FFD700',
    fontSize: 15,
    fontWeight: 'bold',
    marginLeft: 10,
  },
  sectionCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#111',
    paddingVertical: 22,
    paddingHorizontal: 22,
    borderRadius: 24,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#222',
  },
  sectionCardActive: {
    borderColor: '#FFD700',
    backgroundColor: '#1A1800',
  },
  sectionLeft: { flex: 1, paddingRight: 8 },
  sectionText: { color: '#FFF', fontSize: 19, fontWeight: 'bold' },
  sectionSub: { color: '#777', fontSize: 13, marginTop: 4 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  recommendedBadge: {
    backgroundColor: '#FFD700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  recommendedText: { color: '#000', fontSize: 10, fontWeight: 'bold' },
  chaptersGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 18,
    paddingHorizontal: 4,
  },
  chapterBtn: {
    backgroundColor: '#222',
    width: '31%',
    paddingVertical: 15,
    borderRadius: 15,
    marginBottom: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#333',
  },
  chapterBtnDone: {
    backgroundColor: '#0E2010',
    borderColor: '#4CAF50',
  },
  chapterBtnInProgress: {
    borderColor: '#FFD700',
  },
  chapterReadingIcon: {
    position: 'absolute',
    top: 6,
    left: 6,
  },
  setRow: {
    position: 'absolute',
    bottom: 5,
    left: 14,
    right: 14,
    flexDirection: 'row',
    gap: 3,
  },
  setSegment: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#444',
  },
  setSegmentCurrent: {
    backgroundColor: '#7A6700',
  },
  setSegmentDone: {
    backgroundColor: '#FFD700',
  },
  chapterBtnText: {
    color: '#FFD700',
    fontWeight: 'bold',
    fontSize: 15,
  },
  chapterBtnTextDone: {
    color: '#4CAF50',
  },
  chapterCheck: {
    position: 'absolute',
    top: 6,
    right: 6,
  },
  comingSoonBox: {
    padding: 20,
    alignItems: 'center',
    marginBottom: 20,
  },
  comingSoon: {
    color: '#555',
    fontStyle: 'italic',
  },
});
