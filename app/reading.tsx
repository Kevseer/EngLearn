import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useVocabularyStore } from '../store/useVocabularyStore';
import { speakEnglish, stopSpeech } from '../utils/speech';
import { toEnUpper } from '../utils/text';
import { getChapterReading } from '../utils/wordHelper';

export default function ReadingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { level, chapter } = useLocalSearchParams<{ level: string; chapter: string }>();

  const storeReading = useVocabularyStore((state) => state.reading);
  const markChapterComplete = useVocabularyStore((state) => state.markChapterComplete);
  const speechAccent = useVocabularyStore((state) => state.speechAccent);
  const speechSlow = useVocabularyStore((state) => state.speechSlow);
  const toggleSpeechAccent = useVocabularyStore((state) => state.toggleSpeechAccent);
  const toggleSpeechSlow = useVocabularyStore((state) => state.toggleSpeechSlow);

  const [showTranslation, setShowTranslation] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const isFinishingRef = useRef(false);

  const reading = useMemo(() => {
    if (storeReading && storeReading.text) return storeReading;
    if (level && chapter) return getChapterReading(String(level), Number(chapter));
    return null;
  }, [chapter, level, storeReading]);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  const handleFinish = () => {
    if (isFinishingRef.current) return;
    isFinishingRef.current = true;
    stopSpeech();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (level && chapter) markChapterComplete(String(level), Number(chapter));
    router.dismissAll();
    router.push('/');
  };

  const toggleTranslation = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setShowTranslation((prev) => !prev);
  };

  const handleToggleReadAloud = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (isSpeaking) {
      stopSpeech();
      setIsSpeaking(false);
      return;
    }
    if (!reading?.text) return;
    setIsSpeaking(true);
    speakEnglish(reading.text, {
      accent: speechAccent,
      slow: speechSlow,
      onDone: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  };

  const handleAccentSwitch = () => {
    Haptics.selectionAsync();
    toggleSpeechAccent();
    if (isSpeaking && reading?.text) {
      const nextAccent = speechAccent === 'en-US' ? 'en-GB' : 'en-US';
      speakEnglish(reading.text, {
        accent: nextAccent,
        slow: speechSlow,
        onDone: () => setIsSpeaking(false),
        onError: () => setIsSpeaking(false),
      });
    }
  };

  const handleSlowSwitch = () => {
    Haptics.selectionAsync();
    toggleSpeechSlow();
    if (isSpeaking && reading?.text) {
      const nextSlow = !speechSlow;
      speakEnglish(reading.text, {
        accent: speechAccent,
        slow: nextSlow,
        onDone: () => setIsSpeaking(false),
        onError: () => setIsSpeaking(false),
      });
    }
  };

  if (!reading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Loading Story...</Text>
        <TouchableOpacity style={styles.backBtn} onPress={handleFinish}>
          <Text style={styles.backBtnText}>{toEnUpper('Go Back')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 10 }]}>
        <TouchableOpacity
          onPress={handleFinish}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <MaterialCommunityIcons name="close" size={26} color="#FFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{`${level ?? ''} - Chapter ${chapter ?? ''}`}</Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.iconCircle}>
          <MaterialCommunityIcons name="book-open-page-variant" size={46} color="#FFD700" />
        </View>

        <Text style={styles.storyTitle}>{String(reading.title)}</Text>

        {/* Offline Sesli Hikaye Dinleme Çubuğu */}
        <View style={styles.audioBar}>
          <TouchableOpacity
            style={[styles.playStoryBtn, isSpeaking && styles.playStoryBtnActive]}
            onPress={handleToggleReadAloud}
            activeOpacity={0.85}
          >
            <MaterialCommunityIcons
              name={isSpeaking ? 'stop-circle-outline' : 'volume-high'}
              size={20}
              color={isSpeaking ? '#000' : '#FFD700'}
            />
            <Text style={[styles.playStoryText, isSpeaking && { color: '#000' }]}>
              {isSpeaking ? toEnUpper('Stop Audio') : toEnUpper('Listen Story')}
            </Text>
          </TouchableOpacity>

          <View style={styles.audioOptions}>
            <TouchableOpacity style={styles.audioChip} onPress={handleAccentSwitch}>
              <Text style={styles.audioChipText}>
                {speechAccent === 'en-US' ? 'US' : 'UK'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.audioChip, speechSlow && styles.audioChipActive]}
              onPress={handleSlowSwitch}
            >
              <MaterialCommunityIcons
                name="tortoise"
                size={16}
                color={speechSlow ? '#000' : '#BBB'}
              />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.storyBox}>
          <Text style={styles.storyText}>{String(reading.text)}</Text>
        </View>

        <TouchableOpacity style={styles.translationToggleBtn} onPress={toggleTranslation}>
          <MaterialCommunityIcons name="translate" size={20} color="#FFD700" />
          <Text style={styles.translationToggleText}>
            {showTranslation ? toEnUpper('Hide Translation') : toEnUpper('Show Translation')}
          </Text>
        </TouchableOpacity>

        {showTranslation && (
          <View style={styles.translationBox}>
            <Text style={styles.translationText}>{String(reading.translation)}</Text>
          </View>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
        <TouchableOpacity style={styles.finishBtn} activeOpacity={0.85} onPress={handleFinish}>
          <Text style={styles.finishBtnText}>{toEnUpper('Finish Chapter')}</Text>
          <MaterialCommunityIcons name="check-circle" size={24} color="#000" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  loadingContainer: { flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' },
  loadingText: { color: '#FFD700', fontSize: 20, marginBottom: 20 },
  backBtn: { backgroundColor: '#222', padding: 15, borderRadius: 15 },
  backBtnText: { color: '#FFF', fontWeight: 'bold' },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingBottom: 16,
    alignItems: 'center',
    backgroundColor: '#111',
    borderBottomWidth: 1,
    borderBottomColor: '#222',
  },
  headerTitle: { color: '#FFF', fontSize: 17, fontWeight: 'bold' },

  scrollContent: { padding: 24, paddingBottom: 40 },

  iconCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#1A1800',
    borderWidth: 1,
    borderColor: '#FFD700',
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: 16,
  },

  storyTitle: {
    color: '#FFD700',
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 20,
  },

  audioBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 10,
  },
  playStoryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#1A1800',
    borderWidth: 1,
    borderColor: '#FFD700',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
  },
  playStoryBtnActive: {
    backgroundColor: '#FFD700',
  },
  playStoryText: {
    color: '#FFD700',
    fontSize: 13,
    fontWeight: 'bold',
  },
  audioOptions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  audioChip: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: '#161616',
    borderWidth: 1,
    borderColor: '#2E2E2E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioChipActive: {
    backgroundColor: '#FFD700',
    borderColor: '#FFD700',
  },
  audioChipText: {
    color: '#DDD',
    fontSize: 12,
    fontWeight: '800',
  },

  storyBox: {
    backgroundColor: '#111',
    padding: 24,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#222',
    marginBottom: 18,
  },
  storyText: { color: '#FFF', fontSize: 18, lineHeight: 29 },

  translationToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1A1A1A',
    padding: 15,
    borderRadius: 15,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#333',
  },
  translationToggleText: { color: '#FFD700', fontSize: 14, fontWeight: 'bold', marginLeft: 8 },

  translationBox: {
    backgroundColor: '#1A1800',
    padding: 24,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#FFD700',
    marginBottom: 10,
  },
  translationText: { color: '#E2E2E2', fontSize: 16, lineHeight: 26, fontStyle: 'italic' },

  footer: {
    paddingHorizontal: 24,
    paddingTop: 16,
    backgroundColor: '#000',
    borderTopWidth: 1,
    borderTopColor: '#161616',
  },
  finishBtn: {
    backgroundColor: '#FFD700',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    borderRadius: 30,
  },
  finishBtnText: {
    color: '#000',
    fontSize: 16,
    fontWeight: 'bold',
    marginRight: 10,
  },
});
