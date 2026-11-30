import React from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import GlassBackground from '@/app/sharedComponents/GlassBackground';
import {
  GLASS_ACCENT,
  glassCardClassName,
  glassCardStyle,
  glassSurfaceStyle,
  layout,
  timerSectionLabelClassName,
  timerSectionLabelStyle,
} from '@/app/constants/screenLayout';

type TimerSectionCardProps = {
  title?: string;
  titleClassName?: string;
  titleStyle?: object;
  showAccent?: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Extra style for the inner stack, e.g. flexGrow: 1 to fill a min height. */
  contentStyle?: StyleProp<ViewStyle>;
};

const TimerGradientAccent: React.FC = () => (
  <View
    className="rounded-full overflow-hidden justify-between"
    style={{
      width: layout.space8,
      height: layout.tileMinHeight,
      marginRight: layout.space12,
    }}
  >
    {/* Moon gold, brightening toward the bottom. */}
    <View className="h-[32%] rounded-t-full" style={{ backgroundColor: GLASS_ACCENT, opacity: 0.35 }} />
    <View className="h-[32%]" style={{ backgroundColor: GLASS_ACCENT, opacity: 0.6 }} />
    <View className="h-[32%] rounded-b-full" style={{ backgroundColor: GLASS_ACCENT }} />
  </View>
);

const TimerSectionCard: React.FC<TimerSectionCardProps> = ({
  title,
  titleClassName,
  titleStyle,
  showAccent = false,
  children,
  style,
  contentStyle,
}) => (
  <View
    className={`${glassCardClassName}${showAccent ? ' flex-row' : ''}`}
    style={[
      glassCardStyle,
      glassSurfaceStyle,
      showAccent ? { alignItems: 'flex-start' } : null,
      style,
    ]}
  >
    <GlassBackground borderRadius={glassCardStyle.borderRadius as number} />
    {showAccent ? <TimerGradientAccent /> : null}
    <VStack className={showAccent ? 'flex-1' : 'w-full'} style={[{ flexShrink: 0 }, contentStyle]}>
      {title ? (
        <Text
          className={titleClassName ?? timerSectionLabelClassName}
          style={titleStyle ?? timerSectionLabelStyle}
        >
          {title}
        </Text>
      ) : null}
      {children}
    </VStack>
  </View>
);

export default TimerSectionCard;
