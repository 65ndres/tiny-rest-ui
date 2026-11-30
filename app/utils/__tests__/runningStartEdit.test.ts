jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('axios', () => ({
  __esModule: true,
  default: { patch: jest.fn(), isAxiosError: () => false, defaults: { headers: { common: {} } } },
}));

import axios from 'axios';
import {
  START_TIME_FUTURE_MESSAGE,
  runningStartEditError,
  updateRunningTimerStart,
  type TimerSession,
} from '../timerHistory';

const mockPatch = axios.patch as jest.Mock;

const now = new Date(2026, 10, 27, 18, 0, 0);
const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60000);

const savedNap: TimerSession = {
  id: '7',
  start_time: minutesAgo(180).toISOString(),
  end_time: minutesAgo(120).toISOString(),
  duration_ms: 60 * 60000,
  run_type: 'sleeping',
};

describe('runningStartEditError', () => {
  it('accepts an earlier start with nothing saved in between', () => {
    expect(runningStartEditError(minutesAgo(60), [savedNap], now)).toBeNull();
  });

  it('accepts a later start (but not after now)', () => {
    expect(runningStartEditError(minutesAgo(1), [savedNap], now)).toBeNull();
  });

  it('accepts a start right when the last saved entry ended', () => {
    expect(runningStartEditError(minutesAgo(120), [savedNap], now)).toBeNull();
  });

  it('allows a minute of clock skew, like the API', () => {
    expect(runningStartEditError(new Date(now.getTime() + 30_000), [], now)).toBeNull();
  });

  it('rejects a start in the future', () => {
    expect(runningStartEditError(new Date(now.getTime() + 5 * 60000), [], now)).toBe(
      START_TIME_FUTURE_MESSAGE
    );
  });

  it('rejects a start that would run over a saved entry', () => {
    const problem = runningStartEditError(minutesAgo(150), [savedNap], now);
    expect(problem).toMatch(/^This overlaps a sleep from /);
    expect(problem).toMatch(/A baby can only sleep or feed at one time\.$/);
  });

  it('rejects a start before a saved entry that sits entirely inside the new span', () => {
    expect(runningStartEditError(minutesAgo(240), [savedNap], now)).toMatch(/^This overlaps/);
  });

  it('ignores saved entries that ended before the new start', () => {
    const oldNap = { ...savedNap, id: '1', start_time: minutesAgo(600).toISOString(), end_time: minutesAgo(540).toISOString() };
    expect(runningStartEditError(minutesAgo(100), [oldNap], now)).toBeNull();
  });
});

describe('updateRunningTimerStart', () => {
  beforeEach(() => mockPatch.mockReset());

  it('sends only the new start so the timer keeps running', async () => {
    const run = { id: 9, start_time: '2026-11-27T22:00:00.000Z', end_time: null, duration: null, submitted: false, active: true };
    mockPatch.mockResolvedValue({ data: { timer_run: run } });

    const result = await updateRunningTimerStart('token-1', 9, '2026-11-27T22:00:00.000Z');

    const [url, body, config] = mockPatch.mock.calls[0];
    expect(url).toMatch(/\/timer_runs\/9$/);
    expect(body).toEqual({ start_time: '2026-11-27T22:00:00.000Z' });
    expect(JSON.stringify(config.headers)).toContain('token-1');
    expect(result).toEqual(run);
  });

  it('passes server errors back to the caller', async () => {
    mockPatch.mockRejectedValue(new Error('422'));
    await expect(updateRunningTimerStart('token-1', 9, '2026-11-27T22:00:00.000Z')).rejects.toThrow('422');
  });
});
