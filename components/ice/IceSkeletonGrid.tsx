import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { ICE_COLORS } from '@/constants/IceTheme';

interface IceSkeletonGridProps {
  count?: number;
  cardWidth?: number;
}

export function IceSkeletonGrid({ count = 12, cardWidth = 156 }: IceSkeletonGridProps) {
  const opacity = useSharedValue(0.35);

  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.8, { duration: 700, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.35, { duration: 700, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [opacity]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <View style={styles.grid}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={{ width: cardWidth }}>
          <Animated.View style={[styles.cover, animStyle]} />
          <Animated.View style={[styles.titleLine, animStyle]} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 18,
  },
  cover: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: 10,
    backgroundColor: ICE_COLORS.glass07,
  },
  titleLine: {
    marginTop: 8,
    height: 14,
    width: '78%',
    borderRadius: 4,
    backgroundColor: ICE_COLORS.glass07,
  },
});
