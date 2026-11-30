import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import {
  timerContentStackClassName,
  timerScrollContentStyle,
} from '@/app/constants/screenLayout';
import type { EditTimelineEntryParams } from '@/app/screens/EditTimelineEntryScreen';
import DiaperForm from '@/app/sharedComponents/diaper/DiaperForm';
import { buildHistorySlides } from '@/app/sharedComponents/historySlides';
import ScreenComponent from '@/app/sharedComponents/ScreenComponent';
import SessionHistoryPanel from '@/app/sharedComponents/SessionHistoryPanel';
import SlidePager from '@/app/sharedComponents/SlidePager';
import TimerDateTimePickerDrawer from '@/app/sharedComponents/TimerDateTimePickerDrawer';
import TimerSectionCard from '@/app/sharedComponents/timer/TimerSectionCard';
import { createDiaperChange, type DiaperMetadata } from '@/app/utils/diapers';
import {
  fetchHistoryPanelTimerRuns,
  getTimerApiErrorMessage,
  isValidTimerStartTime,
  START_TIME_FUTURE_MESSAGE,
  type TimerSession,
} from '@/app/utils/timerHistory';

type Navigation = {
  navigate: (route: 'EditTimelineEntry', params: EditTimelineEntryParams) => void;
};

/** "Now" until a time is picked; then e.g. "Nov 27, 6:43 PM". */
const formatTimeLabel = (time: Date | null): string =>
  time
    ? time.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : 'Now';

/**
 * Every tab is as tall as Mixed (the tallest), but never taller than the space
 * the screen has, so the card always shows completely. 0 means "not measured
 * yet" (no minimum).
 */
export const diaperCardMinHeight = (mixedHeight: number, pageSpace: number): number => {
  if (mixedHeight <= 0) return 0;
  return pageSpace > 0 ? Math.min(mixedHeight, pageSpace) : mixedHeight;
};

/** Log a diaper change (pee, poo, mixed or dry) and see the last week of them. */
const AddDiaperScreen: React.FC = () => {
  const navigation = useNavigation<Navigation>();
  const [time, setTime] = useState<Date | null>(null);
  // Starts on the Pee tab; the tab is the kind that gets saved.
  const [details, setDetails] = useState<DiaperMetadata>({ kind: 'pee' });
  const [isSaving, setIsSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerNow, setPickerNow] = useState(() => new Date());
  const [history, setHistory] = useState<TimerSession[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const loadSeqRef = useRef(0);
  // Height of the card on the Mixed tab (the tallest); every tab uses it.
  const [mixedCardHeight, setMixedCardHeight] = useState(0);
  // Height the pager can give the card; the card must never be taller.
  const [pageSpace, setPageSpace] = useState(0);
  const cardMinHeight = diaperCardMinHeight(mixedCardHeight, pageSpace);

  const handleProbeLayout = (event: LayoutChangeEvent) => {
    const next = Math.ceil(event.nativeEvent.layout.height);
    if (next > 0 && next !== mixedCardHeight) setMixedCardHeight(next);
  };

  const loadHistory = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setHistoryLoading(true);
    try {
      const token = await AsyncStorage.getItem('token');
      const runs = token
        ? await fetchHistoryPanelTimerRuns(token, { run_type: 'diaper' })
        : [];
      if (seq === loadSeqRef.current) setHistory(runs);
    } catch {
      if (seq === loadSeqRef.current) setHistory([]);
    } finally {
      if (seq === loadSeqRef.current) setHistoryLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadHistory();
    }, [loadHistory])
  );

  const handleSave = async () => {
    if (!details.kind) return;
    const at = time ?? new Date();
    if (!isValidTimerStartTime(at)) {
      Alert.alert('Error', START_TIME_FUTURE_MESSAGE);
      return;
    }

    setIsSaving(true);
    try {
      const token = await AsyncStorage.getItem('token');
      if (!token) {
        Alert.alert('Error', 'You must be signed in to save.');
        return;
      }
      await createDiaperChange(token, { start_time: at.toISOString(), metadata: details });
      // Start fresh for the next change, and show this one in History.
      setDetails({ kind: 'pee' });
      setTime(null);
      Alert.alert('Success', 'Diaper change saved.');
      void loadHistory();
    } catch (error) {
      Alert.alert('Error', getTimerApiErrorMessage(error, 'Could not save diaper change.'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      {/* Fixed screen (no scrolling): the card and its dots always fit. */}
      <ScreenComponent contentFlex>
        {/* Slides the card up while the keyboard is open, so the note stays visible. */}
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'position' : undefined}
          // Clipped so the raised card slides under the header, not over it.
          style={[styles.fill, styles.clip]}
          contentContainerStyle={styles.fill}
        >
        <View
          className={`${timerContentStackClassName} flex-1 min-h-0`}
          style={timerScrollContentStyle}
        >
          {/* The form first; swipe left for the last week of changes. */}
          <SlidePager
            fill
            onPageSpaceChange={setPageSpace}
            pages={[
              {
                key: 'diaper',
                label: 'Add diaper',
                content: (
                  <View>
                    <TimerSectionCard
                      style={cardMinHeight > 0 ? { minHeight: cardMinHeight } : undefined}
                      contentStyle={{ flexGrow: 1 }}
                    >
                      <DiaperForm
                        timeLabel={formatTimeLabel(time)}
                        onPressTime={() => {
                          setPickerNow(new Date());
                          setPickerOpen(true);
                        }}
                        details={details}
                        onChange={setDetails}
                        onSave={() => void handleSave()}
                        isSaving={isSaving}
                      />
                    </TimerSectionCard>
                    {/*
                      An invisible copy on the Mixed tab, only to measure its
                      height, so Pee, Poo, Mixed and Dry (and History) all match.
                    */}
                    <View
                      testID="diaper-height-probe"
                      style={styles.probe}
                      pointerEvents="none"
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                      onLayout={handleProbeLayout}
                    >
                      <TimerSectionCard>
                        <DiaperForm
                          timeLabel={formatTimeLabel(time)}
                          onPressTime={() => {}}
                          details={{ kind: 'mixed' }}
                          onChange={() => {}}
                          onSave={() => {}}
                          isSaving={false}
                        />
                      </TimerSectionCard>
                    </View>
                  </View>
                ),
              },
              ...buildHistorySlides(history, (pageSessions) => (
                <SessionHistoryPanel
                  // Same height as the form card.
                  style={{ flexGrow: 1 }}
                  sessions={pageSessions}
                  isLoading={historyLoading}
                  emptyMessage="No diaper changes yet."
                  variant="diaper"
                  onSessionDeleted={(id) =>
                    setHistory((prev) => prev.filter((session) => session.id !== id))
                  }
                  onEditSession={(session) =>
                    navigation.navigate('EditTimelineEntry', {
                      session,
                      openedAt: Date.now(),
                      returnTo: 'AddDiaper',
                    })
                  }
                />
              )),
            ]}
          />
        </View>
        </KeyboardAvoidingView>
      </ScreenComponent>

      <TimerDateTimePickerDrawer
        isOpen={pickerOpen}
        title="Diaper time"
        value={time ?? pickerNow}
        onChange={setTime}
        onClose={() => setPickerOpen(false)}
        maximumDate={pickerNow}
      />
    </>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 0, width: '100%' },
  clip: { overflow: 'hidden' },
  probe: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0 },
});

export default AddDiaperScreen;
