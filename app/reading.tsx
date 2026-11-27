import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Word, useVocabularyStore } from '../store/useVocabularyStore';
import { speakEnglish, stopSpeech } from '../utils/speech';
import { toEnUpper } from '../utils/text';
import { getChapterReading, getChapterWords } from '../utils/wordHelper';

/**
 * Bir bölüm kelimesi için olası İngilizce çekimli biçimleri (çoğul, geçmiş zaman, -ing vb.) üretir.
 */
function buildWordInflections(baseWord: string): string[] {
  const w = baseWord.toLowerCase().trim();
  if (!w) return [];
  const forms = new Set<string>([w, `${w}s`, `${w}es`, `${w}d`, `${w}ed`, `${w}ing`, `${w}er`, `${w}est`, `${w}ly`]);

  if (w.endsWith('e') && w.length > 2) {
    const stem = w.slice(0, -1);
    forms.add(`${stem}ing`);
    forms.add(`${stem}ed`);
    forms.add(`${stem}er`);
    forms.add(`${stem}est`);
  }
  if (w.endsWith('y') && w.length > 2) {
    const stem = w.slice(0, -1);
    forms.add(`${stem}ies`);
    forms.add(`${stem}ied`);
    forms.add(`${stem}ier`);
    forms.add(`${stem}iest`);
    forms.add(`${stem}ily`);
  }
  if (w.length >= 3 && /[aeiou][bcdfghjklmnpqrstvwxz]$/.test(w)) {
    const last = w[w.length - 1];
    forms.add(`${w}${last}ed`);
    forms.add(`${w}${last}ing`);
    forms.add(`${w}${last}er`);
    forms.add(`${w}${last}est`);
  }
  return Array.from(forms);
}

export default function ReadingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { level, chapter } = useLocalSearchParams<{ level: string; chapter: string }>();

  const storeReading = useVocabularyStore((state) => state.reading);
  const storeWords = useVocabularyStore((state) => state.words);
  const markChapterComplete = useVocabularyStore((state) => state.markChapterComplete);
  const speechAccent = useVocabularyStore((state) => state.speechAccent);
  const speechSlow = useVocabularyStore((state) => state.speechSlow);
  const toggleSpeechAccent = useVocabularyStore((state) => state.toggleSpeechAccent);
  const toggleSpeechSlow = useVocabularyStore((state) => state.toggleSpeechSlow);

  const [showTranslation, setShowTranslation] = useState(false);
  const [isSpeakingStory, setIsSpeakingStory] = useState(false);
  const [selectedWord, setSelectedWord] = useState<Word | null>(null);
  const [isSpeakingWord, setIsSpeakingWord] = useState(false);
  const isFinishingRef = useRef(false);

  const reading = useMemo(() => {
    if (storeReading && storeReading.text) return storeReading;
    if (level && chapter) return getChapterReading(String(level), Number(chapter));
    return null;
  }, [chapter, level, storeReading]);

  const chapterWords = useMemo(() => {
    if (storeWords && storeWords.length > 0) return storeWords;
    if (level && chapter) return getChapterWords(String(level), Number(chapter));
    return [];
  }, [chapter, level, storeWords]);

  const inflectionLookup = useMemo(() => {
    const map = new Map<string, Word>();
    // Çok yaygın bağlaç/artikeller bölüm kelimesi değilse eşleşmez; bölüm kelimesi olsa bile tam eşleşme önceliklidir
    for (const w of chapterWords) {
      for (const inf of buildWordInflections(w.word)) {
        if (!map.has(inf)) {
          map.set(inf, w);
        }
      }
      map.set(w.word.toLowerCase(), w);
    }
    return map;
  }, [chapterWords]);

  const storyTokens = useMemo(() => {
    if (!reading?.text) return [];
    return String(reading.text).split(/([A-Za-z'-]+)/);
  }, [reading?.text]);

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
    if (isSpeakingStory) {
      stopSpeech();
      setIsSpeakingStory(false);
      return;
    }
    if (!reading?.text) return;
    setIsSpeakingWord(false);
    setIsSpeakingStory(true);
    speakEnglish(reading.text, {
      accent: speechAccent,
      slow: speechSlow,
      onDone: () => setIsSpeakingStory(false),
      onError: () => setIsSpeakingStory(false),
    });
  };

  const handleTapStoryWord = (wordObj: Word) => {
    Haptics.selectionAsync();
    setSelectedWord(wordObj);
    setIsSpeakingStory(false);
    setIsSpeakingWord(true);
    speakEnglish(wordObj.word, {
      accent: speechAccent,
      slow: speechSlow,
      onDone: () => setIsSpeakingWord(false),
      onError: () => setIsSpeakingWord(false),
    });
  };

  const handleSpeakSelectedWord = () => {
    if (!selectedWord) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setIsSpeakingStory(false);
    setIsSpeakingWord(true);
    speakEnglish(selectedWord.word, {
      accent: speechAccent,
      slow: speechSlow,
      onDone: () => setIsSpeakingWord(false),
      onError: () => setIsSpeakingWord(false),
    });
  };

  const handleAccentSwitch = () => {
    Haptics.selectionAsync();
    toggleSpeechAccent();
    if (isSpeakingStory && reading?.text) {
      const nextAccent = speechAccent === 'en-US' ? 'en-GB' : 'en-US';
      speakEnglish(reading.text, {
        accent: nextAccent,
        slow: speechSlow,
        onDone: () => setIsSpeakingStory(false),
        onError: () => setIsSpeakingStory(false),
      });
    }
  };

  const handleSlowSwitch = () => {
    Haptics.selectionAsync();
    toggleSpeechSlow();
    if (isSpeakingStory && reading?.text) {
      const nextSlow = !speechSlow;
      speakEnglish(reading.text, {
        accent: speechAccent,
        slow: nextSlow,
        onDone: () => setIsSpeakingStory(false),
        onError: () => setIsSpeakingStory(false),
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
          <MaterialCommunityIcons name="book-open-page-variant" size={44} color="#FFD700" />
        </View>

        <Text style={styles.storyTitle}>{String(reading.title)}</Text>

        {/* Offline Sesli Hikaye Dinleme Çubuğu */}
        <View style={styles.audioBar}>
          <TouchableOpacity
            style={[styles.playStoryBtn, isSpeakingStory && styles.playStoryBtnActive]}
            onPress={handleToggleReadAloud}
            activeOpacity={0.85}
          >
            <MaterialCommunityIcons
              name={isSpeakingStory ? 'stop-circle-outline' : 'volume-high'}
              size={20}
              color={isSpeakingStory ? '#000' : '#FFD700'}
            />
            <Text style={[styles.playStoryText, isSpeakingStory && { color: '#000' }]}>
              {isSpeakingStory ? toEnUpper('Stop Audio') : toEnUpper('Listen Story')}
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

        <View style={styles.tapHintRow}>
          <MaterialCommunityIcons name="gesture-tap" size={15} color="#FFD700" />
          <Text style={styles.tapHintText}>
            Tap any highlighted word in the story for its meaning & pronunciation
          </Text>
        </View>

        {/* Etkileşimli Vurgulu Hikaye Kutusu */}
        <View style={styles.storyBox}>
          <Text style={styles.storyText}>
            {storyTokens.map((tok, idx) => {
              if (idx % 2 === 1) {
                const matched = inflectionLookup.get(tok.toLowerCase());
                if (matched) {
                  const isActive = selectedWord?.id === matched.id;
                  return (
                    <Text
                      key={idx}
                      onPress={() => handleTapStoryWord(matched)}
                      style={[styles.highlightedWord, isActive && styles.highlightedWordActive]}
                    >
                      {tok}
                    </Text>
                  );
                }
              }
              return <Text key={idx}>{tok}</Text>;
            })}
          </Text>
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

      {/* Dokunulan Hedef Kelime Bilgi Balonu (Tap-to-Define Tooltip) */}
      {selectedWord && (
        <View style={styles.wordTooltip}>
          <TouchableOpacity
            style={[styles.tooltipSpeaker, isSpeakingWord && styles.tooltipSpeakerActive]}
            onPress={handleSpeakSelectedWord}
          >
            <MaterialCommunityIcons
              name="volume-high"
              size={20}
              color={isSpeakingWord ? '#000' : '#FFD700'}
            />
          </TouchableOpacity>

          <View style={styles.tooltipBody}>
            <View style={styles.tooltipTopLine}>
              <Text style={styles.tooltipWord}>{selectedWord.word}</Text>
              {selectedWord.pos ? (
                <View style={styles.tooltipPosBadge}>
                  <Text style={styles.tooltipPosText}>{toEnUpper(selectedWord.pos)}</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.tooltipMeaning} numberOfLines={2}>
              {selectedWord.translation}
              {selectedWord.meanings && selectedWord.meanings.length > 0
                ? `  ·  ${selectedWord.meanings[0]}`
                : ''}
            </Text>
          </View>

          <TouchableOpacity
            onPress={() => setSelectedWord(null)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <MaterialCommunityIcons name="close-circle" size={22} color="#777" />
          </TouchableOpacity>
        </View>
      )}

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

  scrollContent: { padding: 24, paddingBottom: 32 },

  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#1A1800',
    borderWidth: 1,
    borderColor: '#FFD700',
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: 14,
  },

  storyTitle: {
    color: '#FFD700',
    fontSize: 23,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 18,
  },

  audioBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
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

  tapHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 10,
  },
  tapHintText: {
    color: '#888',
    fontSize: 12,
  },

  storyBox: {
    backgroundColor: '#111',
    padding: 22,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#222',
    marginBottom: 18,
  },
  storyText: { color: '#FFF', fontSize: 18, lineHeight: 30 },
  highlightedWord: {
    color: '#FFD700',
    fontWeight: '700',
    textDecorationLine: 'underline',
    textDecorationColor: 'rgba(255, 215, 0, 0.55)',
  },
  highlightedWordActive: {
    backgroundColor: 'rgba(255, 215, 0, 0.22)',
  },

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
    padding: 22,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#FFD700',
    marginBottom: 10,
  },
  translationText: { color: '#E2E2E2', fontSize: 16, lineHeight: 26, fontStyle: 'italic' },

  wordTooltip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 20,
    marginBottom: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: '#161404',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#FFD700',
  },
  tooltipSpeaker: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#242006',
    borderWidth: 1,
    borderColor: '#FFD700',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tooltipSpeakerActive: {
    backgroundColor: '#FFD700',
  },
  tooltipBody: {
    flex: 1,
  },
  tooltipTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 3,
  },
  tooltipWord: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '800',
  },
  tooltipPosBadge: {
    backgroundColor: '#2A2506',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  tooltipPosText: {
    color: '#FFD700',
    fontSize: 10,
    fontWeight: '800',
  },
  tooltipMeaning: {
    color: '#FFD700',
    fontSize: 14,
    fontWeight: '600',
  },

  footer: {
    paddingHorizontal: 24,
    paddingTop: 12,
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
