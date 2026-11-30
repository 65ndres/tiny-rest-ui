jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import {
  HISTORY_PANEL_LOOKBACK_DAYS,
  HISTORY_PANEL_MAX_ENTRIES,
  HISTORY_PANEL_PAGE_SIZE,
  paginateHistory,
  type TimerSession,
} from '../timerHistory';

/** `count` sessions one minute apart; id "0" is the oldest. */
const sessionsAt = (count: number): TimerSession[] =>
  Array.from({ length: count }, (_, index) => {
    const start = new Date(2026, 10, 1, 8, index).toISOString();
    return { id: String(index), start_time: start, end_time: start, duration_ms: 0 };
  });

const pageSizes = (count: number) => paginateHistory(sessionsAt(count)).map((page) => page.length);

describe('history panel limits', () => {
  it('looks back one week, shows up to 30 entries, 5 per slide', () => {
    expect(HISTORY_PANEL_LOOKBACK_DAYS).toBe(7);
    expect(HISTORY_PANEL_MAX_ENTRIES).toBe(30);
    expect(HISTORY_PANEL_PAGE_SIZE).toBe(5);
  });
});

describe('paginateHistory', () => {
  it('keeps one empty page so the panel can show its empty state', () => {
    expect(paginateHistory([])).toEqual([[]]);
  });

  it.each([
    [1, [1]],
    [4, [4]],
    [5, [5]],
    [6, [5, 1]],
    [10, [5, 5]],
    [12, [5, 5, 2]],
    [25, [5, 5, 5, 5, 5]],
    [26, [5, 5, 5, 5, 5, 1]],
    [29, [5, 5, 5, 5, 5, 4]],
    [30, [5, 5, 5, 5, 5, 5]],
    [31, [5, 5, 5, 5, 5, 5]],
    [100, [5, 5, 5, 5, 5, 5]],
  ])('%i entries make slides of %j', (count, sizes) => {
    expect(pageSizes(count)).toEqual(sizes);
  });

  it('never makes more than 6 slides or shows more than 30 entries', () => {
    for (let count = 0; count <= 60; count += 1) {
      const pages = paginateHistory(sessionsAt(count));
      expect(pages.length).toBeLessThanOrEqual(6);
      expect(pages.flat().length).toBe(Math.min(count, 30));
      // Every slide but the last is full.
      pages.slice(0, -1).forEach((page) => expect(page).toHaveLength(5));
    }
  });

  it('puts the newest entries first and drops the oldest beyond 30', () => {
    const pages = paginateHistory(sessionsAt(42));
    const ids = pages.flat().map((session) => session.id);
    expect(ids[0]).toBe('41');
    expect(ids[29]).toBe('12');
    expect(ids).not.toContain('11');
  });

  it('sorts unsorted input newest first', () => {
    const shuffled = [...sessionsAt(7)].reverse().sort((a, b) => (a.id < b.id ? -1 : 1));
    const ids = paginateHistory(shuffled).flat().map((session) => session.id);
    expect(ids).toEqual(['6', '5', '4', '3', '2', '1', '0']);
  });

  it('keeps every entry exactly once and in order across slides', () => {
    const ids = paginateHistory(sessionsAt(23)).flat().map((session) => session.id);
    expect(new Set(ids).size).toBe(23);
    expect(ids).toEqual([...ids].sort((a, b) => Number(b) - Number(a)));
  });

  it('does not change the list it was given', () => {
    const input = sessionsAt(8);
    const before = input.map((session) => session.id);
    paginateHistory(input);
    expect(input.map((session) => session.id)).toEqual(before);
  });

  it('accepts a custom slide size and cap', () => {
    expect(paginateHistory(sessionsAt(10), 3, 7).map((page) => page.length)).toEqual([3, 3, 1]);
  });
});
