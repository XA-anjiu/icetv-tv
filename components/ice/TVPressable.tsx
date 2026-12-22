import React from 'react';
import { Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';

export interface TVPressableProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean; focused: boolean }) => StyleProp<ViewStyle>);
}

/**
 * Drop-in Pressable wrapper that ALWAYS passes a function `style` to RN Pressable.
 * In react-native-tvos@0.74, Pressable only tracks internal `focused` state
 * (required to dispatch `onPress` on TV OK/Select/DPAD_CENTER) when `style` or `children` is a function!
 */
export function TVPressable({ style, ...rest }: TVPressableProps) {
  return (
    <Pressable
      {...rest}
      focusable={rest.disabled ? false : rest.focusable ?? true}
      style={(state) => {
        const s = state as { pressed: boolean; focused?: boolean };
        const resolved =
          typeof style === 'function'
            ? style({ pressed: s.pressed, focused: !!s.focused })
            : style;
        return resolved;
      }}
    />
  );
}
