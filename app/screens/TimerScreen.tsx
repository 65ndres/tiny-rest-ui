import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import axios from 'axios';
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
  createTimerRun,
  confirmReplaceActiveTimer,
  deleteTimerRun,
  fetchActiveTimerRun,
  fetchHistoryPanelTimerRuns,
  formatClockTime,
  beginTimerSession,
  getTimerApiErrorMessage,
  runningStartEditError,
  updateRunningTimerStart,
  isTimerSaveEnabled,
  isUsableTimerPickerDate,
  isValidTimerStartTime,
  normalizePickedTimerDate,
  normalizeTimerSessionTimes,
  resolveTimerPickerValue,
  resumeTimerSession,
  START_TIME_FUTURE_MESSAGE,
  stopTimerSession,
  submitTimerRun,
  type TimerSession,
} from '@/app/utils/timerHistory';
import {
  clearWidgetTimerAndRefresh,
  getStoredPausedElapsedForRun,
  refreshWidgetState,
  syncLocalTimerToWidget,
  syncWidgetActiveTimer,
} from '@/app/utils/widgetStorage';
import type { EditTimelineEntryParams } from '@/app/screens/EditTimelineEntryScreen';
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

const TimerScreen: React.FC = () => {
  const navigation = useNavigation<{ navigate: (route: 'EditTimelineEntry', params: EditTimelineEntryParams) => void }>();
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
  const [isStarting, setIsStarting] = useState(false);
  const [history, setHistory] = useState<TimerSession[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const startTimeRef = useRef<Date | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeTimerRunIdRef = useRef<number | null>(null);
  const isRunningRef = useRef(false);
  const loadSeqRef = useRef(0);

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

  useEffect(() => {
    startTimeRef.current = startTime;
  }, [startTime]);

  useEffect(() => {
    isRunningRef.current = isRunning;
  }, [isRunning]);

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

  const loadHistory = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setHistoryLoading(true);
    try {
      const token = await AsyncStorage.getItem('token');
      if (!token) {
        if (seq === loadSeqRef.current) setHistory([]);
        return;
      }

      const [activeRun, sleepingRuns] = await Promise.all([
        fetchActiveTimerRun(token),
        fetchHistoryPanelTimerRuns(token, { run_type: 'sleeping' }),
      ]);

      // Ignore stale responses (e.g. a fetch that started before reset).
      if (seq !== loadSeqRef.current) return;

      setHistory(sleepingRuns);

      if (activeRun?.run_type === 'sleeping') {
        const parsedStart = new Date(activeRun.start_time);
        setStartTime(parsedStart);
        startTimeRef.current = parsedStart;
        activeTimerRunIdRef.current = activeRun.id;

        const pausedElapsed = getStoredPausedElapsedForRun(activeRun.start_time);
        if (pausedElapsed != null) {
          const end = new Date(parsedStart.getTime() + pausedElapsed);
          setIsRunning(false);
          setEndTime(end);
          setHasStoppedSession(true);
          setElapsedMs(pausedElapsed);
          syncLocalTimerToWidget({
            startTime: parsedStart,
            endTime: end,
            isRunning: false,
            runType: 'sleeping',
          });
        } else {
          setIsRunning(true);
          setEndTime(null);
          setHasStoppedSession(false);
          setElapsedMs(Date.now() - parsedStart.getTime());
          syncWidgetActiveTimer(activeRun);
        }
        return;
      }

      // Another timer type is active (or none) — clear stale local sleep UI.
      if (activeTimerRunIdRef.current != null || isRunningRef.current) {
        clearTimerInterval();
        setIsRunning(false);
        setActivePicker(null);
        setStartTime(null);
        startTimeRef.current = null;
        setEndTime(null);
        setElapsedMs(0);
        setHasStoppedSession(false);
        activeTimerRunIdRef.current = null;
      }
      void refreshWidgetState(token);
    } catch {
      if (seq === loadSeqRef.current) setHistory([]);
    } finally {
      if (seq === loadSeqRef.current) setHistoryLoading(false);
    }
  }, [clearTimerInterval]);

  useFocusEffect(
    useCallback(() => {
      void loadHistory();
    }, [loadHistory])
  );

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

  /**
   * Started at changed while the timer runs: check it, show it right away,
   * then move the start on the server (put it back if that fails).
   */
  const changeRunningStart = async (nextStart: Date) => {
    const problem = runningStartEditError(nextStart, history);
    if (problem) {
      Alert.alert('Error', problem);
      return;
    }

    const previousStart = startTimeRef.current;
    const showStart = (start: Date | null) => {
      setStartTime(start);
      startTimeRef.current = start;
      updateElapsed();
    };
    showStart(nextStart);

    const runId = activeTimerRunIdRef.current;
    if (runId == null) {
      syncLocalTimerToWidget({ startTime: nextStart, isRunning: true, runType: 'sleeping' });
      return;
    }

    try {
      const token = await AsyncStorage.getItem('token');
      if (!token) throw new Error('Not signed in');
      const updatedRun = await updateRunningTimerStart(token, runId, nextStart.toISOString());
      syncWidgetActiveTimer(updatedRun);
    } catch (error) {
      showStart(previousStart);
      Alert.alert(
        'Error',
        getTimerApiErrorMessage(error, 'Could not change the start time. Please try again.')
      );
    }
  };

  const handlePickerDateChange = (selectedDate: Date) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let nextStart = startTime;
    let nextEnd = endTime;

    if (activePicker === 'start') {
      nextStart = normalizePickedTimerDate(selectedDate, today);
      if (!isUsableTimerPickerDate(nextStart)) {
        return;
      }
      if (isRunning) {
        void changeRunningStart(nextStart);
        return;
      }
      setStartTime(nextStart);
      startTimeRef.current = nextStart;
    } else if (activePicker === 'end') {
      const base = startTime ?? today;
      nextEnd = normalizePickedTimerDate(selectedDate, base);
      if (!isUsableTimerPickerDate(nextEnd)) {
        return;
      }
      setEndTime(nextEnd);
    }

    if (
      activeTimerRunIdRef.current != null &&
      !isRunning &&
      nextStart &&
      (hasStoppedSession || nextEnd)
    ) {
      syncLocalTimerToWidget({
        startTime: nextStart,
        endTime: nextEnd,
        isRunning: false,
        runType: 'sleeping',
      });
    }
  };

  const rollbackPlayState = useCallback(() => {
    clearTimerInterval();
    setIsRunning(false);
    setEndTime(null);
    setHasStoppedSession(false);
    setElapsedMs(0);
  }, [clearTimerInterval]);

  const applyPlaySession = (nextStart: Date | null, resume = false) => {
    const session =
      resume && nextStart
        ? resumeTimerSession(nextStart)
        : beginTimerSession(nextStart);
    setStartTime(session.startTime);
    startTimeRef.current = session.startTime;
    setEndTime(session.endTime);
    setHasStoppedSession(session.hasStoppedSession);
    setIsRunning(session.isRunning);
    setElapsedMs(session.elapsedMs);
    syncLocalTimerToWidget({
      startTime: session.startTime,
      isRunning: true,
      runType: 'sleeping',
    });
    return session.startTime;
  };

  const handlePlay = async () => {
    const shouldResume = hasStoppedSession && !!startTime;

    if (activeTimerRunIdRef.current) {
      applyPlaySession(startTime, shouldResume);
      return;
    }

    setIsStarting(true);
    try {
      const token = await AsyncStorage.getItem('token');
      if (!token) {
        Alert.alert('Error', 'You must be signed in to start a timer.');
        return;
      }

      const canStart = await confirmReplaceActiveTimer(token);
      if (!canStart) {
        return;
      }

      const nextStart = applyPlaySession(startTime, shouldResume);

      const timerRun = await createTimerRun(token, nextStart.toISOString(), {
        run_type: 'sleeping',
      });
      activeTimerRunIdRef.current = timerRun.id;
      syncWidgetActiveTimer(timerRun);
    } catch {
      rollbackPlayState();
      const token = await AsyncStorage.getItem('token');
      if (token) {
        void refreshWidgetState(token);
      }
      Alert.alert('Error', 'Could not start timer. Please try again.');
    } finally {
      setIsStarting(false);
    }
  };

  const handleStop = () => {
    clearTimerInterval();
    const start = startTimeRef.current;
    const session = stopTimerSession(start);
    setIsRunning(session.isRunning);
    setEndTime(session.endTime);
    setElapsedMs(session.elapsedMs);
    setHasStoppedSession(session.hasStoppedSession);

    if (start) {
      syncLocalTimerToWidget({
        startTime: start,
        endTime: session.endTime,
        isRunning: false,
        runType: 'sleeping',
      });
    }
  };

  const handlePlayStopPress = () => {
    if (isRunning) {
      handleStop();
    } else {
      void handlePlay();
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
    activeTimerRunIdRef.current = null;
    setPickerMountKey((key) => key + 1);
  }, [clearTimerInterval]);

  const handleReset = () => {
    if (!startTime || !endTime) return;

    const runId = activeTimerRunIdRef.current;
    // Invalidate any in-flight loadHistory so it can't restore this run.
    loadSeqRef.current += 1;
    resetAll();

    void (async () => {
      const token = await AsyncStorage.getItem('token');
      try {
        if (!token) {
          await clearWidgetTimerAndRefresh(null);
          return;
        }

        let idToDelete = runId;
        if (idToDelete == null) {
          const activeRun = await fetchActiveTimerRun(token, {
            run_type: 'sleeping',
          });
          idToDelete = activeRun?.id ?? null;
        }

        if (idToDelete != null) {
          await deleteTimerRun(token, idToDelete);
        }

        await clearWidgetTimerAndRefresh(token);
        await loadHistory();
      } catch (error) {
        const apiMessage =
          axios.isAxiosError(error) &&
          typeof error.response?.data?.error === 'string'
            ? error.response.data.error
            : null;
        Alert.alert(
          'Error',
          apiMessage ?? 'Could not delete timer run. Please try again.'
        );
        if (token) {
          await clearWidgetTimerAndRefresh(token);
          await loadHistory();
        }
      }
    })();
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

    if (endTime.getTime() <= startTime.getTime()) {
      Alert.alert('Error', 'End time must be after start time.');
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
      const token = await AsyncStorage.getItem('token');
      if (!token) {
        Alert.alert('Error', 'You must be signed in to submit a timer.');
        return;
      }

      let timerRunId = activeTimerRunIdRef.current;
      if (!timerRunId) {
        const timerRun = await createTimerRun(
          token,
          normalizedStart.toISOString(),
          {
            run_type: 'sleeping',
          }
        );
        timerRunId = timerRun.id;
      }

      await submitTimerRun(token, timerRunId, payload);
      Alert.alert('Success', 'Timer session saved.');
      resetAll();
      void refreshWidgetState(token);
      void loadHistory();
    } catch (error) {
      Alert.alert(
        'Error',
        getTimerApiErrorMessage(
          error,
          'Could not submit timer. Please try again.'
        )
      );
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
                  isLoading={isStarting}
                  variant="solid"
                  size="xl"
                  style={{ marginTop: layout.space16 }}
                  accessibilityLabel={isRunning ? 'Stop' : playButtonLabel}
                />
                <TimerOutlineButton
                  label="Save"
                  iconName="save-sharp"
                  onPress={() => void handleSubmit()}
                  disabled={!isSubmitEnabled || isStarting}
                  isLoading={isSubmitting}
                  style={{ marginTop: layout.space12 }}
                  size="xl"
                  variant="solid"
                />
                <Pressable
                  onPress={handleReset}
                  disabled={isSubmitting || isStarting || !canReset}
                  accessibilityRole="button"
                  accessibilityLabel="Reset timer"
                >
                  <Text
                    className={`${timerSessionResetLinkClassName}${isSubmitting || isStarting || !canReset ? ' opacity-40' : ''}`}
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
                onEditSession={(session) =>
                  navigation.navigate('EditTimelineEntry', {
                    session,
                    openedAt: Date.now(),
                    returnTo: 'Timer',
                  })
                }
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

export default TimerScreen;
