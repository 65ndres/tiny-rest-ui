import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import SessionHistoryPanel from '@/app/sharedComponents/SessionHistoryPanel';
import type { TimerSession } from '@/app/utils/timerHistory';

type TimerHistoryPanelProps = {
  sessions: TimerSession[];
  isLoading: boolean;
  onSessionDeleted?: (sessionId: string) => void;
  style?: StyleProp<ViewStyle>;
  onEditSession?: (session: TimerSession) => void;
};

const TimerHistoryPanel: React.FC<TimerHistoryPanelProps> = ({
  sessions,
  isLoading,
  onSessionDeleted,
  style,
  onEditSession,
}) => (
  <SessionHistoryPanel
    sessions={sessions}
    isLoading={isLoading}
    emptyMessage="No submitted timers yet."
    variant="sleep"
    onSessionDeleted={onSessionDeleted}
    style={style}
    onEditSession={onEditSession}
  />
);

export default TimerHistoryPanel;
