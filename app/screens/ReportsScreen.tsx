import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DrawerNavigationProp } from '@react-navigation/drawer';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Text } from '@/components/AppText';
import { useAuth } from '@/app/context/AuthContext';
import {
  fetchTimerRunsInRange,
  filterSessionsInRange,
  loadTimerHistoryFromCache,
  type TimerSession,
} from '@/app/utils/timerHistory';
import {
  DEFAULT_DAY_END_MINUTES,
  DEFAULT_DAY_START_MINUTES,
} from '@/app/utils/dayWindow';
import { fetchUserProfile } from '@/app/utils/userProfile';
import {
  buildWeekTimelineDays,
  getWeekTimelineRange,
  WEEK_TIMELINE_RUN_TYPES,
} from '@/app/utils/weekTimeline';
import {
  averageOverTrackedDays,
  buildReportDayStats,
  bucketReportDays,
  canSelectReportDay,
  findSelectedReportDay,
  formatReportDayLabel,
  formatRangeLabel,
  formatReportDuration,
  formatVolume,
  getReportRangeDays,
  prepareAllEntries,
  REPORT_ALL_DAYS,
  sleepEntryTitle,
  hasFeeding,
  hasSleep,
  niceAxis,
  preferredVolumeUnit,
  REPORT_RANGES,
  summarizeFeeding,
  summarizeSleep,
  type ReportBucket,
  type ReportRangeId,
} from '@/app/utils/reportTrends';
import {
  BOTTLE_COLOR,
  NAP_COLOR,
  NIGHT_COLOR,
  NURSING_COLOR,
} from '@/app/constants/timelineColors';
import {
  GLASS_ACCENT,
  GLASS_ON_ACCENT,
  glassCardClassName,
  glassCardStyle,
  glassSurfaceStyle,
  HOME_HORIZONTAL_PADDING,
  layout,
  timerContentStackClassName,
} from '@/app/constants/screenLayout';
import { vh, vw } from '@/constants/appViewport';
import FeedingSegmentTabs from '@/app/sharedComponents/feeding/FeedingSegmentTabs';
import GlassBackground from '@/app/sharedComponents/GlassBackground';
import ScreenComponent from '@/app/sharedComponents/ScreenComponent';
import SessionHistoryList from '@/app/sharedComponents/SessionHistoryList';
import { historyEntryTitle } from '@/app/sharedComponents/HistoryEntrySheet';
import type { EditTimelineEntryParams } from '@/app/screens/EditTimelineEntryScreen';

type ReportTab = 'sleep' | 'feeding' | 'all';

const TABS: { id: ReportTab; label: string }[] = [
  { id: 'sleep', label: 'Sleep' },
  { id: 'feeding', label: 'Feeding' },
  { id: 'all', label: 'All' },
];

type ReportsNavigation = DrawerNavigationProp<{
  Home: undefined;
  EditTimelineEntry: EditTimelineEntryParams;
}>;

const GRID_COLOR = 'rgba(255,255,255,0.12)';
const MUTED_TEXT = 'rgba(255,255,255,0.75)';
// Whole points: a fractional SVG size clips the ring's outer edge.
const DONUT_SIZE = Math.round(vh(130));
const DONUT_STROKE = Math.round(vh(14));
const REPORT_CARD_HEIGHT = '95%';
const AXIS_WIDTH = vw(30);
const MAX_X_LABELS = 8;
const MS_PER_HOUR = 3_600_000;
const SLEEP_AXIS_STEPS_HOURS = [1, 2, 3, 4, 5, 6];
const FEEDING_AXIS_STEPS = [1, 2, 3, 4, 5, 10];

type DayWindow = {
  startMinutes: number;
  endMinutes: number;
};

type DonutSlice = { value: number; color: string };

/** Ring split into slices clockwise from 12 o'clock. */
const Donut: React.FC<{ slices: DonutSlice[]; children?: React.ReactNode }> = ({
  slices,
  children,
}) => {
  const radius = (DONUT_SIZE - DONUT_STROKE) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  let offset = 0;

  return (
    <View style={styles.donut}>
      <Svg
        width={DONUT_SIZE}
        height={DONUT_SIZE}
        style={{ transform: [{ rotate: '-90deg' }] }}
      >
        <Circle
          cx={DONUT_SIZE / 2}
          cy={DONUT_SIZE / 2}
          r={radius}
          stroke={GRID_COLOR}
          strokeWidth={DONUT_STROKE}
          fill="none"
        />
        {total > 0
          ? slices.map((slice, index) => {
              const length = (slice.value / total) * circumference;
              const circle = (
                <Circle
                  key={index}
                  cx={DONUT_SIZE / 2}
                  cy={DONUT_SIZE / 2}
                  r={radius}
                  stroke={slice.color}
                  strokeWidth={DONUT_STROKE}
                  strokeDasharray={`${length} ${circumference}`}
                  strokeDashoffset={-offset}
                  fill="none"
                />
              );
              offset += length;
              return circle;
            })
          : null}
      </Svg>
      <View style={styles.donutCenter}>{children}</View>
    </View>
  );
};

type ChartSeries = {
  color: string;
  value: (bucket: ReportBucket) => number;
};

/**
 * Stacked bars, one per bucket, with the first series at the bottom. Fills
 * the height its parent gives it.
 */
const StackedBarChart: React.FC<{
  buckets: ReportBucket[];
  series: ChartSeries[];
  axisSteps: number[];
  formatTick: (value: number) => string;
  /** The tapped column; the others dim while one is picked. */
  selectedKey?: string | null;
  /** Makes each column tappable (ranges with one column per day). */
  onSelectBucket?: (key: string) => void;
}> = ({ buckets, series, axisSteps, formatTick, selectedKey = null, onSelectBucket }) => {
  const [chartHeight, setChartHeight] = useState(0);
  const totals = buckets.map((bucket) =>
    series.reduce((sum, item) => sum + item.value(bucket), 0)
  );
  const axis = niceAxis(Math.max(0, ...totals), axisSteps);
  const ticks = Array.from(
    { length: Math.round(axis.max / axis.step) + 1 },
    (_, index) => axis.max - index * axis.step
  );
  const labelEvery = Math.ceil(buckets.length / MAX_X_LABELS);

  return (
    <View style={styles.chartBody}>
      <View
        style={styles.chart}
        onLayout={(event) => setChartHeight(event.nativeEvent.layout.height)}
      >
        {chartHeight > 0 &&
          ticks.map((tick) => (
            <View
              key={tick}
              pointerEvents="none"
              style={[
                styles.gridRow,
                { top: (1 - tick / axis.max) * chartHeight },
              ]}
            >
              <Text style={styles.axisLabel}>{formatTick(tick)}</Text>
              <View style={styles.gridLine} />
            </View>
          ))}
        <View style={styles.columns}>
          {buckets.map((bucket) => {
            const isSelected = bucket.key === selectedKey;
            const isDimmed = selectedKey != null && !isSelected;
            const bars = (
              <View style={[styles.barStack, isDimmed && styles.barStackDimmed]}>
                {series.map((item, index) => {
                  const value = item.value(bucket);
                  if (value <= 0) return null;
                  return (
                    <View
                      key={index}
                      style={{
                        height: (value / axis.max) * chartHeight,
                        backgroundColor: item.color,
                      }}
                    />
                  );
                })}
              </View>
            );
            return onSelectBucket ? (
              <Pressable
                key={bucket.key}
                style={styles.column}
                onPress={() => onSelectBucket(bucket.key)}
                accessibilityRole="button"
                accessibilityLabel={formatReportDayLabel(bucket.days[0].start)}
                accessibilityHint={
                  isSelected ? 'Shows the averages again' : 'Shows this day only'
                }
                accessibilityState={{ selected: isSelected }}
              >
                {bars}
              </Pressable>
            ) : (
              <View key={bucket.key} style={styles.column}>
                {bars}
              </View>
            );
          })}
        </View>
      </View>
      <View style={styles.xLabels}>
        {/* Label every few columns, counting back from the latest one. */}
        {buckets.map((bucket, index) => {
          const isSelected = bucket.key === selectedKey;
          // The picked day's label always shows, in gold.
          const showLabel = isSelected || (buckets.length - 1 - index) % labelEvery === 0;
          return (
            <Pressable
              key={bucket.key}
              style={styles.xLabelSlot}
              onPress={onSelectBucket ? () => onSelectBucket(bucket.key) : undefined}
              disabled={!onSelectBucket}
              // The column above is the button screen readers use.
              accessible={false}
            >
              {showLabel ? (
                <Text
                  style={[styles.xLabel, isSelected && styles.xLabelSelected]}
                  numberOfLines={1}
                >
                  {bucket.label}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const LegendStat: React.FC<{
  color: string;
  label: string;
  value: string;
  detail?: string;
}> = ({ color, label, value, detail }) => (
  <View style={styles.legendStat}>
    <View style={styles.legendHeader}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendLabel}>{label}</Text>
    </View>
    <Text style={styles.legendValue}>{value}</Text>
    {detail ? <Text style={styles.legendDetail}>{detail}</Text> : null}
  </View>
);

const formatCount = (value: number): string =>
  (Math.round(value * 10) / 10).toString();

const timesLabel = (count: number): string => `${count} ${count === 1 ? 'time' : 'times'}`;

/** The line under the summary: what the numbers cover, and how to pick a day. */
export const reportNote = ({
  trackedDays,
  isDaySelected,
  canSelectDay,
}: {
  trackedDays: number;
  isDaySelected: boolean;
  canSelectDay: boolean;
}): string => {
  if (isDaySelected) {
    return trackedDays === 0
      ? 'Nothing logged on this day.'
      : 'Tap the day again for averages.';
  }
  if (trackedDays === 0) return 'Nothing logged in this period.';
  const days = `${trackedDays} tracked ${trackedDays === 1 ? 'day' : 'days'}`;
  // Kept to one line: the summary labels already say "avg".
  return canSelectDay ? `${days}. Tap a day to see it.` : `Averaged over ${days}.`;
};

const ReportsScreen: React.FC = () => {
  const navigation = useNavigation<ReportsNavigation>();
  const { user } = useAuth();
  const isProUser = user?.subscription_type === 'pro';
  const [activeTab, setActiveTab] = useState<ReportTab>('sleep');
  const [rangeId, setRangeId] = useState<ReportRangeId>('7d');
  // A tapped day (1W/2W/1M): the summary shows just that day instead of averages.
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [dayWindow, setDayWindow] = useState<DayWindow>({
    startMinutes: DEFAULT_DAY_START_MINUTES,
    endMinutes: DEFAULT_DAY_END_MINUTES,
  });
  const [sessions, setSessions] = useState<TimerSession[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  // "All" tab: every saved entry from the last 30 days, newest first.
  const [allEntries, setAllEntries] = useState<TimerSession[]>([]);
  const [allLoading, setAllLoading] = useState(false);
  const [allError, setAllError] = useState<string | null>(null);
  const allRequestIdRef = useRef(0);

  const days = useMemo(
    () =>
      buildWeekTimelineDays(
        new Date(),
        dayWindow.startMinutes,
        getReportRangeDays(rangeId)
      ),
    [rangeId, dayWindow.startMinutes]
  );

  const dayStats = useMemo(
    () =>
      buildReportDayStats(
        sessions,
        days,
        dayWindow.startMinutes,
        dayWindow.endMinutes
      ),
    [sessions, days, dayWindow]
  );

  const buckets = useMemo(
    () => bucketReportDays(dayStats, rangeId),
    [dayStats, rangeId]
  );
  const selectedDay = useMemo(
    () => findSelectedReportDay(dayStats, rangeId, selectedDayKey),
    [dayStats, rangeId, selectedDayKey]
  );
  // A picked day's own totals (an "average" over that one day), else the range's averages.
  const sleepSummary = useMemo(
    () => summarizeSleep(selectedDay ? [selectedDay] : dayStats),
    [dayStats, selectedDay]
  );
  const feedingSummary = useMemo(
    () => summarizeFeeding(selectedDay ? [selectedDay] : dayStats),
    [dayStats, selectedDay]
  );
  const canSelectDay = canSelectReportDay(rangeId);
  const toggleDay = (key: string) =>
    setSelectedDayKey((current) => (current === key ? null : key));
  const volumeUnit = useMemo(() => preferredVolumeUnit(sessions), [sessions]);

  const loadProfile = useCallback(async () => {
    const token = await AsyncStorage.getItem('token');
    if (!token) return;
    try {
      const profile = await fetchUserProfile(token);
      setDayWindow({
        startMinutes: profile.day_start_minutes,
        endMinutes: profile.day_end_minutes,
      });
    } catch {
      // Keep the default day window if the profile can't be loaded.
    }
  }, []);

  const loadRange = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    const { from, to } = getWeekTimelineRange(days);
    setIsLoading(true);
    setLoadError(null);

    try {
      const token = await AsyncStorage.getItem('token');
      const loaded = token
        ? await fetchTimerRunsInRange(token, from, to)
        : filterSessionsInRange(await loadTimerHistoryFromCache(), from, to);
      if (requestId !== requestIdRef.current) return;

      setSessions(
        loaded.filter(
          (session) =>
            session.run_type != null &&
            WEEK_TIMELINE_RUN_TYPES.includes(session.run_type)
        )
      );
    } catch {
      if (requestId !== requestIdRef.current) return;
      setLoadError('Could not load your reports. Please try again.');
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [days]);

  useFocusEffect(
    useCallback(() => {
      void loadProfile();
    }, [loadProfile])
  );

  useFocusEffect(
    useCallback(() => {
      void loadRange();
    }, [loadRange])
  );

  const allDays = useMemo(
    () => buildWeekTimelineDays(new Date(), dayWindow.startMinutes, REPORT_ALL_DAYS),
    [dayWindow.startMinutes]
  );

  const loadAll = useCallback(async () => {
    const requestId = ++allRequestIdRef.current;
    const { from, to } = getWeekTimelineRange(allDays);
    setAllLoading(true);
    setAllError(null);
    try {
      const token = await AsyncStorage.getItem('token');
      const loaded = token
        ? await fetchTimerRunsInRange(token, from, to)
        : filterSessionsInRange(await loadTimerHistoryFromCache(), from, to);
      if (requestId !== allRequestIdRef.current) return;
      setAllEntries(prepareAllEntries(loaded));
    } catch {
      if (requestId !== allRequestIdRef.current) return;
      setAllError('Could not load your entries. Please try again.');
    } finally {
      if (requestId === allRequestIdRef.current) setAllLoading(false);
    }
  }, [allDays]);

  // Loaded when the tab opens (and again each time the screen comes back).
  useFocusEffect(
    useCallback(() => {
      if (activeTab === 'all') void loadAll();
    }, [activeTab, loadAll])
  );

  const allEntryTitle = useCallback(
    (session: TimerSession) =>
      session.run_type === 'sleeping'
        ? sleepEntryTitle(session, dayWindow.startMinutes, dayWindow.endMinutes)
        : historyEntryTitle(session),
    [dayWindow]
  );

  const handleAllEntryDeleted = useCallback(
    (id: string) => {
      setAllEntries((prev) => prev.filter((session) => session.id !== id));
      // The charts count it too.
      setSessions((prev) => prev.filter((session) => session.id !== id));
    },
    []
  );

  // Reports is Pro-only and hidden from free users' menu; send anyone who
  // still lands here (e.g. a subscription that lapsed) back home.
  useEffect(() => {
    if (!isProUser) navigation.navigate('Home');
  }, [isProUser, navigation]);

  const isSleep = activeTab === 'sleep';
  const isAll = activeTab === 'all';
  const trackedDays = isSleep
    ? sleepSummary.trackedDays
    : feedingSummary.trackedDays;
  const feedingsAvg =
    feedingSummary.nursingCountAvg + feedingSummary.bottleCountAvg;

  const sleepSeries: ChartSeries[] = [
    {
      color: NIGHT_COLOR,
      value: (bucket) =>
        averageOverTrackedDays(bucket.days, hasSleep, (day) => day.nightMs) /
        MS_PER_HOUR,
    },
    {
      color: NAP_COLOR,
      value: (bucket) =>
        averageOverTrackedDays(bucket.days, hasSleep, (day) => day.napMs) /
        MS_PER_HOUR,
    },
  ];

  const feedingSeries: ChartSeries[] = [
    {
      color: NURSING_COLOR,
      value: (bucket) =>
        averageOverTrackedDays(
          bucket.days,
          hasFeeding,
          (day) => day.nursingCount
        ),
    },
    {
      color: BOTTLE_COLOR,
      value: (bucket) =>
        averageOverTrackedDays(
          bucket.days,
          hasFeeding,
          (day) => day.bottleCount
        ),
    },
  ];

  return (
    <ScreenComponent contentFlex>
      <View style={styles.screen}>
        <View className={`${timerContentStackClassName} flex-1 min-h-0`}>
          <View
            className={glassCardClassName}
            style={[glassCardStyle, glassSurfaceStyle, styles.card]}
          >
            <GlassBackground borderRadius={glassCardStyle.borderRadius as number} />
            <FeedingSegmentTabs
              tabs={TABS}
              activeTab={activeTab}
              onChange={setActiveTab}
            />

            {isAll ? (
              <>
                <Text style={styles.rangeDates}>
                  {formatRangeLabel(allDays[0].start, allDays[allDays.length - 1].start)}
                </Text>
                <Text style={styles.note}>
                  {allError ??
                    (allLoading
                      ? ' '
                      : allEntries.length === 0
                        ? 'Nothing logged in the last 30 days.'
                        : `${allEntries.length} ${allEntries.length === 1 ? 'entry' : 'entries'} in the last 30 days.`)}
                </Text>
                {/* Can be long, so this part scrolls; the tabs stay put. */}
                <ScrollView
                  testID="all-entries"
                  style={styles.allList}
                  contentContainerStyle={styles.allListContent}
                  showsVerticalScrollIndicator={false}
                >
                  {allLoading && allEntries.length === 0 ? (
                    <ActivityIndicator color="white" size="large" />
                  ) : (
                    <SessionHistoryList
                      sessions={allEntries}
                      entryTitle={allEntryTitle}
                      onSessionDeleted={handleAllEntryDeleted}
                      onEditSession={(session) =>
                        navigation.navigate('EditTimelineEntry', {
                          session,
                          openedAt: Date.now(),
                          returnTo: 'Reports',
                        })
                      }
                    />
                  )}
                </ScrollView>
              </>
            ) : (
              <>
                <View style={styles.ranges}>
                  {REPORT_RANGES.map((range) => {
                    const isActive = range.id === rangeId;
                    return (
                      <Pressable
                        key={range.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isActive }}
                        accessibilityLabel={`Last ${range.days} days`}
                        onPress={() => {
                          setRangeId(range.id);
                          setSelectedDayKey(null);
                        }}
                        style={[
                          styles.rangePill,
                          isActive && styles.rangePillActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.rangeLabel,
                            isActive && styles.rangeLabelActive,
                          ]}
                        >
                          {range.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.rangeDates, selectedDay && styles.rangeDatesSelected]}>
                  {selectedDay
                    ? formatReportDayLabel(selectedDay.start)
                    : formatRangeLabel(days[0].start, days[days.length - 1].start)}
                </Text>

                <View style={styles.summary}>
                  {isSleep ? (
                    <>
                      <Donut
                        slices={[
                          { value: sleepSummary.napAvgMs, color: NAP_COLOR },
                          { value: sleepSummary.nightAvgMs, color: NIGHT_COLOR },
                        ]}
                      >
                        <Text
                          style={styles.donutLabel}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                        >
                          {selectedDay ? 'Total sleep' : 'Daily total avg'}
                        </Text>
                        <Text
                          style={styles.donutValue}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                        >
                          {formatReportDuration(sleepSummary.totalAvgMs)}
                        </Text>
                      </Donut>
                      <View style={styles.legendRow}>
                        <LegendStat
                          color={NAP_COLOR}
                          label={selectedDay ? 'Nap' : 'Nap avg'}
                          value={formatReportDuration(sleepSummary.napAvgMs)}
                        />
                        <LegendStat
                          color={NIGHT_COLOR}
                          label={selectedDay ? 'Night' : 'Night avg'}
                          value={formatReportDuration(sleepSummary.nightAvgMs)}
                        />
                      </View>
                    </>
                  ) : (
                    <>
                      <Donut
                        slices={[
                          {
                            value: feedingSummary.nursingCountAvg,
                            color: NURSING_COLOR,
                          },
                          {
                            value: feedingSummary.bottleCountAvg,
                            color: BOTTLE_COLOR,
                          },
                        ]}
                      >
                        <Text
                          style={styles.donutLabel}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                        >
                          {selectedDay ? 'Feedings' : 'Feedings / day'}
                        </Text>
                        <Text
                          style={styles.donutValue}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                        >
                          {formatCount(feedingsAvg)}
                        </Text>
                      </Donut>
                      <View style={styles.legendRow}>
                        <LegendStat
                          color={NURSING_COLOR}
                          label="Nursing"
                          value={formatReportDuration(feedingSummary.nursingAvgMs)}
                          detail={
                            selectedDay
                              ? timesLabel(selectedDay.nursingCount)
                              : `${formatCount(feedingSummary.nursingCountAvg)} per day`
                          }
                        />
                        <LegendStat
                          color={BOTTLE_COLOR}
                          label="Bottle"
                          value={formatVolume(
                            feedingSummary.bottleMlAvg,
                            volumeUnit
                          )}
                          detail={
                            selectedDay
                              ? timesLabel(selectedDay.bottleCount)
                              : `${formatCount(feedingSummary.bottleCountAvg)} per day`
                          }
                        />
                      </View>
                    </>
                  )}
                  {isLoading ? (
                    <View style={styles.loadingOverlay}>
                      <ActivityIndicator color="white" size="large" />
                    </View>
                  ) : null}
                </View>

                <Text style={styles.note}>
                  {loadError ??
                    (isLoading
                      ? ' '
                      : reportNote({ trackedDays, isDaySelected: selectedDay != null, canSelectDay }))}
                </Text>

                <View style={styles.chartCard}>
                  <StackedBarChart
                    buckets={buckets}
                    series={isSleep ? sleepSeries : feedingSeries}
                    axisSteps={
                      isSleep ? SLEEP_AXIS_STEPS_HOURS : FEEDING_AXIS_STEPS
                    }
                    formatTick={(value) => (isSleep ? `${value}h` : String(value))}
                    selectedKey={selectedDay?.key ?? null}
                    onSelectBucket={canSelectDay ? toggleDay : undefined}
                  />
                </View>
              </>
            )}
          </View>
        </View>
      </View>
    </ScreenComponent>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    minHeight: 0,
    paddingTop: layout.space8,
    paddingBottom: layout.space8,
    paddingHorizontal: HOME_HORIZONTAL_PADDING,
  },
  card: {
    height: REPORT_CARD_HEIGHT,
    minHeight: 0,
  },
  ranges: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  rangePill: {
    width: vh(46),
    height: vh(46),
    borderRadius: vh(23),
    alignItems: 'center',
    justifyContent: 'center',
  },
  rangePillActive: {
    backgroundColor: GLASS_ACCENT,
  },
  rangeLabel: {
    color: '#ffffff',
    fontSize: layout.fontBase,
    fontWeight: '700',
    letterSpacing: 1,
  },
  rangeLabelActive: {
    color: GLASS_ON_ACCENT,
  },
  rangeDates: {
    color: '#ffffff',
    fontSize: layout.fontBase,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: layout.space20,
  },
  // A picked day reads in gold, like its chart label.
  rangeDatesSelected: {
    color: GLASS_ACCENT,
  },
  summary: {
    alignItems: 'center',
    marginTop: layout.space20,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignSelf: 'stretch',
    marginTop: layout.space20,
  },
  legendStat: {
    alignItems: 'center',
    gap: layout.space4,
  },
  legendHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: layout.space8,
  },
  legendDot: {
    width: vh(14),
    height: vh(14),
    borderRadius: vh(7),
  },
  legendLabel: {
    color: '#ffffff',
    fontSize: layout.fontSm,
  },
  legendValue: {
    color: '#ffffff',
    fontSize: layout.fontXl,
    fontWeight: '700',
  },
  legendDetail: {
    color: MUTED_TEXT,
    fontSize: layout.fontSm,
  },
  donut: {
    width: DONUT_SIZE,
    height: DONUT_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: DONUT_STROKE + layout.space6,
  },
  donutLabel: {
    color: '#ffffff',
    fontSize: layout.fontXs,
    textAlign: 'center',
  },
  donutValue: {
    color: '#ffffff',
    fontSize: layout.fontLg,
    fontWeight: '700',
    marginTop: layout.space4,
    textAlign: 'center',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: {
    color: MUTED_TEXT,
    fontSize: layout.fontSm,
    textAlign: 'center',
    marginTop: layout.space16,
  },
  // The "All" list takes the rest of the card and scrolls.
  allList: {
    flex: 1,
    minHeight: 0,
    marginTop: layout.space16,
  },
  allListContent: {
    paddingBottom: layout.space16,
  },
  // Takes whatever height the card has left after the summary.
  chartCard: {
    flex: 1,
    minHeight: 0,
    marginTop: layout.space20,
  },
  chartBody: {
    flex: 1,
    minHeight: 0,
  },
  chart: {
    flex: 1,
    minHeight: 0,
    position: 'relative',
  },
  gridRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    height: layout.fontXs * 1.4,
    marginTop: -(layout.fontXs * 0.7),
  },
  axisLabel: {
    width: AXIS_WIDTH,
    paddingRight: layout.space6,
    color: MUTED_TEXT,
    fontSize: layout.fontXs,
    textAlign: 'right',
  },
  gridLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: GRID_COLOR,
  },
  columns: {
    ...StyleSheet.absoluteFill,
    left: AXIS_WIDTH,
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  column: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  // column-reverse puts the first series at the bottom of the stack.
  barStack: {
    width: '60%',
    flexDirection: 'column-reverse',
    borderTopLeftRadius: vh(3),
    borderTopRightRadius: vh(3),
    overflow: 'hidden',
  },
  barStackDimmed: {
    opacity: 0.35,
  },
  xLabels: {
    flexDirection: 'row',
    marginLeft: AXIS_WIDTH,
    marginTop: layout.space6,
  },
  xLabelSlot: {
    flex: 1,
    alignItems: 'center',
  },
  // Wider than a 30-day column; the label overflows its slot, centered.
  xLabel: {
    width: vw(48),
    color: MUTED_TEXT,
    fontSize: layout.fontXs,
    textAlign: 'center',
  },
  xLabelSelected: {
    color: GLASS_ACCENT,
    fontWeight: '700',
  },
});

export default ReportsScreen;
