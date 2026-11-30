jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import {
  historyEntryDetails,
  historyEntryTitle,
} from '@/app/sharedComponents/HistoryEntrySheet';
import type { TimerSession } from '@/app/utils/timerHistory';

const base: TimerSession = {
  id: '1',
  start_time: '2026-11-27T14:00:00.000Z',
  end_time: '2026-11-27T15:25:00.000Z',
  duration_ms: 85 * 60 * 1000,
  submitted_at: '2026-11-27T15:26:00.000Z',
};

const labels = (session: TimerSession) =>
  historyEntryDetails(session).map((detail) => detail.label);

describe('history entry details', () => {
  it('shows a nap with its duration and times', () => {
    expect(historyEntryTitle({ ...base, run_type: 'sleeping' })).toBe('Nap');
    expect(labels({ ...base, run_type: 'sleeping' })).toEqual([
      'Duration',
      'Started',
      'Ended',
      'Saved',
    ]);
    expect(historyEntryDetails(base)[0].value).toBe('1h 25m');
  });

  it('adds the side for nursing', () => {
    const session: TimerSession = { ...base, run_type: 'nursing_right' };
    expect(historyEntryTitle(session)).toBe('Nursing · Right');
    expect(historyEntryDetails(session)[0]).toEqual({ label: 'Side', value: 'Right' });
  });

  it('shows a bottle as a moment with amount, type and notes', () => {
    const session: TimerSession = {
      ...base,
      end_time: base.start_time,
      duration_ms: 0,
      run_type: 'bottle',
      metadata: { amount: 4, unit: 'oz', feeding_type: 'formula', notes: ' sleepy ' },
    } as TimerSession;
    expect(historyEntryTitle(session)).toBe('Bottle');
    expect(labels(session)).toEqual(['Time', 'Amount', 'Type', 'Notes', 'Saved']);
    expect(historyEntryDetails(session)[1].value).toBe('4 oz');
    expect(historyEntryDetails(session)[3].value).toBe('sleepy');
  });

  it('skips empty bottle details', () => {
    const session: TimerSession = { ...base, run_type: 'bottle', metadata: undefined };
    expect(labels(session)).toEqual(['Time', 'Saved']);
  });
});

describe('diaper entry details', () => {
  it('titles a diaper change by kind and lists its details', () => {
    const diaper = {
      id: '9',
      start_time: '2026-11-27T23:43:00.000Z',
      end_time: '2026-11-27T23:43:00.000Z',
      duration_ms: 0,
      run_type: 'diaper',
      metadata: { kind: 'mixed', pee_size: 'big', poo_size: 'little', color: 'yellow', rash: true },
    } as TimerSession;
    expect(historyEntryTitle(diaper)).toBe('Diaper · Mixed');
    expect(historyEntryDetails(diaper).map((detail) => detail.label)).toEqual([
      'Time', 'Pee', 'Poo', 'Color', 'Diaper rash', 'Saved',
    ]);
  });
});
