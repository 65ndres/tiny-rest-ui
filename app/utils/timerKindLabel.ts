import { DEFAULT_DAY_END_MINUTES, DEFAULT_DAY_START_MINUTES } from '@/app/utils/dayWindow';
import type { TimerRunType } from '@/app/utils/timerHistory';

export type DayWindow = { startMinutes: number; endMinutes: number };

export const DEFAULT_DAY_WINDOW: DayWindow = {
  startMinutes: DEFAULT_DAY_START_MINUTES,
  endMinutes: DEFAULT_DAY_END_MINUTES,
};

/** Same rule as the API: sleep that starts outside the day window is night sleep. */
export const isNightSleepStart = (start: Date, window: DayWindow): boolean => {
  const minutes = start.getHours() * 60 + start.getMinutes();
  return minutes < window.startMinutes || minutes >= window.endMinutes;
};

/**
 * What a running timer is, as Home shows it above the clock: "napping" or
 * "sleeping" for sleep, or the kind of feeding.
 */
export const timerKindLabel = (
  runType: TimerRunType | null | undefined,
  start: Date,
  window: DayWindow = DEFAULT_DAY_WINDOW
): string => {
  switch (runType) {
    case 'nursing_left':
      return 'nursing left';
    case 'nursing_right':
      return 'nursing right';
    case 'bottle':
      return 'bottle feeding';
    default:
      return isNightSleepStart(start, window) ? 'sleeping' : 'napping';
  }
};
