import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ScrollView, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import {
  GLASS_ACCENT,
  GLASS_ON_ACCENT,
  layout,
  mutedTextClassName,
  mutedTextStyle,
  stackGapStyle,
  timerContentStackClassName,
} from '@/app/constants/screenLayout';
import TimerOutlineButton from '@/app/sharedComponents/timer/TimerOutlineButton';
import TimerSectionCard from '@/app/sharedComponents/timer/TimerSectionCard';
import { formatNapSchedulePhrase } from '@/app/utils/napSchedule';
import type { NapScheduleOption } from '@/app/utils/napSchedule';
import { vh } from '@/constants/appViewport';
import OnboardingSlideShell from './OnboardingSlideShell';

type TrustSlideProps = {
  babyName: string;
  napSchedule: NapScheduleOption | null;
  onPressNext?: () => void | Promise<void>;
};

/**
 * The App Store rating as it stands (4 ratings, all 5 stars; none has written
 * text yet). Update it if the rating changes; swap back to quotes once real
 * written reviews come in.
 */
export const APP_STORE_RATING = '5.0';

const MOON_BADGE = vh(56);
const APP_STORE_STARS = 5;

/** Five gold stars, the real rating, and where it comes from. */
const AppStoreRating: React.FC = () => (
  <View
    className="items-center"
    style={{ marginTop: layout.space16 }}
    accessible
    accessibilityLabel={`Rated ${APP_STORE_RATING} out of 5 on the App Store`}
  >
    {/* Explicit line heights: large text otherwise gets its top clipped. */}
    <Text style={{ color: GLASS_ACCENT, fontSize: vh(30), lineHeight: vh(38), letterSpacing: vh(4) }}>
      {'★'.repeat(APP_STORE_STARS)}
    </Text>
    <View className="flex-row items-baseline" style={{ gap: layout.space8, marginTop: layout.space4 }}>
      <Text className="text-white font-bold" style={{ fontSize: vh(30), lineHeight: vh(38) }}>
        {APP_STORE_RATING}
      </Text>
      <Text className={mutedTextClassName} style={[mutedTextStyle, { fontSize: layout.fontLg }]}>
        on the App Store
      </Text>
    </View>
  </View>
);

const TrustSlide: React.FC<TrustSlideProps> = ({
  babyName,
  napSchedule,
  onPressNext,
}) => {
  const displayName = babyName.trim() || 'your baby';
  const napPhrase = formatNapSchedulePhrase(napSchedule);

  return (
    <OnboardingSlideShell fillHeight>
      <VStack className={`${timerContentStackClassName} flex-1`} style={[stackGapStyle, { minHeight: 0 }]}>
        {/*
          The card fills the slide down to just above the logo. Its text scrolls
          inside it if it ever needs more room (long names, large text sizes),
          and the button stays pinned at the bottom, so nothing is ever cut off.
        */}
        <TimerSectionCard
          style={{
            flex: 1,
            flexShrink: 1,
            minHeight: 0,
            paddingTop: layout.space12,
            paddingBottom: layout.space24,
          }}
          contentStyle={{ flex: 1, flexShrink: 1, minHeight: 0 }}
        >
          {/*
            Two centered groups (the welcome, then the rating) with the card's
            spare height shared evenly around them; scrolls only if it must.
          */}
          <ScrollView
            testID="trust-slide-content"
            style={{ flex: 1 }}
            contentContainerStyle={{
              flexGrow: 1,
              justifyContent: 'space-around',
              paddingVertical: layout.space16,
            }}
            showsVerticalScrollIndicator={false}
            alwaysBounceVertical={false}
          >
            <View className="items-center">
              <View
                className="items-center justify-center rounded-full"
                style={{
                  width: MOON_BADGE,
                  height: MOON_BADGE,
                  backgroundColor: GLASS_ACCENT,
                  marginBottom: layout.space20,
                }}
              >
                <Ionicons name="moon" size={MOON_BADGE * 0.5} color={GLASS_ON_ACCENT} />
              </View>
              <Text
                className="text-center"
                style={{
                  fontSize: vh(30),
                  fontWeight: 'bold',
                  color: '#ffffff',
                  lineHeight: vh(38),
                }}
              >
                Now relax, we are here to help you.
              </Text>
              <Text
                className={`${mutedTextClassName} text-center`}
                style={[
                  mutedTextStyle,
                  { fontSize: layout.fontLg, lineHeight: vh(27), marginTop: layout.space16 },
                ]}
              >
                Together, we&apos;ll help{' '}
                <Text className="text-white font-bold" style={{ fontSize: layout.fontLg }}>{displayName}</Text>
                {' '}take{' '}
                <Text className="text-white font-bold" style={{ fontSize: layout.fontLg }}>{napPhrase}</Text>
                {' '}with ease.
              </Text>
            </View>

            <View className="items-center">
              {/* A short gold rule marks the change of topic. */}
              <View
                style={{
                  width: layout.space36,
                  height: 2,
                  borderRadius: 1,
                  backgroundColor: GLASS_ACCENT,
                  marginBottom: layout.space20,
                }}
              />
              <Text
                className={`${mutedTextClassName} text-center font-bold`}
                style={[mutedTextStyle, { fontSize: layout.fontLg, lineHeight: vh(27) }]}
              >
                Join other parents who don&apos;t need to guess the next nap time!
              </Text>

              <AppStoreRating />
            </View>
          </ScrollView>

          {onPressNext ? (
            <TimerOutlineButton
              label="Choose a plan"
              iconName="arrow-forward-sharp"
              onPress={() => void onPressNext?.()}
              variant="solid"
              size="xl"
              style={{
                marginTop: layout.space16,
                paddingVertical: layout.space10,
              }}
              accessibilityLabel="Choose a plan"
            />
          ) : null}
        </TimerSectionCard>
      </VStack>
    </OnboardingSlideShell>
  );
};

export default TrustSlide;
