import React, { memo, useState } from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ICE_COLORS } from '@/constants/IceTheme';
import { IceCoverImage } from './IceCoverImage';
import { TVPressable as Pressable } from './TVPressable';

interface IcePosterCardProps {
  poster?: string;
  title: string;
  badge?: string;
  subtitle?: string;
  progress?: number; // 0..100
  width?: number;
  style?: ViewStyle;
  onPress?: () => void;
  hasTVPreferredFocus?: boolean;
}

export const IcePosterCard = memo(function IcePosterCard({
  poster,
  title,
  badge,
  subtitle,
  progress,
  width,
  style,
  onPress,
  hasTVPreferredFocus,
}: IcePosterCardProps) {
  const [focused, setFocused] = useState(false);

  return (
    <Pressable
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      hasTVPreferredFocus={hasTVPreferredFocus}
      style={[styles.wrapper, width ? { width } : null, style]}
    >
      <View style={[styles.cardInner, focused && styles.cardInnerFocused]}>
        <View style={[styles.cover, focused && styles.coverFocused]}>
          <IceCoverImage url={poster} title={title} size="card" style={styles.image} />

          {focused && (
            <LinearGradient
              colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.52)']}
              locations={[0.4, 1]}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
          )}

          {!!badge && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{badge}</Text>
            </View>
          )}

          {typeof progress === 'number' && progress > 0 && (
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${Math.min(100, Math.max(0, progress))}%` },
                ]}
              />
            </View>
          )}
        </View>

        <Text
          style={[styles.title, focused && styles.titleFocused]}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {title}
        </Text>
        {!!subtitle && (
          <Text style={styles.subtitle} numberOfLines={1} ellipsizeMode="tail">
            {subtitle}
          </Text>
        )}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    width: 156,
  },
  cardInner: {
    width: '100%',
  },
  cardInnerFocused: {
    transform: [{ scale: 1.04 }, { translateY: -3 }],
  },
  cover: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: ICE_COLORS.gray[900],
    borderWidth: 2,
    borderColor: ICE_COLORS.borderSubtle,
  },
  coverFocused: {
    borderColor: ICE_COLORS.brand[400],
  },
  image: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    backgroundColor: ICE_COLORS.gray[900],
  },
  placeholderText: {
    color: ICE_COLORS.gray[500],
    fontSize: 12,
    textAlign: 'center',
  },
  badge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: ICE_COLORS.badgeBg,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: {
    color: ICE_COLORS.white,
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  progressFill: {
    height: '100%',
    backgroundColor: ICE_COLORS.brand[500],
  },
  title: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 18,
    color: ICE_COLORS.gray[100],
    fontWeight: '500',
  },
  titleFocused: {
    color: ICE_COLORS.brand[300],
  },
  subtitle: {
    marginTop: 2,
    fontSize: 12,
    color: ICE_COLORS.gray[500],
  },
});
