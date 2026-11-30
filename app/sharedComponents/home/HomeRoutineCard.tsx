import { Ionicons, MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleProp, View, ViewStyle } from 'react-native';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import {
  GLASS_ACCENT,
  GLASS_ON_ACCENT,
  GLASS_TEXT_MUTED,
  GLASS_TEXT,
  homeRoutineCardClassName,
  homeRoutineCardStyle,
  glassSurfaceStyle as CARD_BACKGROUND,
  layout,
} from '@/app/constants/screenLayout';
import GlassBackground from '../GlassBackground';

const SUBTITLE_MAX_FONT_SCALE = 1.05;
const CHEVRON_SIZE = layout.iconXl * 1.4;

// Solid gold circle with a navy icon: the brightest thing on each card.
const ICON_CIRCLE_BACKGROUND = GLASS_ACCENT;

type HomeRoutineCardProps = {
  title: string;
  subtitle: string;
  iconName: keyof typeof Ionicons.glyphMap;
  /** Use a Material Community icon instead (Ionicons has no diaper or poo). */
  communityIconName?: keyof typeof MaterialCommunityIcons.glyphMap;
  onPress: () => void;
  accessibilityLabel: string;
  dimmed?: boolean;
  style?: StyleProp<ViewStyle>;
};

const HomeRoutineCard: React.FC<HomeRoutineCardProps> = ({
  title,
  subtitle,
  iconName,
  communityIconName,
  onPress,
  accessibilityLabel,
  dimmed = false,
  style,
}) => (
  <Pressable
    className={homeRoutineCardClassName}
    style={[
      homeRoutineCardStyle,
      CARD_BACKGROUND,
      style,
      dimmed ? { opacity: 0.45 } : undefined,
    ]}
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
  >
    <GlassBackground borderRadius={homeRoutineCardStyle.borderRadius as number} />
    <View
      className="rounded-full items-center justify-center"
      style={{
        height: layout.iconCircle,
        width: layout.iconCircle,
        marginRight: layout.space12,
        backgroundColor: ICON_CIRCLE_BACKGROUND,
      }}
    >
      {communityIconName ? (
        <MaterialCommunityIcons name={communityIconName} size={layout.iconLg} color={GLASS_ON_ACCENT} />
      ) : (
        <Ionicons name={iconName} size={layout.iconLg} color={GLASS_ON_ACCENT} />
      )}
    </View>
    <VStack className="flex-1" style={{ gap: layout.space4 }}>
      {/* One line each. The longer subtitle grows less with the system text
          size so it still fits on narrow phones. */}
      <Text
        className="font-semibold"
        numberOfLines={1}
        style={{ fontSize: layout.fontXl, color: GLASS_TEXT }}
      >
        {title}
      </Text>
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={SUBTITLE_MAX_FONT_SCALE}
        style={{ fontSize: layout.fontLg, color: GLASS_TEXT_MUTED }}
      >
        {subtitle}
      </Text>
    </VStack>
    {/* Material's chevron has a heavier stroke than Ionicons'. Its glyph has
        built-in side padding, so pull it right to keep the card's edge spacing. */}
    <MaterialIcons
      name="chevron-right"
      size={CHEVRON_SIZE}
      color={GLASS_ACCENT}
      style={{ marginRight: -CHEVRON_SIZE * 0.25 }}
    />
  </Pressable>
);

export default HomeRoutineCard;
