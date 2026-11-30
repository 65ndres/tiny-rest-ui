import { Ionicons, MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import {
  GLASS_ACCENT,
  GLASS_INSET_FILL,
  GLASS_ON_ACCENT,
  GLASS_TEXT,
  GLASS_TEXT_MUTED,
  layout,
} from '@/app/constants/screenLayout';
import {
  deleteTimerRun,
  formatHumanDuration,
  formatSessionClockTime,
  formatSessionTimeRange,
  groupSessionsByDay,
  removeTimerSessionFromCache,
  type TimerSession,
} from '@/app/utils/timerHistory';
import HistoryEntrySheet, {
  historyEntryTitle,
} from '@/app/sharedComponents/HistoryEntrySheet';
import { formatDiaperSummary, formatDiaperTitle } from '@/app/utils/diapers';

const isNumericId = (id: string): boolean => /^\d+$/.test(id);

const entryIcon = (session: TimerSession): keyof typeof Ionicons.glyphMap => {
  switch (session.run_type) {
    case 'nursing_left':
    case 'nursing_right':
      return 'water-sharp';
    case 'bottle':
      return 'beaker-sharp';
    default:
      return 'moon-sharp';
  }
};

/** Diaper rows use kind-specific icons (Ionicons has no poo). */
const diaperIcon = (
  session: TimerSession
): keyof typeof MaterialCommunityIcons.glyphMap => {
  switch (session.metadata?.kind) {
    case 'pee':
      return 'water';
    case 'poo':
      return 'emoticon-poop';
    case 'mixed':
      return 'water-plus';
    default:
      return 'circle-outline';
  }
};

/**
 * Bottle feedings are a moment; everything else shows its time span, with a
 * shared AM/PM written once ("3:11 – 4:35 PM") so it fits on one line.
 */
export const entryWhen = (session: TimerSession): string => {
  if (session.run_type === 'bottle' || session.run_type === 'diaper' || !session.end_time) {
    return formatSessionClockTime(session.start_time);
  }
  const start = formatSessionClockTime(session.start_time);
  const end = formatSessionClockTime(session.end_time);
  // iOS puts a narrow no-break space before AM/PM.
  const period = /[\s\u202f]?[AaPp]\.?[\s\u202f]?[Mm]\.?$/.exec(start)?.[0];
  if (period && end.endsWith(period)) {
    return `${start.slice(0, -period.length)} – ${end}`;
  }
  return formatSessionTimeRange(session.start_time, session.end_time);
};

/** The number on the right: how long, or how much for a bottle. */
const entryAmount = (session: TimerSession): string => {
  if (session.run_type === 'diaper') return formatDiaperSummary(session);
  if (session.run_type === 'bottle') {
    const meta = session.metadata;
    return meta?.amount != null && meta.amount > 0
      ? `${meta.amount} ${meta.unit ?? 'oz'}`
      : '';
  }
  return formatHumanDuration(session.duration_ms);
};

// Compact so a full slide (5 entries, up to 5 day headings) fits the card.
const ICON_CIRCLE = layout.space32;

type HistoryRowProps = {
  session: TimerSession;
  onPress: () => void;
  entryTitle?: (session: TimerSession) => string;
};

/** In the Add diaper list a diaper row says just "Pee"; elsewhere "Diaper · Pee". */
const defaultEntryTitle = (session: TimerSession): string =>
  session.run_type === 'diaper' ? formatDiaperTitle(session) : historyEntryTitle(session);

/** One compact entry: icon, what and when, how long. Tap for everything. */
const HistoryRow: React.FC<HistoryRowProps> = ({
  session,
  onPress,
  entryTitle = defaultEntryTitle,
}) => {
  const title = entryTitle(session);
  const when = entryWhen(session);
  const amount = entryAmount(session);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${when}${amount ? `, ${amount}` : ''}`}
      accessibilityHint="Shows all details"
      className="flex-row items-center active:opacity-80"
      style={{
        backgroundColor: GLASS_INSET_FILL,
        borderRadius: layout.radius12,
        paddingVertical: layout.space6,
        paddingLeft: layout.space10,
        paddingRight: layout.space4,
        gap: layout.space10,
      }}
    >
      <View
        className="items-center justify-center rounded-full"
        style={{ width: ICON_CIRCLE, height: ICON_CIRCLE, backgroundColor: GLASS_ACCENT }}
      >
        {session.run_type === 'diaper' ? (
          <MaterialCommunityIcons name={diaperIcon(session)} size={layout.iconMd} color={GLASS_ON_ACCENT} />
        ) : (
          <Ionicons name={entryIcon(session)} size={layout.iconMd} color={GLASS_ON_ACCENT} />
        )}
      </View>
      <View className="flex-1" style={{ minWidth: 0 }}>
        {/* What on the first line; when + how long on the second. */}
        <Text
          className="font-semibold"
          numberOfLines={1}
          style={{ color: GLASS_TEXT, fontSize: layout.fontLg }}
        >
          {title}
        </Text>
        <View className="flex-row items-center" style={{ gap: layout.space8 }}>
          {/* The time always shows in full; a long amount shortens instead. */}
          <Text
            numberOfLines={1}
            style={{ color: GLASS_TEXT_MUTED, fontSize: layout.fontSm, flexShrink: 0 }}
          >
            {when}
          </Text>
          {amount ? (
            <Text
              className="flex-1 font-semibold"
              numberOfLines={1}
              style={{ color: GLASS_TEXT, fontSize: layout.fontSm, textAlign: 'right' }}
            >
              {amount}
            </Text>
          ) : null}
        </View>
      </View>
      <MaterialIcons name="chevron-right" size={layout.iconLg} color={GLASS_ACCENT} />
    </Pressable>
  );
};

export type SessionHistoryListProps = {
  sessions: TimerSession[];
  onSessionDeleted?: (sessionId: string) => void;
  /** Adds "Edit entry" to the details sheet (signed-in screens only). */
  onEditSession?: (session: TimerSession) => void;
  /** Row title; defaults to e.g. "Nap", "Nursing · Left", "Pee". */
  entryTitle?: (session: TimerSession) => string;
};

/**
 * Entries grouped under day headings (newest day first), each a compact row
 * that opens the details sheet, where it can be edited or deleted. Used by the
 * History card on the timer screens and by the Reports "All" tab.
 */
const SessionHistoryList: React.FC<SessionHistoryListProps> = ({
  sessions,
  onSessionDeleted,
  onEditSession,
  entryTitle,
}) => {
  const [isDeleting, setIsDeleting] = useState(false);
  const [openSession, setOpenSession] = useState<TimerSession | null>(null);
  const dayGroups = useMemo(() => groupSessionsByDay(sessions), [sessions]);

  const performDelete = useCallback(
    async (sessionId: string) => {
      if (isDeleting) return;

      setIsDeleting(true);
      try {
        const token = await AsyncStorage.getItem('token');
        if (token && isNumericId(sessionId)) {
          await deleteTimerRun(token, Number(sessionId));
        }

        await removeTimerSessionFromCache(sessionId);
        setOpenSession(null);
        onSessionDeleted?.(sessionId);
      } catch {
        Alert.alert('Error', 'Could not delete this entry. Please try again.');
      } finally {
        setIsDeleting(false);
      }
    },
    [isDeleting, onSessionDeleted]
  );

  const confirmDelete = useCallback(
    (session: TimerSession) => {
      Alert.alert(
        'Delete entry',
        'Are you sure you want to delete this session? This cannot be undone.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => void performDelete(session.id),
          },
        ]
      );
    },
    [performDelete]
  );

  return (
    <>
      {dayGroups.length > 0 ? (
        <View style={{ gap: layout.space12 }}>
          {dayGroups.map((group) => (
            <View key={group.dayKey} style={{ gap: layout.space6 }}>
              <Text
                className="uppercase tracking-widest"
                accessibilityRole="header"
                style={{ color: GLASS_TEXT_MUTED, fontSize: layout.fontXs }}
              >
                {group.label}
              </Text>
              {group.sessions.map((session) => (
                <HistoryRow
                  key={session.id}
                  session={session}
                  onPress={() => setOpenSession(session)}
                  entryTitle={entryTitle}
                />
              ))}
            </View>
          ))}
        </View>
      ) : null}

      <HistoryEntrySheet
        session={openSession}
        onClose={() => setOpenSession(null)}
        onDelete={confirmDelete}
        onEdit={
          onEditSession
            ? (session) => {
                setOpenSession(null);
                onEditSession(session);
              }
            : undefined
        }
        isDeleting={isDeleting}
      />
    </>
  );
};

export default SessionHistoryList;
