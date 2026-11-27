import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Dimensions, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  SharedValue,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.25;
const EXIT_DISTANCE = SCREEN_WIDTH * 1.38;
const STACK_VISIBLE = 3;

export interface SwipeCardDeckHandle {
  swipeLeft: () => void;
  swipeRight: () => void;
  undoToCard: (targetIndex: number, fromDirection: -1 | 1) => boolean;
  getCurrentIndex: () => number;
}

interface SwipeCardDeckProps<T extends { id: string }> {
  cards: T[];
  deckKey: string;
  renderCard: (card: T, index: number, isTop: boolean) => React.ReactNode;
  onSwipeLeft: (card: T, index: number) => void;
  onSwipeRight: (card: T, index: number) => void;
  onSwipedAll: () => void;
  leftLabel?: string;
  rightLabel?: string;
}

interface DeckStackItemProps {
  cardIndex: number;
  activeIndexSV: SharedValue<number>;
  translateX: SharedValue<number>;
  translateY: SharedValue<number>;
  leftLabel: string;
  rightLabel: string;
  isTop: boolean;
  panGesture: ReturnType<typeof Gesture.Pan>;
  children: React.ReactNode;
}

function DeckStackItem({
  cardIndex,
  activeIndexSV,
  translateX,
  translateY,
  leftLabel,
  rightLabel,
  isTop,
  panGesture,
  children,
}: DeckStackItemProps) {
  const animatedCardStyle = useAnimatedStyle(() => {
    const rel = cardIndex - activeIndexSV.value;

    if (rel < 0) {
      return {
        opacity: 0,
        zIndex: 0,
        transform: [{ translateX: EXIT_DISTANCE * 1.5 }, { translateY: 0 }, { rotate: '0deg' }, { scale: 1 }],
      };
    }

    if (rel === 0) {
      const rotateDeg = interpolate(
        translateX.value,
        [-SCREEN_WIDTH, 0, SCREEN_WIDTH],
        [-15, 0, 15],
        Extrapolation.CLAMP
      );
      return {
        opacity: 1,
        zIndex: 30,
        transform: [
          { translateX: translateX.value },
          { translateY: translateY.value },
          { rotate: `${rotateDeg}deg` },
          { scale: 1 },
        ],
      };
    }

    const dragDistance = Math.sqrt(translateX.value * translateX.value + translateY.value * translateY.value);
    const progress = Math.min(1, dragDistance / SWIPE_THRESHOLD);

    if (rel === 1) {
      const scale = interpolate(progress, [0, 1], [0.94, 1], Extrapolation.CLAMP);
      const ty = interpolate(progress, [0, 1], [14, 0], Extrapolation.CLAMP);
      return {
        opacity: 1,
        zIndex: 20,
        transform: [{ translateX: 0 }, { translateY: ty }, { rotate: '0deg' }, { scale }],
      };
    }

    const scale = interpolate(progress, [0, 1], [0.89, 0.94], Extrapolation.CLAMP);
    const ty = interpolate(progress, [0, 1], [26, 14], Extrapolation.CLAMP);
    return {
      opacity: 0.85,
      zIndex: 10,
      transform: [{ translateX: 0 }, { translateY: ty }, { rotate: '0deg' }, { scale }],
    };
  });

  const rightStampStyle = useAnimatedStyle(() => {
    if (cardIndex !== activeIndexSV.value) return { opacity: 0 };
    const opacity = interpolate(
      translateX.value,
      [18, SWIPE_THRESHOLD * 0.85],
      [0, 1],
      Extrapolation.CLAMP
    );
    return { opacity };
  });

  const leftStampStyle = useAnimatedStyle(() => {
    if (cardIndex !== activeIndexSV.value) return { opacity: 0 };
    const opacity = interpolate(
      translateX.value,
      [-SWIPE_THRESHOLD * 0.85, -18],
      [1, 0],
      Extrapolation.CLAMP
    );
    return { opacity };
  });

  const cardNode = (
    <Animated.View
      style={[styles.cardSlot, animatedCardStyle]}
      pointerEvents={isTop ? 'auto' : 'none'}
    >
      {children}

      <Animated.View pointerEvents="none" style={[styles.stampWrap, styles.stampRightWrap, rightStampStyle]}>
        <View style={[styles.stampBadge, styles.stampRightBadge]}>
          <Text style={styles.stampText}>{rightLabel}</Text>
        </View>
      </Animated.View>

      <Animated.View pointerEvents="none" style={[styles.stampWrap, styles.stampLeftWrap, leftStampStyle]}>
        <View style={[styles.stampBadge, styles.stampLeftBadge]}>
          <Text style={styles.stampText}>{leftLabel}</Text>
        </View>
      </Animated.View>
    </Animated.View>
  );

  if (isTop) {
    return <GestureDetector gesture={panGesture}>{cardNode}</GestureDetector>;
  }

  return cardNode;
}

function SwipeCardDeckInner<T extends { id: string }>(
  {
    cards,
    deckKey,
    renderCard,
    onSwipeLeft,
    onSwipeRight,
    onSwipedAll,
    leftLabel = 'AGAIN',
    rightLabel = 'I KNOW',
  }: SwipeCardDeckProps<T>,
  ref: React.ForwardedRef<SwipeCardDeckHandle>
) {
  const [currentIndex, setCurrentIndex] = useState(0);

  const activeIndexSV = useSharedValue(0);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const isAnimatingSV = useSharedValue(false);
  const totalCardsSV = useSharedValue(cards.length);

  const cardsRef = useRef(cards);
  cardsRef.current = cards;
  const callbacksRef = useRef({ onSwipeLeft, onSwipeRight, onSwipedAll });
  callbacksRef.current = { onSwipeLeft, onSwipeRight, onSwipedAll };

  useEffect(() => {
    totalCardsSV.value = cards.length;
  }, [cards.length, totalCardsSV]);

  useEffect(() => {
    activeIndexSV.value = 0;
    translateX.value = 0;
    translateY.value = 0;
    isAnimatingSV.value = false;
    totalCardsSV.value = cards.length;
    setCurrentIndex(0);
  }, [deckKey, cards.length, activeIndexSV, translateX, translateY, isAnimatingSV, totalCardsSV]);

  const commitSwipeJS = useCallback((swipedIdx: number, direction: -1 | 1) => {
    const list = cardsRef.current;
    const swipedCard = list[swipedIdx];
    const nextIdx = swipedIdx + 1;

    setCurrentIndex(nextIdx);

    if (swipedCard) {
      if (direction === 1) {
        callbacksRef.current.onSwipeRight(swipedCard, swipedIdx);
      } else {
        callbacksRef.current.onSwipeLeft(swipedCard, swipedIdx);
      }
    }

    if (nextIdx >= list.length) {
      callbacksRef.current.onSwipedAll();
    }
  }, []);

  const triggerProgrammaticSwipe = useCallback(
    (direction: -1 | 1) => {
      if (isAnimatingSV.value || activeIndexSV.value >= totalCardsSV.value) {
        return;
      }
      isAnimatingSV.value = true;
      translateY.value = withTiming(-14, { duration: 230 });
      translateX.value = withTiming(direction * EXIT_DISTANCE, { duration: 230 }, (finished) => {
        if (!finished) {
          translateX.value = 0;
          translateY.value = 0;
          isAnimatingSV.value = false;
          return;
        }
        const swipedIdx = activeIndexSV.value;
        activeIndexSV.value = swipedIdx + 1;
        translateX.value = 0;
        translateY.value = 0;
        isAnimatingSV.value = false;
        runOnJS(commitSwipeJS)(swipedIdx, direction);
      });
    },
    [activeIndexSV, commitSwipeJS, isAnimatingSV, totalCardsSV, translateX, translateY]
  );

  const undoToCard = useCallback(
    (targetIndex: number, fromDirection: -1 | 1): boolean => {
      if (isAnimatingSV.value || targetIndex < 0 || targetIndex >= cardsRef.current.length) {
        return false;
      }
      isAnimatingSV.value = true;
      translateX.value = fromDirection * EXIT_DISTANCE * 0.75;
      translateY.value = -12;
      activeIndexSV.value = targetIndex;
      setCurrentIndex(targetIndex);

      translateY.value = withSpring(0, { damping: 18, stiffness: 230 });
      translateX.value = withSpring(0, { damping: 18, stiffness: 230 }, () => {
        isAnimatingSV.value = false;
      });
      return true;
    },
    [activeIndexSV, isAnimatingSV, translateX, translateY]
  );

  useImperativeHandle(
    ref,
    () => ({
      swipeLeft: () => triggerProgrammaticSwipe(-1),
      swipeRight: () => triggerProgrammaticSwipe(1),
      undoToCard,
      getCurrentIndex: () => activeIndexSV.value,
    }),
    [activeIndexSV, triggerProgrammaticSwipe, undoToCard]
  );

  const panGesture = Gesture.Pan()
    .minDistance(12)
    .onUpdate((e) => {
      if (isAnimatingSV.value || activeIndexSV.value >= totalCardsSV.value) return;
      translateX.value = e.translationX;
      translateY.value = e.translationY * 0.45;
    })
    .onEnd((e) => {
      if (isAnimatingSV.value || activeIndexSV.value >= totalCardsSV.value) return;

      const absX = Math.abs(e.translationX);
      const isQuickFlick = Math.abs(e.velocityX) > 650 && absX > 36;
      const shouldCommit = absX >= SWIPE_THRESHOLD || isQuickFlick;

      if (shouldCommit) {
        const direction: -1 | 1 =
          absX > 8 ? (e.translationX > 0 ? 1 : -1) : e.velocityX >= 0 ? 1 : -1;
        isAnimatingSV.value = true;

        translateY.value = withTiming(e.translationY * 0.7, { duration: 200 });
        translateX.value = withTiming(direction * EXIT_DISTANCE, { duration: 200 }, (finished) => {
          if (!finished) {
            translateX.value = 0;
            translateY.value = 0;
            isAnimatingSV.value = false;
            return;
          }
          const swipedIdx = activeIndexSV.value;
          activeIndexSV.value = swipedIdx + 1;
          translateX.value = 0;
          translateY.value = 0;
          isAnimatingSV.value = false;
          runOnJS(commitSwipeJS)(swipedIdx, direction);
        });
      } else {
        translateX.value = withSpring(0, { damping: 17, stiffness: 240, mass: 0.8 });
        translateY.value = withSpring(0, { damping: 17, stiffness: 240, mass: 0.8 });
      }
    })
    .onFinalize(() => {
      if (!isAnimatingSV.value && (translateX.value !== 0 || translateY.value !== 0)) {
        translateX.value = withSpring(0, { damping: 17, stiffness: 240, mass: 0.8 });
        translateY.value = withSpring(0, { damping: 17, stiffness: 240, mass: 0.8 });
      }
    });

  if (currentIndex >= cards.length) {
    return <View style={styles.deckArea} />;
  }

  const sliceEnd = Math.min(cards.length, currentIndex + STACK_VISIBLE);
  const visibleEntries: { card: T; index: number }[] = [];
  for (let i = sliceEnd - 1; i >= currentIndex; i--) {
    visibleEntries.push({ card: cards[i], index: i });
  }

  return (
    <View style={styles.deckArea}>
      {visibleEntries.map(({ card, index }) => {
        const isTop = index === currentIndex;
        return (
          <DeckStackItem
            key={`${deckKey}-${card.id}-${index}`}
            cardIndex={index}
            activeIndexSV={activeIndexSV}
            translateX={translateX}
            translateY={translateY}
            leftLabel={leftLabel}
            rightLabel={rightLabel}
            isTop={isTop}
            panGesture={panGesture}
          >
            {renderCard(card, index, isTop)}
          </DeckStackItem>
        );
      })}
    </View>
  );
}

export const SwipeCardDeck = forwardRef(SwipeCardDeckInner) as <T extends { id: string }>(
  props: SwipeCardDeckProps<T> & { ref?: React.ForwardedRef<SwipeCardDeckHandle> }
) => React.ReactElement;

const styles = StyleSheet.create({
  deckArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardSlot: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stampWrap: {
    position: 'absolute',
    top: 28,
    zIndex: 40,
  },
  stampRightWrap: {
    left: 36,
    transform: [{ rotate: '-10deg' }],
  },
  stampLeftWrap: {
    right: 36,
    transform: [{ rotate: '10deg' }],
  },
  stampBadge: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 2,
  },
  stampRightBadge: {
    backgroundColor: '#4CAF50',
    borderColor: '#81C784',
  },
  stampLeftBadge: {
    backgroundColor: '#F44336',
    borderColor: '#E57373',
  },
  stampText: {
    color: '#FFF',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 1,
  },
});
