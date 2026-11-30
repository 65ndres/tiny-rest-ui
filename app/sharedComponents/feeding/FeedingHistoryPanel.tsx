import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import SessionHistoryPanel from '@/app/sharedComponents/SessionHistoryPanel';
import type { TimerSession } from '@/app/utils/timerHistory';

type FeedingHistoryPanelProps = {
  sessions: TimerSession[];
  isLoading: boolean;
  onSessionDeleted?: (sessionId: string) => void;
  style?: StyleProp<ViewStyle>;
  onEditSession?: (session: TimerSession) => void;
};

const FeedingHistoryPanel: React.FC<FeedingHistoryPanelProps> = ({
  sessions,
  isLoading,
  onSessionDeleted,
  style,
  onEditSession,
}) => (
  <SessionHistoryPanel
    sessions={sessions}
    isLoading={isLoading}
    emptyMessage="No feedings recorded yet."
    variant="feeding"
    onSessionDeleted={onSessionDeleted}
    style={style}
    onEditSession={onEditSession}
  />
);

export default FeedingHistoryPanel;
