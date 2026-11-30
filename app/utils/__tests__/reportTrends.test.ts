jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import {
  buildReportDayStats,
  bucketReportDays,
  formatReportDuration,
  formatVolume,
  niceAxis,
  preferredVolumeUnit,
  summarizeFeeding,
  summarizeSleep,
  REPORT_RANGES,
  getReportRangeDays,
  canSelectReportDay,
  findSelectedReportDay,
  formatReportDayLabel,
  prepareAllEntries,
  REPORT_ALL_DAYS,
  sleepEntryTitle,
} from '@/app/utils/reportTrends';
import { buildWeekTimelineDays } from '@/app/utils/weekTimeline';
import type { TimerSession } from '@/app/utils/timerHistory';

const DAY_START = 390; // 6:30 AM
const DAY_END = 1260; // 9:00 PM

const local = (
  month: number,
  day: number,
  hours: number,
  minutes = 0
): Date => new Date(2026, month - 1, day, hours, minutes);

const run = (
  id: string,
  runType: TimerSession['run_type'],
  start: Date,
  end: Date,
  metadata?: TimerSession['metadata']
): TimerSession => ({
  id,
  start_time: start.toISOString(),
  end_time: end.toISOString(),
  duration_ms: end.getTime() - start.getTime(),
  run_type: runType,
  metadata,
});

const days = buildWeekTimelineDays(local(10, 24, 12), DAY_START);

describe('buildReportDayStats', () => {
  it('counts a night on the timeline day it starts, not split at midnight', () => {
    const stats = buildReportDayStats(
      [run('1', 'sleeping', local(10, 22, 21, 30), local(10, 23, 7, 30))],
      days,
      DAY_START,
      DAY_END
    );
    const day = stats.find((entry) => entry.start.getDate() === 22)!;
    expect(day.nightMs).toBe(10 * 3_600_000);
    expect(stats.reduce((sum, entry) => sum + entry.nightMs, 0)).toBe(
      10 * 3_600_000
    );
  });

  it('separates naps, nursing and bottles', () => {
    const stats = buildReportDayStats(
      [
        run('1', 'sleeping', local(10, 23, 13), local(10, 23, 14, 30)),
        run('2', 'nursing_left', local(10, 23, 9), local(10, 23, 9, 20)),
        run('3', 'bottle', local(10, 23, 11), local(10, 23, 11), {
          amount: 4,
          unit: 'oz',
        }),
        run('4', 'bottle', local(10, 23, 16), local(10, 23, 16), {
          amount: 60,
          unit: 'mL',
        }),
      ],
      days,
      DAY_START,
      DAY_END
    );
    const day = stats.find((entry) => entry.start.getDate() === 23)!;
    expect(day.napMs).toBe(90 * 60_000);
    expect(day.napCount).toBe(1);
    expect(day.nursingCount).toBe(1);
    expect(day.nursingMs).toBe(20 * 60_000);
    expect(day.bottleCount).toBe(2);
    expect(day.bottleMl).toBeCloseTo(4 * 29.5735 + 60);
  });
});

describe('summaries', () => {
  it('average sleep over tracked days only', () => {
    const stats = buildReportDayStats(
      [
        run('1', 'sleeping', local(10, 22, 21, 30), local(10, 23, 7, 30)),
        run('2', 'sleeping', local(10, 23, 13), local(10, 23, 15)),
        run('3', 'sleeping', local(10, 23, 21, 30), local(10, 24, 5, 30)),
      ],
      days,
      DAY_START,
      DAY_END
    );
    const summary = summarizeSleep(stats);
    expect(summary.trackedDays).toBe(2);
    expect(summary.nightAvgMs).toBe(9 * 3_600_000);
    expect(summary.napAvgMs).toBe(3_600_000);
    expect(summary.totalAvgMs).toBe(10 * 3_600_000);
  });

  it('is zero with nothing logged', () => {
    const stats = buildReportDayStats([], days, DAY_START, DAY_END);
    expect(summarizeSleep(stats).totalAvgMs).toBe(0);
    expect(summarizeFeeding(stats).trackedDays).toBe(0);
  });
});

describe('bucketReportDays', () => {
  const statsFor = (count: number) =>
    buildReportDayStats(
      [],
      buildWeekTimelineDays(local(10, 24, 12), DAY_START, count),
      DAY_START,
      DAY_END
    );

  it('uses one column per day up to 30 days', () => {
    expect(bucketReportDays(statsFor(7), '7d')).toHaveLength(7);
    expect(bucketReportDays(statsFor(30), '30d')).toHaveLength(30);
  });

  it('uses weeks ending on the latest day for 90 days', () => {
    const buckets = bucketReportDays(statsFor(90), '90d');
    expect(buckets).toHaveLength(13);
    expect(buckets[buckets.length - 1].days).toHaveLength(7);
    expect(buckets[0].days).toHaveLength(6);
  });

  it('uses calendar months for a year', () => {
    const buckets = bucketReportDays(statsFor(365), '1y');
    expect(buckets).toHaveLength(13);
    expect(buckets.reduce((sum, bucket) => sum + bucket.days.length, 0)).toBe(365);
  });
});

describe('formatting', () => {
  it('formats durations like the summary', () => {
    expect(formatReportDuration((10 * 60 + 29) * 60_000)).toBe('10h 29min');
    expect(formatReportDuration(65 * 60_000)).toBe('1h 5min');
    expect(formatReportDuration(2 * 3_600_000)).toBe('2h');
    expect(formatReportDuration(0)).toBe('0min');
  });

  it('formats volume in either unit', () => {
    expect(formatVolume(29.5735 * 4, 'oz')).toBe('4 oz');
    expect(formatVolume(120.4, 'mL')).toBe('120 mL');
  });

  it('prefers the unit of the latest bottle with an amount', () => {
    expect(
      preferredVolumeUnit([
        run('1', 'bottle', local(10, 20, 9), local(10, 20, 9), { amount: 4, unit: 'oz' }),
        run('2', 'bottle', local(10, 21, 9), local(10, 21, 9), { amount: 90, unit: 'mL' }),
      ])
    ).toBe('mL');
    expect(preferredVolumeUnit([])).toBe('oz');
  });

  it('picks the smallest step that fits', () => {
    expect(niceAxis(10.5, [1, 2, 3, 4, 5, 6])).toEqual({ max: 12, step: 3 });
    expect(niceAxis(0, [1, 2])).toEqual({ max: 4, step: 1 });
  });
});

describe('REPORT_RANGES', () => {
  it('labels ranges in weeks, months and a year', () => {
    expect(REPORT_RANGES.map((range) => range.label)).toEqual(['1W', '2W', '1M', '3M', '1Y']);
  });

  it('keeps the same number of days behind each label', () => {
    expect(REPORT_RANGES.map((range) => [range.label, range.days])).toEqual([
      ['1W', 7],
      ['2W', 14],
      ['1M', 30],
      ['3M', 90],
      ['1Y', 365],
    ]);
    expect(getReportRangeDays('30d')).toBe(30);
  });
});

describe('picking a single day', () => {
  const stats = buildReportDayStats(
    [
      run('1', 'sleeping', local(10, 23, 13), local(10, 23, 14, 30)),
      run('2', 'sleeping', local(10, 23, 16), local(10, 23, 16, 45)),
      run('3', 'sleeping', local(10, 23, 21), local(10, 24, 6)),
      run('4', 'sleeping', local(10, 22, 13), local(10, 22, 13, 30)),
    ],
    days,
    DAY_START,
    DAY_END
  );
  const day23 = stats.find((entry) => entry.start.getDate() === 23)!;

  it('is allowed on ranges with one column per day only', () => {
    expect(['7d', '14d', '30d'].map((id) => canSelectReportDay(id as never))).toEqual([
      true,
      true,
      true,
    ]);
    expect(canSelectReportDay('90d')).toBe(false);
    expect(canSelectReportDay('1y')).toBe(false);
  });

  it('finds the picked day among the shown days', () => {
    expect(findSelectedReportDay(stats, '7d', day23.key)).toBe(day23);
  });

  it('falls back to averages when nothing is picked, the day is gone or the range has no day columns', () => {
    expect(findSelectedReportDay(stats, '7d', null)).toBeNull();
    expect(findSelectedReportDay(stats, '7d', 'not-a-day')).toBeNull();
    expect(findSelectedReportDay(stats, '90d', day23.key)).toBeNull();
  });

  it("gives that day's own nap and night totals, not the range average", () => {
    const daySummary = summarizeSleep([day23]);
    expect(daySummary.napAvgMs).toBe(135 * 60_000); // 1h 30m + 45m
    expect(daySummary.nightAvgMs).toBe(9 * 3_600_000);
    expect(daySummary.trackedDays).toBe(1);

    const rangeSummary = summarizeSleep(stats);
    expect(rangeSummary.napAvgMs).not.toBe(daySummary.napAvgMs);
  });

  it('shows zero, not an error, for a day with nothing logged', () => {
    const empty = stats.find((entry) => entry.start.getDate() === 20)!;
    expect(summarizeSleep([empty])).toEqual(
      expect.objectContaining({ napAvgMs: 0, nightAvgMs: 0, trackedDays: 0 })
    );
  });

  it('labels the picked day with its weekday and date', () => {
    const label = formatReportDayLabel(day23.start);
    expect(label).toMatch(/Friday/);
    expect(label).toMatch(/Oct 23/);
  });
});

describe('All tab entries', () => {
  it('covers the last 30 days', () => {
    expect(REPORT_ALL_DAYS).toBe(30);
  });

  it('keeps sleep, nursing, bottles and diapers, newest first', () => {
    const entries = prepareAllEntries([
      run('1', 'sleeping', local(10, 22, 13), local(10, 22, 14)),
      run('2', 'diaper', local(10, 23, 9), local(10, 23, 9), { kind: 'pee' }),
      run('3', 'bottle', local(10, 22, 18), local(10, 22, 18), { amount: 4, unit: 'oz' }),
      run('4', 'nursing_right', local(10, 23, 7), local(10, 23, 7, 20)),
    ]);
    expect(entries.map((entry) => entry.id)).toEqual(['2', '4', '3', '1']);
  });

  it('leaves out entries of any other kind', () => {
    const odd = { ...run('9', 'sleeping', local(10, 23, 1), local(10, 23, 2)), run_type: 'other' as never };
    expect(prepareAllEntries([odd])).toEqual([]);
  });

  it('names a sleep "Night sleep" or "Nap" by the day window', () => {
    expect(sleepEntryTitle(run('1', 'sleeping', local(10, 22, 21), local(10, 23, 6)), DAY_START, DAY_END)).toBe(
      'Night sleep'
    );
    expect(sleepEntryTitle(run('2', 'sleeping', local(10, 22, 13), local(10, 22, 14)), DAY_START, DAY_END)).toBe(
      'Nap'
    );
  });
});
