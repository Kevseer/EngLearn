import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useCanToggleAccent } from '../hooks/use-can-toggle-accent';
import { Word, useVocabularyStore } from '../store/useVocabularyStore';
import { speakEnglish, stopSpeech } from '../utils/speech';
import { toEnUpper } from '../utils/text';

interface FlashcardItemProps {
  card: Word;
  isTopCard: boolean;
  missedCount?: number;
}

function renderHighlightedSentence(sentence: string, word: string) {
  if (!sentence || !word) return <Text style={styles.sentenceText}>{`"${sentence}"`}</Text>;

  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(\\b${escaped}(?:s|es|d|ed|ing)?\\b)`, 'gi');
  const parts = sentence.split(regex);

  if (parts.length <= 1) {
    return <Text style={styles.sentenceText}>{`"${sentence}"`}</Text>;
  }

  return (
    <Text style={styles.sentenceText}>
      {'"'}
      {parts.map((part, idx) =>
        idx % 2 === 1 ? (
          <Text key={idx} style={styles.sentenceHighlight}>
            {part}
          </Text>
        ) : (
          <Text key={idx}>{part}</Text>
        )
      )}
      {'"'}
    </Text>
  );
}

export function FlashcardItem({ card, isTopCard, missedCount = 0 }: FlashcardItemProps) {
  const [flipped, setFlipped] = useState(false);
  const [speakingTarget, setSpeakingTarget] = useState<'word' | 'sentence' | null>(null);

  const speechAccent = useVocabularyStore((state) => state.speechAccent);
  const speechSlow = useVocabularyStore((state) => state.speechSlow);
  const toggleSpeechAccent = useVocabularyStore((state) => state.toggleSpeechAccent);
  const toggleSpeechSlow = useVocabularyStore((state) => state.toggleSpeechSlow);
  const canToggleAccent = useCanToggleAccent();

  useEffect(() => {
    setFlipped(false);
    setSpeakingTarget(null);
  }, [card.id]);

  useEffect(() => {
    if (!isTopCard && speakingTarget) {
      stopSpeech();
      setSpeakingTarget(null);
    }
  }, [isTopCard, speakingTarget]);

  const secondaryMeanings = useMemo(() => {
    const primaryNorm = (card.translation || '').trim().toLocaleLowerCase('tr-TR');
    return (card.meanings || []).filter(
      (m) => m && m.trim().toLocaleLowerCase('tr-TR') !== primaryNorm
    );
  }, [card.meanings, card.translation]);

  const handleFlip = () => {
    if (!isTopCard) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setFlipped((prev) => !prev);
  };

  const handleSpeak = (text: string, target: 'word' | 'sentence') => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSpeakingTarget(target);
    speakEnglish(text, {
      accent: speechAccent,
      slow: speechSlow,
      onDone: () => setSpeakingTarget((curr) => (curr === target ? null : curr)),
      onError: () => setSpeakingTarget(null),
    });
  };

  const handleAccentToggle = () => {
    Haptics.selectionAsync();
    toggleSpeechAccent();
  };

  const handleSlowToggle = () => {
    Haptics.selectionAsync();
    toggleSpeechSlow();
  };

  const posLabel = card.pos ? toEnUpper(card.pos) : '';
  const accentShort = speechAccent === 'en-US' ? 'US' : 'UK';
  const isHighDifficulty = missedCount >= 3;

  return (
    <Pressable
      onPress={handleFlip}
      style={[styles.card, flipped ? styles.cardBack : styles.cardFront]}
    >
      {/* Üst kontrol satırı: POS etiketi + Zorluk Rozeti + Offline TTS kontrolleri */}
      <View style={styles.topRow}>
        <View style={styles.badgesLeft}>
          {posLabel ? (
            <View style={styles.posBadge}>
              <Text style={styles.posBadgeText}>{posLabel}</Text>
            </View>
          ) : null}

          {missedCount > 0 ? (
            <View
              style={[
                styles.missedBadge,
                isHighDifficulty ? styles.missedBadgeHigh : styles.missedBadgeMed,
              ]}
            >
              <MaterialCommunityIcons
                name={isHighDifficulty ? 'fire' : 'alert-circle-outline'}
                size={12}
                color={isHighDifficulty ? '#FF8A80' : '#FFD54F'}
              />
              <Text
                style={[
                  styles.missedBadgeText,
                  { color: isHighDifficulty ? '#FF8A80' : '#FFD54F' },
                ]}
              >
                {toEnUpper(`Missed ${missedCount}x`)}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.ttsControls}>
          {canToggleAccent ? (
            <TouchableOpacity
              style={styles.ttsChip}
              onPress={handleAccentToggle}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            >
              <Text style={styles.ttsChipText}>{accentShort}</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={[styles.ttsChip, speechSlow && styles.ttsChipActive]}
            onPress={handleSlowToggle}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          >
            <MaterialCommunityIcons
              name="tortoise"
              size={15}
              color={speechSlow ? '#000' : '#AAA'}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.speakerBtn, speakingTarget === 'word' && styles.speakerBtnActive]}
            onPress={() => handleSpeak(card.word, 'word')}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <MaterialCommunityIcons
              name={speakingTarget === 'word' ? 'volume-vibrate' : 'volume-high'}
              size={20}
              color={speakingTarget === 'word' ? '#000' : '#FFD700'}
            />
          </TouchableOpacity>
        </View>
      </View>

      {!flipped ? (
        /* ==================== ÖN YÜZ ==================== */
        <View style={styles.centerContent}>
          <Text style={styles.wordTitle} numberOfLines={2} adjustsFontSizeToFit>
            {card.word}
          </Text>
          {card.phonetic ? <Text style={styles.phoneticText}>{card.phonetic}</Text> : null}

          <View style={styles.sentenceHeaderRow}>
            <Text style={styles.label}>{toEnUpper('Example Sentence')}</Text>
            <TouchableOpacity
              style={[
                styles.sentenceSpeakerBtn,
                speakingTarget === 'sentence' && styles.sentenceSpeakerBtnActive,
              ]}
              onPress={() => handleSpeak(card.sentence, 'sentence')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialCommunityIcons
                name="volume-medium"
                size={16}
                color={speakingTarget === 'sentence' ? '#000' : '#FFD700'}
              />
              <Text
                style={[
                  styles.sentenceListenText,
                  speakingTarget === 'sentence' && { color: '#000' },
                ]}
              >
                {toEnUpper('Listen')}
              </Text>
            </TouchableOpacity>
          </View>

          {renderHighlightedSentence(card.sentence, card.word)}
        </View>
      ) : (
        /* ==================== ARKA YÜZ ==================== */
        <ScrollView
          contentContainerStyle={styles.backScrollContent}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <Text style={styles.translationText} numberOfLines={3} adjustsFontSizeToFit>
            {card.translation}
          </Text>

          {/* Alt başlık: İngilizce kelime + kelime türü + fonetik */}
          <View style={styles.wordMetaRow}>
            <Text style={styles.wordMetaWord}>{card.word}</Text>
            {card.pos ? (
              <>
                <Text style={styles.wordMetaDot}>·</Text>
                <Text style={styles.wordMetaPos}>{card.pos}</Text>
              </>
            ) : null}
            {card.phonetic ? (
              <>
                <Text style={styles.wordMetaDot}>·</Text>
                <Text style={styles.wordMetaPhonetic}>{card.phonetic}</Text>
              </>
            ) : null}
          </View>

          {secondaryMeanings.length > 0 && (
            <Text style={styles.secondaryMeaningsText}>
              {secondaryMeanings.slice(0, 2).join('  ·  ')}
            </Text>
          )}

          {(card.synonyms?.length > 0 || card.opposites?.length > 0) && (
            <View style={styles.infoBox}>
              {card.synonyms?.length > 0 && (
                <View>
                  <Text style={styles.infoLabel}>{toEnUpper('Synonyms')}</Text>
                  <View style={styles.pillRow}>
                    {card.synonyms.map((syn, idx) => (
                      <View key={`syn-${idx}`} style={styles.synPill}>
                        <Text style={styles.synPillText}>{syn}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {card.synonyms?.length > 0 && card.opposites?.length > 0 && (
                <View style={styles.line} />
              )}

              {card.opposites?.length > 0 && (
                <View>
                  <Text style={styles.infoLabel}>{toEnUpper('Opposites')}</Text>
                  <View style={styles.pillRow}>
                    {card.opposites.map((opp, idx) => (
                      <View key={`opp-${idx}`} style={styles.oppPill}>
                        <Text style={styles.oppPillText}>{opp}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}
            </View>
          )}
        </ScrollView>
      )}

      {/* Alt çevirme ipucu */}
      <View style={styles.flipTag}>
        <MaterialCommunityIcons name="rotate-3d-variant" size={15} color="#FFD700" />
        <Text style={styles.flipTagText}>
          {flipped ? toEnUpper('Tap to see front') : toEnUpper('Tap to flip')}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '90%',
    height: '94%',
    maxHeight: 540,
    borderRadius: 38,
    paddingHorizontal: 26,
    paddingTop: 22,
    paddingBottom: 20,
    justifyContent: 'space-between',
  },
  cardFront: {
    backgroundColor: '#0D0D0D',
    borderWidth: 1.5,
    borderColor: '#242424',
  },
  cardBack: {
    backgroundColor: '#060606',
    borderWidth: 2,
    borderColor: '#FFD700',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 36,
    gap: 6,
  },
  badgesLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    flexShrink: 1,
  },
  posBadge: {
    backgroundColor: '#1A1800',
    borderWidth: 1,
    borderColor: '#4D4100',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  posBadgeText: {
    color: '#FFD700',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  missedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
  },
  missedBadgeHigh: {
    backgroundColor: '#2B0E0E',
    borderColor: '#7F2323',
  },
  missedBadgeMed: {
    backgroundColor: '#251D06',
    borderColor: '#665012',
  },
  missedBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  ttsControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ttsChip: {
    backgroundColor: '#181818',
    borderWidth: 1,
    borderColor: '#2C2C2C',
    paddingHorizontal: 9,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ttsChipActive: {
    backgroundColor: '#FFD700',
    borderColor: '#FFD700',
  },
  ttsChipText: {
    color: '#CCC',
    fontSize: 11,
    fontWeight: '800',
  },
  speakerBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1F1B00',
    borderWidth: 1,
    borderColor: '#FFD700',
    alignItems: 'center',
    justifyContent: 'center',
  },
  speakerBtnActive: {
    backgroundColor: '#FFD700',
  },
  centerContent: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 10,
  },
  wordTitle: {
    fontSize: 42,
    color: '#FFF',
    fontWeight: '800',
    textAlign: 'center',
  },
  phoneticText: {
    color: '#888',
    fontSize: 15,
    textAlign: 'center',
    marginTop: 6,
    letterSpacing: 0.3,
  },
  sentenceHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 32,
    marginBottom: 8,
  },
  label: {
    color: '#666',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  sentenceSpeakerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#171717',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2B2B2B',
  },
  sentenceSpeakerBtnActive: {
    backgroundColor: '#FFD700',
    borderColor: '#FFD700',
  },
  sentenceListenText: {
    color: '#FFD700',
    fontSize: 10,
    fontWeight: '800',
  },
  sentenceText: {
    color: '#E0E0E0',
    fontSize: 19,
    fontStyle: 'italic',
    lineHeight: 27,
  },
  sentenceHighlight: {
    color: '#FFD700',
    fontWeight: '700',
  },
  backScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 12,
  },
  translationText: {
    fontSize: 36,
    color: '#FFD700',
    fontWeight: '800',
    fontStyle: 'italic',
    textAlign: 'center',
    marginBottom: 12,
  },
  wordMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  wordMetaWord: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '700',
  },
  wordMetaDot: {
    color: '#555',
    fontSize: 16,
  },
  wordMetaPos: {
    color: '#FFD700',
    fontSize: 14,
    fontWeight: '700',
    fontStyle: 'italic',
  },
  wordMetaPhonetic: {
    color: '#999',
    fontSize: 14,
  },
  secondaryMeaningsText: {
    color: '#AAA',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 2,
    marginBottom: 8,
  },
  infoBox: {
    marginTop: 16,
    backgroundColor: '#111',
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1E1E1E',
  },
  infoLabel: {
    color: '#777',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  synPill: {
    backgroundColor: '#122214',
    borderWidth: 1,
    borderColor: '#2E5B32',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 12,
  },
  synPillText: {
    color: '#A5D6A7',
    fontSize: 14,
    fontWeight: '600',
  },
  oppPill: {
    backgroundColor: '#261212',
    borderWidth: 1,
    borderColor: '#5C2B2B',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 12,
  },
  oppPillText: {
    color: '#EF9A9A',
    fontSize: 14,
    fontWeight: '600',
  },
  line: {
    height: 1,
    backgroundColor: '#222',
    marginVertical: 12,
  },
  flipTag: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#141414',
    paddingVertical: 12,
    borderRadius: 14,
  },
  flipTagText: {
    color: '#FFD700',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
});
