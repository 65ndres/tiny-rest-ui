import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Pressable, type ViewStyle } from 'react-native';
import { Text } from '@/components/ui/text';
import {
  GLASS_INSET_FILL,
  GLASS_TEXT_MUTED,
  TIMER_SOLID_BUTTON_CONTENT_COLOR,
  layout,
  timerButtonStyle,
  timerDestructiveButtonClassName,
  timerOutlineButtonClassName,
  timerPrimaryButtonClassName,
  timerSolidButtonClassName,
} from '@/app/constants/screenLayout';

type TimerOutlineButtonProps = {
  label: string;
  iconName?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
  isLoading?: boolean;
  accessibilityLabel?: string;
  className?: string;
  style?: ViewStyle;
  variant?: 'outline' | 'primary' | 'solid' | 'destructive';
  size?: 'md' | 'lg' | 'xl';
};

const variantClassName = {
  outline: timerOutlineButtonClassName,
  primary: timerPrimaryButtonClassName,
  solid: timerSolidButtonClassName,
  destructive: timerDestructiveButtonClassName,
} as const;

const sizeStyles = {
  md: { fontSize: layout.fontBase, iconSize: layout.iconLg },
  lg: { fontSize: layout.fontLg, iconSize: layout.iconXl },
  xl: { fontSize: layout.fontXl, iconSize: layout.icon2xl },
} as const;

const TimerOutlineButton: React.FC<TimerOutlineButtonProps> = ({
  label,
  iconName,
  onPress,
  disabled = false,
  isLoading = false,
  accessibilityLabel,
  className,
  style,
  variant = 'outline',
  size = 'md',
}) => {
  // Faded gold over navy turns muddy, so a disabled solid button becomes a
  // plain navy button with muted text instead of dropping its opacity.
  const disabledSolid = disabled && variant === 'solid';
  const baseClassName = disabledSolid
    ? 'w-full items-center justify-center flex-row'
    : variantClassName[variant];
  const contentColor = disabledSolid
    ? GLASS_TEXT_MUTED
    : variant === 'solid'
      ? TIMER_SOLID_BUTTON_CONTENT_COLOR
      : 'white';
  const { fontSize, iconSize } = sizeStyles[size];

  return (
  <Pressable
    className={`${baseClassName}${className ? ` ${className}` : ''}${disabled && !disabledSolid ? ' opacity-40' : ''}`}
    style={[timerButtonStyle, disabledSolid ? { backgroundColor: GLASS_INSET_FILL, opacity: 0.7 } : null, style]}
    onPress={onPress}
    disabled={disabled || isLoading}
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel ?? label}
  >
    {isLoading ? (
      <ActivityIndicator color={contentColor} size="small" />
    ) : (
      <>
        {iconName ? (
          <Ionicons
            name={iconName}
            size={iconSize}
            color={contentColor}
            style={{ marginRight: layout.space8 }}
          />
        ) : null}
        <Text className="font-semibold" style={{ color: contentColor, fontSize }}>
          {label}
        </Text>
      </>
    )}
  </Pressable>
  );
};

export default TimerOutlineButton;
