import React, { useState } from 'react';
import {
  StyleProp,
  TouchableOpacity,
  TouchableOpacityProps,
  ViewStyle,
} from 'react-native';

export interface TVPressableProps extends Omit<TouchableOpacityProps, 'style'> {
  style?:
    | StyleProp<ViewStyle>
    | ((state: { pressed: boolean; focused: boolean }) => StyleProp<ViewStyle>);
  hasTVPreferredFocus?: boolean;
  focusable?: boolean;
}

/**
 * TV-safe button wrapper backed by TouchableOpacity (which uses react-native-tvos's
 * class-based TVTouchable handler and never drops OK/DPAD_CENTER events on re-render).
 */
export function TVPressable({
  style,
  onFocus,
  onBlur,
  disabled,
  focusable,
  activeOpacity = 0.8,
  ...rest
}: TVPressableProps) {
  const [focused, setFocused] = useState(false);

  const resolvedStyle =
    typeof style === 'function' ? style({ pressed: false, focused }) : style;

  return (
    <TouchableOpacity
      {...rest}
      disabled={disabled}
      activeOpacity={activeOpacity}
      accessible={!disabled}
      focusable={disabled ? false : focusable ?? true}
      style={resolvedStyle}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
    />
  );
}
