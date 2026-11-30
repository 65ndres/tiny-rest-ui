import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import {
  GLASS_ACCENT,
  GLASS_TEXT_MUTED,
  layout,
  timerSettingRowClassName,
  timerSettingRowStyle,
} from '@/app/constants/screenLayout';

export type TimerRadioOption<T extends string> = {
  value: T;
  label: string;
  /** Small note under the option, e.g. "last" for the side used last time. */
  note?: string;
};

type TimerRadioRowProps<T extends string> = {
  label: string;
  options: TimerRadioOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Read before the options by screen readers, e.g. "Nursing side". */
  accessibilityLabel: string;
};

/** A settings row (like TimerSettingRow) whose value is picked with radio buttons. */
const TimerRadioRow = <T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  accessibilityLabel,
}: TimerRadioRowProps<T>) => (
  <View
    className={timerSettingRowClassName}
    style={timerSettingRowStyle}
    accessibilityRole="radiogroup"
    accessibilityLabel={accessibilityLabel}
  >
    <Text
      className="text-white font-semibold"
      numberOfLines={1}
      style={{ fontSize: layout.fontXl, marginRight: layout.space8 }}
    >
      {label}
    </Text>
    <View className="flex-row items-center" style={{ gap: layout.space16 }}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            disabled={disabled}
            hitSlop={8}
            accessibilityRole="radio"
            accessibilityLabel={option.note ? `${option.label}, ${option.note}` : option.label}
            accessibilityState={{ checked: selected, disabled }}
            className="flex-row items-center"
            style={{ gap: layout.space6, opacity: disabled && !selected ? 0.4 : 1 }}
          >
            <Ionicons
              name={selected ? 'radio-button-on' : 'radio-button-off'}
              size={layout.iconXl}
              color={selected ? GLASS_ACCENT : GLASS_TEXT_MUTED}
            />
            <View>
              <Text
                className="text-white font-semibold"
                numberOfLines={1}
                style={{ fontSize: layout.fontLg }}
              >
                {option.label}
              </Text>
              {option.note ? (
                <Text
                  numberOfLines={1}
                  style={{ fontSize: layout.fontXs, color: GLASS_TEXT_MUTED }}
                >
                  {option.note}
                </Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  </View>
);

export default TimerRadioRow;
