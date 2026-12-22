import React, { useEffect, useMemo, useState } from 'react';
import { Image, ImageStyle, StyleProp, StyleSheet, Text, View } from 'react-native';
import { ICE_COLORS } from '@/constants/IceTheme';
import { getPosterCandidates } from '@/services/imageUrl';

interface IceCoverImageProps {
  url?: string;
  title?: string;
  size?: 'card' | 'hero';
  style?: StyleProp<ImageStyle>;
  blurRadius?: number;
}

export function IceCoverImage({
  url,
  title,
  size = 'card',
  style,
  blurRadius,
}: IceCoverImageProps) {
  const candidates = useMemo(() => getPosterCandidates(url, size), [url, size]);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [url, size]);

  const current = candidates[idx];
  if (!current) {
    return (
      <View style={[styles.fallback, style as any]}>
        {!!title && (
          <Text style={styles.fallbackText} numberOfLines={2}>
            {title}
          </Text>
        )}
      </View>
    );
  }

  return (
    <Image
      source={current as any}
      style={style}
      resizeMode="cover"
      blurRadius={blurRadius}
      fadeDuration={150}
      onError={() => {
        if (idx + 1 < candidates.length) {
          setIdx((n) => n + 1);
        } else {
          setIdx(candidates.length);
        }
      }}
    />
  );
}

const styles = StyleSheet.create({
  fallback: {
    backgroundColor: ICE_COLORS.gray[900],
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  fallbackText: {
    color: ICE_COLORS.gray[500],
    fontSize: 12,
    textAlign: 'center',
  },
});
