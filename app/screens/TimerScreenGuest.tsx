import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import {
  layout,
  timerContentStackClassName,
  timerScrollContentClassName,
  timerScrollContentStyle,
  timerSectionLabelClassName,
  timerSectionLabelStyle,
  timerSessionResetLinkClassName,
  timerSessionResetLinkStyle,
} from '@/app/constants/screenLayout';
import {
  beginTimerSession,
  createLocalTimerSession,
  formatClockTime,
  isTimerSaveEnabled,
  isUsableTimerPickerDate,
  isValidTimerStartTime,
  loadTimerHistoryFromCache,
  normalizePickedTimerDate,
  normalizeTimerSessionTimes,
  prependTimerSession,
  resolveTimerPickerValue,
  resumeTimerSession,
  saveTimerHistoryToCache,
  START_TIME_FUTURE_MESSAGE,
  stopTimerSession,
  type TimerSession,
  runningStartEditError,
} from '@/app/utils/timerHistory';
import ScreenScrollLayout from '@/app/sharedComponents/ScreenScrollLayout';
import TimerDateTimePickerDrawer from '@/app/sharedComponents/TimerDateTimePickerDrawer';
import TimerElapsedDisplay from '@/app/sharedComponents/TimerElapsedDisplay';
import TimerHistoryPanel from '@/app/sharedComponents/TimerHistoryPanel';
import { buildHistorySlides } from '@/app/sharedComponents/historySlides';
import SlidePager from '@/app/sharedComponents/SlidePager';
import TimerOutlineButton from '@/app/sharedComponents/timer/TimerOutlineButton';
import TimerSectionCard from '@/app/sharedComponents/timer/TimerSectionCard';
import TimerSettingRow from '@/app/sharedComponents/timer/TimerSettingRow';

type PickerTarget = 'start' | 'end';

const TimerScreenGuest: React.FC = () => {
  const [startTime, setStartTime] = useState<Date | null>(null);
  const [endTime, setEndTime] = useState<Date | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [hasStoppedSession, setHasStoppedSession] = useState(false);
  const [activePicker, setActivePicker] = useState<PickerTarget | null>(null);
  const [pickerNow, setPickerNow] = useState(() => new Date());
  const [pickerOpenGeneration, setPickerOpenGeneration] = useState(0);
  const [pickerMountKey, setPickerMountKey] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [history, setHistory] = useState<TimerSession[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const startTimeRef = useRef<Date | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTimerInterval = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const updateElapsed = useCallback(() => {
    const start = startTimeRef.current;
    if (!start) return;
    setElapsedMs(Date.now() - start.getTime());
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    const cached = await loadTimerHistoryFromCache();
    setHistory(cached);
    setHistoryLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadHistory();
    }, [loadHistory])
  );

  useEffect(() => {
    startTimeRef.current = startTime;
  }, [startTime]);

  useEffect(() => {
    if (isRunning || !startTime || !endTime) return;
    setElapsedMs(Math.max(0, endTime.getTime() - startTime.getTime()));
  }, [startTime, endTime, isRunning]);

  useEffect(() => {
    if (!isRunning) {
      clearTimerInterval();
      return;
    }

    updateElapsed();
    intervalRef.current = setInterval(updateElapsed, 1000);

    return () => {
      clearTimerInterval();
    };
  }, [isRunning, clearTimerInterval, updateElapsed]);

  useEffect(() => {
    return () => {
      clearTimerInterval();
    };
  }, [clearTimerInterval]);

  const openPicker = (target: PickerTarget) => {
    // A running timer's start can be moved; its end is set by Stop.
    if (target === 'end' && isRunning) return;
    setPickerNow(new Date());
    setPickerOpenGeneration((generation) => generation + 1);
    setActivePicker(target);
  };

  const closePicker = () => {
    setActivePicker(null);
  };

  const handlePickerDateChange = (selectedDate: Date) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (activePicker === 'start') {
      const normalized = normalizePickedTimerDate(selectedDate, today);
      if (!isUsableTimerPickerDate(normalized)) {
        return;
      }
      if (isRunning) {
        // Guest timers live on the phone only: check it and move the start.
        const problem = runningStartEditError(normalized, history);
        if (problem) {
          Alert.alert('Error', problem);
          return;
        }
      }
      setStartTime(normalized);
      startTimeRef.current = normalized;
      if (isRunning) updateElapsed();
    } else if (activePicker === 'end') {
      const base = startTime ?? today;
      const normalized = normalizePickedTimerDate(selectedDate, base);
      if (!isUsableTimerPickerDate(normalized)) {
        return;
      }
      setEndTime(normalized);
    }
  };

  const handlePlay = () => {
    const session =
      hasStoppedSession && startTime
        ? resumeTimerSession(startTime)
        : beginTimerSession(startTime);
    setStartTime(session.startTime);
    startTimeRef.current = session.startTime;
    setEndTime(session.endTime);
    setHasStoppedSession(session.hasStoppedSession);
    setIsRunning(session.isRunning);
    setElapsedMs(session.elapsedMs);
  };

  const handleStop = () => {
    clearTimerInterval();
    const session = stopTimerSession(startTimeRef.current);
    setIsRunning(session.isRunning);
    setEndTime(session.endTime);
    setElapsedMs(session.elapsedMs);
    setHasStoppedSession(session.hasStoppedSession);
  };

  const handlePlayStopPress = () => {
    if (isRunning) {
      handleStop();
    } else {
      handlePlay();
    }
  };

  const resetAll = useCallback(() => {
    clearTimerInterval();
    setIsRunning(false);
    setActivePicker(null);
    setStartTime(null);
    startTimeRef.current = null;
    setEndTime(null);
    setElapsedMs(0);
    setHasStoppedSession(false);
    setPickerMountKey((key) => key + 1);
  }, [clearTimerInterval]);

  const handleReset = () => {
    if (!startTime || !endTime) return;
    resetAll();
  };

  const canReset = Boolean(startTime && endTime);

  const handleSubmit = async () => {
    if (!startTime || !endTime) {
      Alert.alert('Error', 'Start and end times are required.');
      return;
    }

    if (!isValidTimerStartTime(startTime)) {
      Alert.alert('Error', START_TIME_FUTURE_MESSAGE);
      return;
    }

    const { start: normalizedStart, end: normalizedEnd } =
      normalizeTimerSessionTimes(startTime, endTime);
    const durationMs = Math.max(
      0,
      normalizedEnd.getTime() - normalizedStart.getTime()
    );

    const payload = {
      start_time: normalizedStart.toISOString(),
      end_time: normalizedEnd.toISOString(),
      duration_ms: durationMs,
    };

    setIsSubmitting(true);
    try {
      const localSession = createLocalTimerSession(payload);
      const nextHistory = prependTimerSession(history, localSession);
      setHistory(nextHistory);
      await saveTimerHistoryToCache(nextHistory);

      Alert.alert('Success', 'Timer session saved.');
      resetAll();
    } finally {
      setIsSubmitting(false);
    }
  };

  const pickerValue = resolveTimerPickerValue(
    activePicker === 'end' ? endTime : startTime,
    pickerNow
  );

  const isSubmitEnabled = isTimerSaveEnabled({
    startTime,
    endTime,
    isRunning,
    isSubmitting,
  });

  const playButtonLabel =
    !isRunning && startTime && hasStoppedSession ? 'Resume' : 'Start';

  return (
    <ScreenScrollLayout
      contentContainerClassName={timerScrollContentClassName}
      contentContainerStyle={timerScrollContentStyle}
      stackClassName={timerContentStackClassName}
    >
      <VStack className={timerContentStackClassName}>
        {/* Timer first; swipe left for its history. */}
        <SlidePager
          pages={[
            {
              key: 'timer',
              label: 'Timer',
              content: (
              <TimerSectionCard>
                <View style={{ paddingBottom: layout.space16, paddingTop: layout.space8 }}>
                  <TimerElapsedDisplay elapsedMs={elapsedMs} />
                </View>

                <Text
                  className={timerSectionLabelClassName}
                  style={[timerSectionLabelStyle, { marginTop: layout.space8 }]}
                >
                  Time
                </Text>
                <TimerSettingRow
                  label="Started at:"
                  value={formatClockTime(startTime)}
                  placeholder="Select time"
                  onPress={() => openPicker('start')}
                  accessibilityLabel="Select start time"
                  isFirst
                  size="lg"
                />
                <TimerSettingRow
                  label="Ended at:"
                  value={formatClockTime(endTime)}
                  placeholder="Select time"
                  onPress={() => openPicker('end')}
                  disabled={isRunning}
                  accessibilityLabel="Select end time"
                  size="lg"
                />

                <TimerOutlineButton
                  label={isRunning ? 'Stop' : playButtonLabel}
                  iconName={isRunning ? 'stop-circle-sharp' : 'play-sharp'}
                  onPress={handlePlayStopPress}
                  disabled={isSubmitting}
                  variant="solid"
                  size="xl"
                  style={{ marginTop: layout.space16 }}
                  accessibilityLabel={isRunning ? 'Stop' : playButtonLabel}
                />
                <TimerOutlineButton
                  label="Save"
                  iconName="save-sharp"
                  onPress={() => void handleSubmit()}
                  disabled={!isSubmitEnabled}
                  isLoading={isSubmitting}
                  style={{ marginTop: layout.space12 }}
                  size="xl"
                  variant="solid"
                />
                <Pressable
                  onPress={handleReset}
                  disabled={isSubmitting || !canReset}
                  accessibilityRole="button"
                  accessibilityLabel="Reset timer"
                >
                  <Text
                    className={`${timerSessionResetLinkClassName}${isSubmitting || !canReset ? ' opacity-40' : ''}`}
                    style={timerSessionResetLinkStyle}
                  >
                    Reset
                  </Text>
                </Pressable>
              </TimerSectionCard>
              ),
            },
            // One History slide per 5 entries (last week, up to 30).
            ...buildHistorySlides(history, (pageSessions) => (
              <TimerHistoryPanel
                // Same height as the timer card.
                style={{ flexGrow: 1 }}
                sessions={pageSessions}
                isLoading={historyLoading}
                onSessionDeleted={(id) =>
                  setHistory((prev) => prev.filter((session) => session.id !== id))
                }
              />
            )),
          ]}
        />
      </VStack>

      <TimerDateTimePickerDrawer
        key={`timer-picker-${pickerMountKey}`}
        isOpen={activePicker !== null}
        title={activePicker === 'end' ? 'End time' : 'Start time'}
        value={pickerValue}
        onChange={handlePickerDateChange}
        onClose={closePicker}
        maximumDate={activePicker === 'start' ? pickerNow : undefined}
        openGeneration={pickerOpenGeneration}
      />
    </ScreenScrollLayout>
  );
};

export default TimerScreenGuest;
