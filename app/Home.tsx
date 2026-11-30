import AsyncStorage from '@react-native-async-storage/async-storage';
import { DrawerNavigationProp } from '@react-navigation/drawer';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { VStack } from '@/components/ui/vstack';
import {
  glassCardCenteredClassName,
  glassCardStyle,
  HOME_HORIZONTAL_PADDING,
  homeContentStackClassName,
  glassSurfaceStyle,
  layout,
} from '@/app/constants/screenLayout';
import {
  fetchSleepPrediction,
  formatPredictionDisplay,
  formatTimeSinceLastSleep,
  getOverdueMinutes,
  isSleepTimerRunning,
  MISSED_NAP_GRACE_MINUTES,
  type SleepPrediction,
} from '@/app/utils/sleepPrediction';
import {
  formatFeedingTimerDisplay,
  formatSleepTimerDisplay,
  isFeedingTimerRun,
} from '@/app/utils/homeActiveTimer';
import {
  fetchActiveTimerRun,
  fetchHistoryPanelTimerRuns,
  type TimerRunApiRecord,
} from '@/app/utils/timerHistory';
import {
  getStoredPausedElapsedForRun,
  refreshWidgetState,
} from '@/app/utils/widgetStorage';
import { useAuth } from './context/AuthContext';
import { useRevenueCat } from './context/RevenueCatContext';
import HomeNapPredictionCarousel, {
  type HomeNapPredictionSlide,
} from './sharedComponents/home/HomeNapPredictionCarousel';
import GlassBackground from './sharedComponents/GlassBackground';
import HomeRoutineCard from './sharedComponents/home/HomeRoutineCard';
import ScreenComponent from './sharedComponents/ScreenComponent';

type RootDrawerParamList = {
  Home: undefined;
  Timer: undefined;
  NapTimeline: undefined;
  AddFeeding: undefined;
  AddDiaper: undefined;
  Sounds: undefined;
};

type NavigationProp = DrawerNavigationProp<RootDrawerParamList, 'Home'>;

const PREDICTION_PANEL_HEIGHT = '32%';
const ACTIONS_HEIGHT = '58%';
const HOME_SECTION_GAP = '5%';
const CLOCK_TICK_MS = 30 * 1000;
// A running timer shows seconds, so redraw every second while one runs.
const RUNNING_CLOCK_TICK_MS = 1000;

const Home: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const { user } = useAuth();
  const { presentPaywall } = useRevenueCat();
  const isProUser = user?.subscription_type === 'pro';
  const [prediction, setPrediction] = useState<SleepPrediction | null>(null);
  const [activeNapCount, setActiveNapCount] = useState<number | null>(null);
  const [lastSleepEnd, setLastSleepEnd] = useState<string | null>(null);
  const [feedingRun, setFeedingRun] = useState<TimerRunApiRecord | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(true);
  const [carouselWidth, setCarouselWidth] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [loaded] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  const navigateOrPaywall = useCallback(
    (route: keyof Omit<RootDrawerParamList, 'Home' | 'Timer'>) => {
      if (!isProUser) {
        void presentPaywall();
        return;
      }
      navigation.navigate(route);
    },
    [isProUser, navigation, presentPaywall]
  );
  const loadHomeData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setIsLoading(true);
    try {
      const token = await AsyncStorage.getItem('token');
      if (!token) {
        setPrediction(null);
        setActiveNapCount(null);
        setLastSleepEnd(null);
        setFeedingRun(null);
        return;
      }

      const [nextPrediction, recentSleeps, activeRun] = await Promise.all([
        fetchSleepPrediction(token),
        // Newest first; a failure here only hides the "last sleep" line.
        fetchHistoryPanelTimerRuns(token, { run_type: 'sleeping' }).catch(
          () => null
        ),
        // Sleep timers come back in the prediction; this adds feeding ones.
        fetchActiveTimerRun(token).catch(() => null),
      ]);
      setPrediction(nextPrediction);
      setFeedingRun(isFeedingTimerRun(activeRun) ? activeRun : null);
      setLastSleepEnd(recentSleeps?.[0]?.end_time ?? null);
      setNow(new Date());
      setActiveNapCount((current) => {
        const counts = [
          nextPrediction.daily_nap_count,
          nextPrediction.daily_nap_count_alt,
        ].filter((count): count is number => count != null);
        if (current != null && counts.includes(current)) return current;
        return nextPrediction.daily_nap_count;
      });
      void refreshWidgetState(token);
    } catch {
      setPrediction(null);
      setActiveNapCount(null);
      setLastSleepEnd(null);
      setFeedingRun(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadHomeData();
    }, [loadHomeData])
  );

  // Keep "min ago" text and a running timer's clock current while the screen
  // is open. Once an overdue nap passes the grace period the API has moved on
  // to the next slot, so fetch the new prediction.
  const clockRunning =
    feedingRun != null || isSleepTimerRunning(prediction?.status);
  useFocusEffect(
    useCallback(() => {
      // Start from the current time, not the last (up to 30 s old) tick.
      setNow(new Date());
      const tick = setInterval(() => {
        const current = new Date();
        setNow(current);
        const graceExpired = [
          prediction,
          ...(prediction?.range_predictions ?? []),
        ].some(
          (entry) =>
            entry != null &&
            getOverdueMinutes(entry, current) > MISSED_NAP_GRACE_MINUTES
        );
        if (graceExpired) void loadHomeData({ silent: true });
      }, clockRunning ? RUNNING_CLOCK_TICK_MS : CLOCK_TICK_MS);
      return () => clearInterval(tick);
    }, [clockRunning, loadHomeData, prediction])
  );

  const napTabCounts = prediction
    ? [
        prediction.daily_nap_count,
        prediction.daily_nap_count_alt,
      ].filter((count): count is number => count != null)
    : [];
  const sleepTimerRunning = isSleepTimerRunning(prediction?.status);
  // Only one timer runs at a time; a feeding timer takes over the panel.
  const runningTimerRoute: 'Timer' | 'AddFeeding' | null = feedingRun
    ? 'AddFeeding'
    : sleepTimerRunning
      ? 'Timer'
      : null;
  const timerRunning = runningTimerRoute != null;
  const slides: HomeNapPredictionSlide[] = useMemo(() => {
    if (!prediction) return [];

    const runningDisplay = feedingRun
      ? formatFeedingTimerDisplay(
          feedingRun,
          now,
          getStoredPausedElapsedForRun(feedingRun.start_time) ??
            (feedingRun.paused ? (feedingRun.duration ?? 0) : null)
        )
      : sleepTimerRunning
        ? formatSleepTimerDisplay(
            prediction,
            now,
            prediction.active_sleep
              ? getStoredPausedElapsedForRun(prediction.active_sleep.start_time)
              : null
          )
        : null;
    const timeSinceLastSleep = formatTimeSinceLastSleep(lastSleepEnd, now);

    return napTabCounts.map((count) => {
      const countPrediction =
        runningDisplay != null
          ? prediction
          : (prediction.range_predictions?.find(
              (entry) => entry.daily_nap_count === count
            ) ?? prediction);

      const display =
        runningDisplay ?? formatPredictionDisplay(countPrediction, now);
      // The subtitle slot holds the overdue grace-period note when there is
      // one; otherwise use it for the time since the last nap or night.
      const showTimeSince =
        runningDisplay == null &&
        display.subtitle == null &&
        (countPrediction.status === 'next_nap' ||
          countPrediction.status === 'bedtime');

      return {
        count,
        display:
          showTimeSince && timeSinceLastSleep
            ? { ...display, subtitle: timeSinceLastSleep }
            : display,
      };
    });
  }, [feedingRun, lastSleepEnd, napTabCounts, now, prediction, sleepTimerRunning]);

  if (!loaded) {
    return null;
  }

  return (
    <ScreenComponent contentFlex>
      <View
        className="flex-1 min-h-0"
        style={{
          paddingTop: layout.space8,
          paddingBottom: layout.space8,
          paddingHorizontal: HOME_HORIZONTAL_PADDING,
        }}
      >
        <View className={`${homeContentStackClassName} flex-1 min-h-0`}>
          <VStack
            className={`${glassCardCenteredClassName} justify-center`}
            style={[
              glassCardStyle,
              glassSurfaceStyle,
              { height: PREDICTION_PANEL_HEIGHT, minHeight: 0 },
            ]}
          >
            <GlassBackground borderRadius={glassCardStyle.borderRadius as number} />
            <Pressable
              className="w-full"
              disabled={isLoading || runningTimerRoute == null}
              onPress={() => {
                if (runningTimerRoute) navigation.navigate(runningTimerRoute);
              }}
              accessibilityRole={runningTimerRoute ? 'button' : undefined}
              accessibilityLabel={
                runningTimerRoute === 'AddFeeding'
                  ? 'Open feeding timer'
                  : runningTimerRoute === 'Timer'
                    ? 'Open sleep timer'
                    : undefined
              }
              onLayout={(event) => {
                const nextWidth = Math.round(event.nativeEvent.layout.width);
                if (nextWidth > 0 && nextWidth !== carouselWidth) {
                  setCarouselWidth(nextWidth);
                }
              }}
            >
              {isLoading ? (
                <ActivityIndicator color="#ffffff" size="large" />
              ) : slides.length > 0 ? (
                <HomeNapPredictionCarousel
                  slides={slides}
                  activeCount={activeNapCount ?? slides[0].count}
                  onChange={setActiveNapCount}
                  width={carouselWidth}
                  disabled={timerRunning}
                />
              ) : null}
            </Pressable>
          </VStack>

          <View style={{ height: HOME_SECTION_GAP }} />

          <VStack
            className="w-full"
            style={{ height: ACTIONS_HEIGHT, gap: layout.space12 }}
          >
            <HomeRoutineCard
              title="Add sleep"
              subtitle="Log a nap session"
              iconName="moon-sharp"
              onPress={() => navigation.navigate('Timer')}
              accessibilityLabel="Add sleep"
              style={{ flex: 1, minHeight: 0 }}
            />

            <HomeRoutineCard
              title="Add feeding"
              subtitle="Bottle or nursing"
              iconName="water-sharp"
              onPress={() => navigateOrPaywall('AddFeeding')}
              accessibilityLabel="Add feeding"
              dimmed={!isProUser}
              style={{ flex: 1, minHeight: 0 }}
            />

            <HomeRoutineCard
              title="View timeline"
              subtitle="See today's schedule"
              iconName="calendar-sharp"
              onPress={() => navigateOrPaywall('NapTimeline')}
              accessibilityLabel="View timeline"
              dimmed={!isProUser}
              style={{ flex: 1, minHeight: 0 }}
            />
            <HomeRoutineCard
              title="Add diaper"
              subtitle="Pee or poo"
              iconName="water-sharp"
              communityIconName="emoticon-poop"
              onPress={() => navigateOrPaywall('AddDiaper')}
              accessibilityLabel="Add diaper"
              dimmed={!isProUser}
              style={{ flex: 1, minHeight: 0 }}
            />
          </VStack>
        </View>
      </View>
    </ScreenComponent>
  );
};

export default Home;
