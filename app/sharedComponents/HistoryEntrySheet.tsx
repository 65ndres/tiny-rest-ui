import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ImageBackground,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  Drawer,
  DrawerBackdrop,
  DrawerContent,
} from '@/components/ui/drawer';
import { Text } from '@/components/ui/text';
import { GLASS_ON_ACCENT, layout } from '@/app/constants/screenLayout';
import { diaperDetailRows, formatDiaperTitle } from '@/app/utils/diapers';
import TimerOutlineButton from '@/app/sharedComponents/timer/TimerOutlineButton';
import {
  fetchLatestTimerSession,
  formatHumanDuration,
  formatSessionClockTime,
  formatSessionDateTime,
  type TimerSession,
} from '@/app/utils/timerHistory';

/** Same paper-cloud sheet as the date picker and baby switcher. */
const SHEET_BG = require('../../assets/images/bg-picker-clouds.png');
const SPARKLE_ICON = require('../../assets/images/sparkle.png');
/** Navy on the lavender paper. */
const SHEET_TEXT = GLASS_ON_ACCENT;

export type HistoryEntryDetail = { label: string; value: string };

const isNursing = (session: TimerSession) =>
  session.run_type === 'nursing_left' || session.run_type === 'nursing_right';

/** Title for an entry, e.g. "Nap", "Nursing · Left", "Bottle". */
export const historyEntryTitle = (session: TimerSession): string => {
  switch (session.run_type) {
    case 'nursing_left':
      return 'Nursing · Left';
    case 'nursing_right':
      return 'Nursing · Right';
    case 'bottle':
      return 'Bottle';
    case 'diaper':
      return `Diaper · ${formatDiaperTitle(session)}`;
    default:
      return 'Nap';
  }
};

/** Every saved detail of an entry, in reading order. */
export const historyEntryDetails = (session: TimerSession): HistoryEntryDetail[] => {
  const details: HistoryEntryDetail[] = [];
  const savedAt = session.submitted_at ?? session.end_time;

  if (session.run_type === 'diaper') {
    details.push({ label: 'Time', value: formatSessionClockTime(session.start_time) });
    details.push(...diaperDetailRows(session));
  } else if (session.run_type === 'bottle') {
    details.push({ label: 'Time', value: formatSessionClockTime(session.start_time) });
    const meta = session.metadata;
    if (meta?.amount != null && meta.amount > 0) {
      details.push({ label: 'Amount', value: `${meta.amount} ${meta.unit ?? 'oz'}` });
    }
    if (meta?.feeding_type) {
      details.push({ label: 'Type', value: meta.feeding_type });
    }
    if (meta?.notes?.trim()) {
      details.push({ label: 'Notes', value: meta.notes.trim() });
    }
  } else {
    if (isNursing(session)) {
      details.push({
        label: 'Side',
        value: session.run_type === 'nursing_left' ? 'Left' : 'Right',
      });
    }
    details.push({ label: 'Duration', value: formatHumanDuration(session.duration_ms) });
    details.push({ label: 'Started', value: formatSessionClockTime(session.start_time) });
    if (session.end_time) {
      details.push({ label: 'Ended', value: formatSessionClockTime(session.end_time) });
    }
  }

  details.push({ label: 'Saved', value: formatSessionDateTime(savedAt) });
  return details;
};

const formatEntryDate = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
};

type HistoryEntrySheetProps = {
  session: TimerSession | null;
  onClose: () => void;
  onDelete: (session: TimerSession) => void;
  /** Shows an "Edit" button that hands back the latest copy of the entry. */
  onEdit?: (session: TimerSession) => void;
  isDeleting?: boolean;
  /**
   * Fetches the latest saved copy when the sheet opens; a loader shows until it
   * arrives. Defaults to asking the API. If it fails, the copy passed in shows.
   */
  loadLatest?: (session: TimerSession) => Promise<TimerSession | null>;
};

const loadLatestFromApi = async (session: TimerSession): Promise<TimerSession | null> => {
  const token = await AsyncStorage.getItem('token');
  // Guests have no account; their entries are only on the phone.
  if (!token) return session;
  return fetchLatestTimerSession(token, session);
};

/** Bottom sheet with everything saved for one entry, plus Edit and Delete. */
const HistoryEntrySheet: React.FC<HistoryEntrySheetProps> = ({
  session,
  onClose,
  onDelete,
  onEdit,
  isDeleting = false,
  loadLatest = loadLatestFromApi,
}) => {
  const [latest, setLatest] = useState<TimerSession | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isGone, setIsGone] = useState(false);
  const sessionId = session?.id ?? null;

  useEffect(() => {
    setLatest(null);
    setIsGone(false);
    if (!session) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    loadLatest(session)
      .then((fresh) => {
        if (cancelled) return;
        if (fresh) setLatest(fresh);
        else setIsGone(true);
      })
      .catch(() => {
        // Offline or a server error: keep showing the copy we already have.
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // Reload only when a different entry opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  const shown = latest ?? session;

  return (
    <Drawer isOpen={session != null} onClose={onClose} anchor="bottom" size="lg">
      <DrawerBackdrop className="bg-black/60" />
      <DrawerContent className="border-white/0 bg-transparent p-0 overflow-hidden">
        <ImageBackground source={SHEET_BG} resizeMode="cover" style={styles.background}>
          {shown ? (
            // Scrolls when an entry has more details than fit (e.g. a full diaper).
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.content}
              showsVerticalScrollIndicator={false}
              alwaysBounceVertical={false}
            >
              <View style={styles.headerRow}>
                <View style={styles.headerText}>
                  <Text className="font-bold" style={styles.title} accessibilityRole="header">
                    {historyEntryTitle(shown)}
                  </Text>
                  <Text style={styles.date}>{formatEntryDate(shown.start_time)}</Text>
                </View>
                <Pressable
                  onPress={onClose}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                >
                  <Image source={SPARKLE_ICON} style={styles.closeIcon} />
                </Pressable>
              </View>

              {isLoading ? (
                <View
                  style={styles.loading}
                  accessibilityRole="progressbar"
                  accessibilityLabel="Loading entry"
                  testID="entry-loading"
                >
                  <ActivityIndicator size="large" color={SHEET_TEXT} />
                </View>
              ) : isGone ? (
                <Text style={styles.goneText}>
                  This entry was deleted or changed somewhere else.
                </Text>
              ) : (
                <>
                  <View>
                    {historyEntryDetails(shown).map((detail, index) => (
                      <View
                        key={detail.label}
                        style={[styles.detailRow, index > 0 ? styles.detailRowDivider : null]}
                      >
                        <Text style={styles.detailLabel}>{detail.label}</Text>
                        <Text
                          className="font-semibold"
                          style={styles.detailValue}
                          numberOfLines={3}
                        >
                          {detail.value}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {onEdit ? (
                    <TimerOutlineButton
                      label="Edit entry"
                      iconName="create-outline"
                      onPress={() => onEdit(shown)}
                      disabled={isDeleting}
                      variant="solid"
                      size="xl"
                      style={styles.editButton}
                      accessibilityLabel="Edit entry"
                    />
                  ) : null}
                  <TimerOutlineButton
                    label="Delete entry"
                    iconName="trash-outline"
                    onPress={() => onDelete(shown)}
                    isLoading={isDeleting}
                    disabled={isDeleting}
                    variant="destructive"
                    size="xl"
                    style={onEdit ? styles.secondButton : styles.editButton}
                    accessibilityLabel="Delete entry"
                  />
                </>
              )}
            </ScrollView>
          ) : null}
        </ImageBackground>
      </DrawerContent>
    </Drawer>
  );
};

const styles = StyleSheet.create({
  background: { width: '100%', height: '100%' },
  scroll: { flex: 1, width: '100%' },
  content: {
    flexGrow: 1,
    width: '100%',
    paddingHorizontal: layout.space24,
    // Start below the cloud tops, on the flat lavender body.
    paddingTop: layout.space32 * 7,
    paddingBottom: layout.space32,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: layout.space16,
  },
  headerText: { flex: 1 },
  title: { color: SHEET_TEXT, fontSize: layout.font2xl },
  date: {
    color: SHEET_TEXT,
    opacity: 0.7,
    fontSize: layout.fontBase,
    marginTop: layout.space4,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: layout.space16,
    paddingVertical: layout.space10,
  },
  detailRowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(10,43,77,0.25)',
  },
  detailLabel: { color: SHEET_TEXT, opacity: 0.7, fontSize: layout.fontLg },
  detailValue: {
    color: SHEET_TEXT,
    fontSize: layout.fontLg,
    flexShrink: 1,
    textAlign: 'right',
  },
  editButton: { marginTop: layout.space20 },
  secondButton: { marginTop: layout.space12 },
  loading: {
    paddingVertical: layout.space36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goneText: {
    color: SHEET_TEXT,
    fontSize: layout.fontLg,
    paddingVertical: layout.space24,
  },
  closeIcon: {
    width: layout.iconCircle,
    height: layout.iconCircle,
    resizeMode: 'contain',
    tintColor: SHEET_TEXT,
  },
});

export default HistoryEntrySheet;
