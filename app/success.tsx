import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef } from 'react';
import { Dimensions, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
// @ts-ignore
import ConfettiCannon from 'react-native-confetti-cannon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useVocabularyStore } from '../store/useVocabularyStore';
import { toEnUpper } from '../utils/text';
import { getChapterWords } from '../utils/wordHelper';

const { width } = Dimensions.get('window');

export default function SuccessScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { level, chapter } = useLocalSearchParams<{ level: string; chapter: string }>();
  const totalSteps = useVocabularyStore((state) => state.totalSteps);
  const wrongAnswers = useVocabularyStore((state) => state.wrongAnswers);

  const saveChapterProgress = useVocabularyStore((state) => state.saveChapterProgress);

  const navLockRef = useRef(false);

  const chapterWords = level && chapter ? getChapterWords(String(level), Number(chapter)) : [];
  const wordCount = chapterWords.length;
  const accuracy =
    totalSteps === 0
      ? 100
      : Math.max(0, Math.min(100, Math.round(((totalSteps - wrongAnswers) / totalSteps) * 100)));

  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, []);

  useEffect(() => {
    const { level: activeLevel, chapter: activeChapter } = useVocabularyStore.getState();
    if (activeLevel === level && activeChapter === Number(chapter)) {
      saveChapterProgress({ phase: 'success' });
    }
  }, [level, chapter, saveChapterProgress]);

  const handleGoToStory = () => {
    if (navLockRef.current) return;
    navLockRef.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({
      pathname: '/reading',
      params: { level: String(level), chapter: String(chapter) },
    });
    setTimeout(() => {
      navLockRef.current = false;
    }, 600);
  };

  const handleBackToMenu = () => {
    if (navLockRef.current) return;
    navLockRef.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.dismissAll();
    router.push('/');
  };

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: Math.max(insets.top, 20) + 16,
          paddingBottom: Math.max(insets.bottom, 20) + 16,
        },
      ]}
    >
      <ConfettiCannon
        count={120}
        origin={{ x: width / 2, y: -20 }}
        autoStart
        fadeOut
        fallSpeed={2800}
        explosionSpeed={350}
        colors={['#FFD700', '#4CAF50', '#FFF', '#FF8C00', '#00BCD4']}
      />

      <View style={styles.content}>
        <View style={styles.iconCircle}>
          <MaterialCommunityIcons name="trophy-award" size={80} color="#FFD700" />
        </View>

        <Text style={styles.title}>{toEnUpper('Awesome Job!')}</Text>
        <Text style={styles.subtitle}>
          You have successfully learned all the words for {level} - Chapter {chapter}.
        </Text>

        <View style={styles.statsContainer}>
          <View style={styles.statBox}>
            <MaterialCommunityIcons name="target" size={28} color="#4CAF50" />
            <Text style={styles.statValue}>{accuracy}%</Text>
            <Text style={styles.statLabel}>Accuracy</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.statBox}>
            <MaterialCommunityIcons name="fire" size={28} color="#FFD700" />
            <Text style={styles.statValue}>+{wordCount}</Text>
            <Text style={styles.statLabel}>Words</Text>
          </View>
        </View>
      </View>

      <View style={styles.footer}>
        <TouchableOpacity style={styles.storyBtn} activeOpacity={0.85} onPress={handleGoToStory}>
          <Text style={styles.storyBtnText}>{toEnUpper('Go to Story')}</Text>
          <MaterialCommunityIcons name="arrow-right-thick" size={24} color="#000" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuBtn} activeOpacity={0.8} onPress={handleBackToMenu}>
          <Text style={styles.menuBtnText}>{toEnUpper('Back to Menu')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000', paddingHorizontal: 28 },
  content: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  iconCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: '#1A1800',
    borderWidth: 2,
    borderColor: '#FFD700',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 30,
  },

  title: { color: '#FFF', fontSize: 32, fontWeight: '900', marginBottom: 15, textAlign: 'center' },
  subtitle: {
    color: '#AAA',
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 40,
    paddingHorizontal: 16,
  },

  statsContainer: {
    flexDirection: 'row',
    backgroundColor: '#111',
    borderRadius: 20,
    padding: 20,
    width: '100%',
    justifyContent: 'space-around',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#222',
  },
  statBox: { alignItems: 'center', flex: 1 },
  statValue: { color: '#FFF', fontSize: 24, fontWeight: 'bold', marginTop: 10 },
  statLabel: { color: '#888', fontSize: 14, marginTop: 5 },
  divider: { width: 1, height: '80%', backgroundColor: '#333' },

  footer: { paddingTop: 12 },

  storyBtn: {
    backgroundColor: '#FFD700',
    paddingVertical: 18,
    borderRadius: 30,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  storyBtnText: { color: '#000', fontSize: 17, fontWeight: 'bold', marginRight: 10 },

  menuBtn: {
    paddingVertical: 17,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: '#333',
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuBtnText: { color: '#888', fontSize: 15, fontWeight: 'bold' },
});
