import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PlacementAnswer, useVocabularyStore } from '../store/useVocabularyStore';
import {
  PlacementQuestion,
  pointsForLevel,
  scoreToLevel,
  selectQuestions,
} from '../utils/placement';
import { toEnUpper } from '../utils/text';

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const setPlacementResult = useVocabularyStore((state) => state.setPlacementResult);

  const [questions, setQuestions] = useState<PlacementQuestion[]>(() => selectQuestions());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<PlacementAnswer[]>([]);
  const [finished, setFinished] = useState(false);
  const [result, setResult] = useState<{ level: string; score: number; correct: number } | null>(
    null
  );

  const answerLockRef = useRef(false);

  const finish = (allAnswers: PlacementAnswer[]) => {
    let score = 0;
    let correct = 0;
    for (const a of allAnswers) {
      if (a.isCorrect) {
        score += pointsForLevel(a.level as PlacementQuestion['level']);
        correct++;
      }
    }
    const level = scoreToLevel(score);

    setPlacementResult({
      recommendedLevel: level,
      score,
      correctCount: correct,
      totalCount: allAnswers.length,
      completedAt: new Date().toISOString(),
      answers: allAnswers,
    });

    setResult({ level, score, correct });
    setFinished(true);
  };

  const handleAnswer = (selected: string) => {
    if (answerLockRef.current) return;
    answerLockRef.current = true;

    const q = questions[currentIndex];
    const isCorrect =
      selected.trim().toLocaleLowerCase('tr-TR') === q.answer.trim().toLocaleLowerCase('tr-TR');

    Haptics.notificationAsync(
      isCorrect ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error
    );

    const answer: PlacementAnswer = {
      questionId: q.id,
      word: q.word,
      level: q.level,
      question: q.question,
      options: q.options,
      selectedAnswer: selected,
      correctAnswer: q.answer,
      isCorrect,
    };
    const nextAnswers = [...answers, answer];
    setAnswers(nextAnswers);

    if (currentIndex + 1 < questions.length) {
      setCurrentIndex(currentIndex + 1);
      requestAnimationFrame(() => {
        answerLockRef.current = false;
      });
    } else {
      finish(nextAnswers);
      answerLockRef.current = false;
    }
  };

  const handleRetake = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    answerLockRef.current = false;
    setQuestions(selectQuestions());
    setCurrentIndex(0);
    setAnswers([]);
    setResult(null);
    setFinished(false);
  };

  // ---------- SONUÇ EKRANI ----------
  if (finished && result) {
    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.resultScroll,
          {
            paddingTop: Math.max(insets.top, 20) + 24,
            paddingBottom: Math.max(insets.bottom, 24) + 32,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.bubble}>
          <Text style={styles.levelText}>{result.level}</Text>
        </View>
        <Text style={styles.title}>Test Completed!</Text>
        <Text style={styles.scoreText}>
          Score: {result.correct} / {questions.length}
        </Text>
        <Text style={styles.subtitle}>Your recommended starting level is {result.level}.</Text>

        <Text style={styles.reviewHeader}>{toEnUpper('Review Answers')}</Text>
        <View style={styles.reviewList}>
          {answers.map((a, i) => (
            <View key={i} style={styles.reviewItem}>
              <MaterialCommunityIcons
                name={a.isCorrect ? 'check-circle' : 'close-circle'}
                size={20}
                color={a.isCorrect ? '#4CAF50' : '#F44336'}
              />
              <View style={styles.reviewTextBox}>
                <Text style={styles.reviewWord}>
                  <Text style={styles.reviewLevel}>{a.level} · </Text>
                  {a.word}
                </Text>
                {a.isCorrect ? (
                  <Text style={styles.reviewCorrect}>{a.correctAnswer}</Text>
                ) : (
                  <>
                    <Text style={styles.reviewWrong}>Your answer: {a.selectedAnswer}</Text>
                    <Text style={styles.reviewCorrect}>Correct: {a.correctAnswer}</Text>
                  </>
                )}
              </View>
            </View>
          ))}
        </View>

        <TouchableOpacity style={styles.continueBtn} onPress={() => router.back()}>
          <Text style={styles.continueText}>{toEnUpper('Start Learning')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.retakeBtn} onPress={handleRetake}>
          <Text style={styles.retakeText}>{toEnUpper('Retake Test')}</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  // ---------- SORU EKRANI ----------
  const q = questions[currentIndex];
  const promptRaw =
    q.type === 'gap_fill'
      ? 'Fill in the blank'
      : q.type === 'meaning_tr_to_en'
        ? 'Choose the English word'
        : 'Choose the meaning';

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: Math.max(insets.top, 16) + 8,
          paddingBottom: Math.max(insets.bottom, 20) + 12,
        },
      ]}
    >
      <View style={styles.topHeader}>
        <TouchableOpacity
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <MaterialCommunityIcons name="close" size={28} color="#FFF" />
        </TouchableOpacity>
        <Text style={styles.progressText}>
          Question {currentIndex + 1} of {questions.length}
        </Text>
        <View style={{ width: 28 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.questionWrap}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* Locale-safe İngilizce büyük harf: Türkçe cihazda "FİLL İN THE BLANK" oluşmaz */}
        <Text style={styles.levelTag}>{toEnUpper(promptRaw)}</Text>

        <View style={styles.questionBox}>
          <Text style={styles.questionText}>{q.question}</Text>
        </View>

        <View style={styles.optionsContainer}>
          {q.options.map((opt, index) => (
            <TouchableOpacity
              key={`${q.id}-${index}`}
              style={styles.optionBtn}
              activeOpacity={0.8}
              onPress={() => handleAnswer(opt)}
            >
              <Text style={styles.optionText}>{opt}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingBottom: 8,
  },
  questionWrap: { flexGrow: 1, paddingHorizontal: 28, paddingVertical: 16, justifyContent: 'center' },
  progressText: { color: '#999', fontSize: 15, fontWeight: '600' },
  levelTag: {
    color: '#FFD700',
    fontSize: 14,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 32,
    letterSpacing: 0.8,
  },

  questionBox: {
    backgroundColor: '#111',
    padding: 28,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#333',
    marginBottom: 34,
  },
  questionText: { color: '#FFF', fontSize: 21, textAlign: 'center', fontWeight: 'bold', lineHeight: 30 },

  optionsContainer: { gap: 14 },
  optionBtn: {
    backgroundColor: '#222',
    paddingVertical: 18,
    paddingHorizontal: 20,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#444',
  },
  optionText: { color: '#FFD700', fontSize: 18, textAlign: 'center', fontWeight: 'bold' },

  resultScroll: { paddingHorizontal: 28 },
  bubble: {
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: '#FFD700',
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  levelText: { color: '#000', fontSize: 46, fontWeight: '900' },
  title: { color: '#FFF', fontSize: 30, fontWeight: 'bold', textAlign: 'center', marginBottom: 8 },
  scoreText: { color: '#FFD700', fontSize: 20, fontWeight: 'bold', textAlign: 'center', marginBottom: 8 },
  subtitle: { color: '#AAA', fontSize: 16, textAlign: 'center', marginBottom: 30 },

  reviewHeader: { color: '#666', fontSize: 13, fontWeight: 'bold', marginBottom: 12, letterSpacing: 1 },
  reviewList: { marginBottom: 30 },
  reviewItem: {
    flexDirection: 'row',
    backgroundColor: '#111',
    borderRadius: 14,
    padding: 15,
    marginBottom: 10,
    alignItems: 'flex-start',
  },
  reviewTextBox: { marginLeft: 12, flex: 1 },
  reviewWord: { color: '#FFF', fontSize: 16, fontWeight: 'bold', marginBottom: 3 },
  reviewLevel: { color: '#FFD700', fontSize: 13 },
  reviewCorrect: { color: '#4CAF50', fontSize: 14 },
  reviewWrong: { color: '#F44336', fontSize: 14 },

  continueBtn: {
    backgroundColor: '#FFD700',
    paddingVertical: 18,
    borderRadius: 30,
    alignItems: 'center',
    marginBottom: 12,
  },
  continueText: { color: '#000', fontSize: 17, fontWeight: 'bold' },
  retakeBtn: {
    paddingVertical: 16,
    borderRadius: 30,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#333',
  },
  retakeText: { color: '#888', fontSize: 15, fontWeight: 'bold' },
});
