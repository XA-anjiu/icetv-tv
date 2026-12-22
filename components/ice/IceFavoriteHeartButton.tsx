import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Heart } from 'lucide-react-native';
import { ICE_COLORS } from '@/constants/IceTheme';
import { TVPressable as Pressable } from './TVPressable';

const PARTICLES = Array.from({ length: 10 }, (_, i) => {
  const angle = (i * 36 * Math.PI) / 180;
  const distance = i % 2 === 0 ? 22 : 16;
  const size = i % 2 === 0 ? 4.5 : 3.5;
  const color = i % 3 === 0 ? '#fda4af' : '#f43f5e';
  return { angle, distance, size, color };
});

interface IceFavoriteHeartButtonProps {
  favorited: boolean;
  onToggle: () => void;
  label?: string;
}

export function IceFavoriteHeartButton({
  favorited,
  onToggle,
  label,
}: IceFavoriteHeartButtonProps) {
  const [focused, setFocused] = useState(false);

  const heartScale = useSharedValue(1);
  const ringScale = useSharedValue(0.35);
  const ringOpacity = useSharedValue(0);
  const particleProgress = useSharedValue(0);

  const triggerLikeAnim = () => {
    const easeOut = Easing.bezier(0.16, 1, 0.3, 1);
    heartScale.value = withSequence(
      withTiming(0.72, { duration: 90, easing: easeOut }),
      withTiming(1.26, { duration: 180, easing: easeOut }),
      withTiming(0.94, { duration: 130, easing: easeOut }),
      withTiming(1.04, { duration: 120, easing: easeOut }),
      withTiming(1, { duration: 120, easing: easeOut }),
    );
    ringScale.value = 0.35;
    ringOpacity.value = 0;
    ringOpacity.value = withDelay(
      60,
      withSequence(
        withTiming(0.75, { duration: 80 }),
        withTiming(0, { duration: 480, easing: easeOut }),
      ),
    );
    ringScale.value = withDelay(60, withTiming(1.45, { duration: 560, easing: easeOut }));

    particleProgress.value = 0;
    particleProgress.value = withDelay(110, withTiming(1, { duration: 620, easing: easeOut }));
  };

  const triggerUnlikeAnim = () => {
    heartScale.value = withSequence(
      withTiming(0.78, { duration: 130 }),
      withTiming(1, { duration: 190 }),
    );
  };

  const handlePress = () => {
    if (!favorited) triggerLikeAnim();
    else triggerUnlikeAnim();
    onToggle();
  };

  const heartAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: heartScale.value }],
  }));

  const ringAnimStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.value,
    transform: [{ scale: ringScale.value }],
  }));

  return (
    <Pressable
      onPress={handlePress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[
        styles.button,
        favorited && styles.buttonFavorited,
        focused && styles.buttonFocused,
      ]}
    >
      <View style={styles.iconBox}>
        <Animated.View pointerEvents="none" style={[styles.ring, ringAnimStyle]} />
        {PARTICLES.map((p, idx) => (
          <ParticleDot key={idx} progress={particleProgress} {...p} />
        ))}
        <Animated.View style={heartAnimStyle}>
          <Heart
            size={16}
            color={favorited ? ICE_COLORS.rose500 : ICE_COLORS.gray[200]}
            fill={favorited ? ICE_COLORS.rose500 : 'transparent'}
          />
        </Animated.View>
      </View>
      <Text style={[styles.label, favorited && styles.labelFavorited]}>
        {label ?? (favorited ? '已收藏' : '收藏')}
      </Text>
    </Pressable>
  );
}

function ParticleDot({
  progress,
  angle,
  distance,
  size,
  color,
}: {
  progress: Animated.SharedValue<number>;
  angle: number;
  distance: number;
  size: number;
  color: string;
}) {
  const style = useAnimatedStyle(() => {
    const t = progress.value;
    if (t <= 0 || t >= 1) {
      return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 0 }] };
    }
    const r = distance * (0.4 + 0.6 * t);
    const dx = Math.cos(angle) * r;
    const dy = Math.sin(angle) * r;
    const scale = t < 0.35 ? t / 0.35 : 1 - (t - 0.35) / 0.65;
    const opacity = t < 0.7 ? 1 : (1 - t) / 0.3;
    return {
      opacity,
      transform: [{ translateX: dx }, { translateY: dy }, { scale }],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.particle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          marginLeft: -size / 2,
          marginTop: -size / 2,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.glass10,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  buttonFavorited: {
    backgroundColor: 'rgba(244, 63, 94, 0.14)',
  },
  buttonFocused: {
    borderColor: ICE_COLORS.brand[400],
    backgroundColor: ICE_COLORS.glass15,
  },
  iconBox: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: ICE_COLORS.rose500,
  },
  particle: {
    position: 'absolute',
    top: '50%',
    left: '50%',
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    color: ICE_COLORS.gray[200],
  },
  labelFavorited: {
    color: '#fda4af',
  },
});
