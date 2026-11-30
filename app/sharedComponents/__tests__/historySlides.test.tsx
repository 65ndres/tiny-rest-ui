jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import { buildHistorySlides } from '@/app/sharedComponents/historySlides';
import type { TimerSession } from '@/app/utils/timerHistory';

const sessionsAt = (count: number): TimerSession[] =>
  Array.from({ length: count }, (_, index) => {
    const start = new Date(2026, 10, 20, 8, index).toISOString();
    return { id: String(index), start_time: start, end_time: start, duration_ms: 0 };
  });

describe('buildHistorySlides', () => {
  it('makes a single "History" slide when there is no history', () => {
    const render = jest.fn(() => 'panel');
    const slides = buildHistorySlides([], render);

    expect(slides).toHaveLength(1);
    expect(slides[0]).toMatchObject({ key: 'history-0', label: 'History', content: 'panel' });
    expect(render).toHaveBeenCalledWith([], 0);
  });

  it('makes a single "History" slide for up to 5 entries', () => {
    const slides = buildHistorySlides(sessionsAt(5), () => null);
    expect(slides.map((slide) => slide.label)).toEqual(['History']);
  });

  it('adds a slide for every 5 entries, labelled "page X of Y"', () => {
    const slides = buildHistorySlides(sessionsAt(12), () => null);
    expect(slides.map((slide) => slide.key)).toEqual(['history-0', 'history-1', 'history-2']);
    expect(slides.map((slide) => slide.label)).toEqual([
      'History page 1 of 3',
      'History page 2 of 3',
      'History page 3 of 3',
    ]);
  });

  it('hands each slide its own 5 entries, newest first', () => {
    const render = jest.fn((pageSessions: TimerSession[]) => pageSessions.map((s) => s.id));
    const slides = buildHistorySlides(sessionsAt(7), render);

    expect(slides[0].content).toEqual(['6', '5', '4', '3', '2']);
    expect(slides[1].content).toEqual(['1', '0']);
    expect(render).toHaveBeenNthCalledWith(2, expect.any(Array), 1);
  });

  it('stops at 6 slides (30 entries) however long the history is', () => {
    const slides = buildHistorySlides(sessionsAt(45), () => null);
    expect(slides).toHaveLength(6);
    expect(slides[5].label).toBe('History page 6 of 6');
  });

  it('gives every slide a unique key', () => {
    const keys = buildHistorySlides(sessionsAt(30), () => null).map((slide) => slide.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
