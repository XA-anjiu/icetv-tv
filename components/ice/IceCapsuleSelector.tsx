import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { ICE_COLORS } from '@/constants/IceTheme';
import { TVPressable as Pressable } from './TVPressable';

export interface CapsuleOption {
  label: string;
  value: string;
}

interface IceCapsuleSelectorProps {
  options: CapsuleOption[];
  activeValue: string;
  onChange: (value: string) => void;
}

export function IceCapsuleSelector({ options, activeValue, onChange }: IceCapsuleSelectorProps) {
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});
  const [focusedVal, setFocusedVal] = useState<string | null>(null);

  const pillX = useSharedValue(0);
  const pillW = useSharedValue(0);
  const pillOpacity = useSharedValue(0);

  useEffect(() => {
    const box = layouts[activeValue];
    if (!box) return;
    if (pillOpacity.value === 0) {
      pillX.value = box.x;
      pillW.value = box.width;
      pillOpacity.value = 1;
      return;
    }
    const cfg = { duration: 300, easing: Easing.bezier(0.16, 1, 0.3, 1) };
    pillX.value = withTiming(box.x, cfg);
    pillW.value = withTiming(box.width, cfg);
  }, [activeValue, layouts, pillOpacity, pillW, pillX]);

  const pillStyle = useAnimatedStyle(() => ({
    opacity: pillOpacity.value,
    width: pillW.value,
    transform: [{ translateX: pillX.value }],
  }));

  const onItemLayout = (value: string) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setLayouts((prev) => {
      const cur = prev[value];
      if (cur && Math.abs(cur.x - x) < 1 && Math.abs(cur.width - width) < 1) return prev;
      return { ...prev, [value]: { x, width } };
    });
  };

  if (!options.length) return null;

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll}>
      <View style={styles.track}>
        <Animated.View pointerEvents="none" style={[styles.slider, pillStyle]} />
        {options.map((opt) => {
          const active = opt.value === activeValue;
          const focused = focusedVal === opt.value;
          return (
            <Pressable
              key={opt.value}
              onLayout={onItemLayout(opt.value)}
              onPress={() => onChange(opt.value)}
              onFocus={() => setFocusedVal(opt.value)}
              onBlur={() => setFocusedVal(null)}
              style={[styles.option, focused && styles.optionFocused]}
            >
              <Text style={[styles.label, active ? styles.labelActive : styles.labelIdle]}>
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
  },
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ICE_COLORS.glass06,
    borderRadius: 999,
    padding: 4,
    position: 'relative',
  },
  slider: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 0,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.glass14,
  },
  option: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: 'transparent',
    zIndex: 1,
  },
  optionFocused: {
    borderColor: ICE_COLORS.brand[400],
  },
  label: {
    fontSize: 13,
  },
  labelActive: {
    color: ICE_COLORS.white,
    fontWeight: '600',
  },
  labelIdle: {
    color: ICE_COLORS.gray[400],
    fontWeight: '400',
  },
});
