import type React from 'react';
import type { SlidePagerPage } from '@/app/sharedComponents/SlidePager';
import { paginateHistory, type TimerSession } from '@/app/utils/timerHistory';

/**
 * The History slides that follow a timer slide: the last week of entries,
 * newest first, at most 30, five per slide (see `paginateHistory`). There is
 * always at least one slide, so the panel can show its empty state.
 */
export const buildHistorySlides = (
  sessions: TimerSession[],
  renderPage: (pageSessions: TimerSession[], pageIndex: number) => React.ReactNode
): SlidePagerPage[] => {
  const pages = paginateHistory(sessions);
  return pages.map((pageSessions, pageIndex) => ({
    key: `history-${pageIndex}`,
    label:
      pages.length > 1
        ? `History page ${pageIndex + 1} of ${pages.length}`
        : 'History',
    content: renderPage(pageSessions, pageIndex),
  }));
};
