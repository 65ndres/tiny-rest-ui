import React from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '@/components/ui/text';
import { layout } from '@/app/constants/screenLayout';
import type { TimerSession } from '@/app/utils/timerHistory';
import SessionHistoryList from '@/app/sharedComponents/SessionHistoryList';
import TimerSectionCard from '@/app/sharedComponents/timer/TimerSectionCard';

export { entryWhen } from '@/app/sharedComponents/SessionHistoryList';

export type SessionHistoryVariant = 'sleep' | 'feeding' | 'diaper';

type SessionHistoryPanelProps = {
  sessions: TimerSession[];
  isLoading: boolean;
  emptyMessage: string;
  variant?: SessionHistoryVariant;
  onSessionDeleted?: (sessionId: string) => void;
  /** e.g. `{ flexGrow: 1 }` to fill a pager page. */
  style?: StyleProp<ViewStyle>;
  /** Adds "Edit entry" to the details sheet (signed-in screens only). */
  onEditSession?: (session: TimerSession) => void;
};

/** The "History" card on the timer screens: the entry list in a glass card. */
const SessionHistoryPanel: React.FC<SessionHistoryPanelProps> = ({
  sessions,
  isLoading,
  emptyMessage,
  onSessionDeleted,
  style,
  onEditSession,
}) => (
  // Narrower side padding than other cards so each row fits on one line.
  <TimerSectionCard title="History" style={[{ paddingHorizontal: layout.padX16 }, style]}>
    {isLoading ? (
      <Text className="text-white font-semibold" style={{ fontSize: layout.fontLg }}>
        Loading...
      </Text>
    ) : null}

    {!isLoading && sessions.length === 0 ? (
      <Text className="text-white font-semibold" style={{ fontSize: layout.fontLg }}>
        {emptyMessage}
      </Text>
    ) : null}

    <SessionHistoryList
      sessions={isLoading ? [] : sessions}
      onSessionDeleted={onSessionDeleted}
      onEditSession={onEditSession}
    />
  </TimerSectionCard>
);

export default SessionHistoryPanel;
