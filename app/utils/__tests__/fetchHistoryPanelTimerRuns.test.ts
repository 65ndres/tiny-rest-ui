jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('axios', () => ({
  __esModule: true,
  default: { get: jest.fn(), defaults: { headers: { common: {} } } },
}));

import axios from 'axios';
import { fetchHistoryPanelTimerRuns } from '../timerHistory';

const mockGet = axios.get as jest.Mock;

const run = (id: number, start: string, minutes = 30) => ({
  id,
  start_time: start,
  end_time: new Date(Date.parse(start) + minutes * 60000).toISOString(),
  duration: minutes * 60000,
  submitted: true,
  run_type: 'sleeping',
});

beforeEach(() => {
  mockGet.mockReset();
  jest.useFakeTimers();
  // Thursday evening, local time.
  jest.setSystemTime(new Date(2026, 10, 26, 21, 15, 0));
});

afterEach(() => {
  jest.useRealTimers();
});

describe('fetchHistoryPanelTimerRuns', () => {
  it('asks for the last 7 local calendar days, today included', async () => {
    mockGet.mockResolvedValue({ data: { timer_runs: [] } });

    await fetchHistoryPanelTimerRuns('token-1');

    const { params } = mockGet.mock.calls[0][1];
    // From the start of 6 days ago up to (not including) the start of tomorrow.
    expect(new Date(params.from)).toEqual(new Date(2026, 10, 20, 0, 0, 0));
    expect(new Date(params.to)).toEqual(new Date(2026, 10, 27, 0, 0, 0));
    const days = (Date.parse(params.to) - Date.parse(params.from)) / 86400000;
    expect(Math.round(days)).toBe(7);
  });

  it('sends the auth token and the run type filter', async () => {
    mockGet.mockResolvedValue({ data: { timer_runs: [] } });

    await fetchHistoryPanelTimerRuns('token-1', { run_type: 'sleeping' });

    const [url, config] = mockGet.mock.calls[0];
    expect(url).toMatch(/\/timer_runs$/);
    expect(config.params.run_type).toBe('sleeping');
    expect(JSON.stringify(config.headers)).toContain('token-1');
  });

  it('returns the runs newest first', async () => {
    mockGet.mockResolvedValue({
      data: {
        timer_runs: [
          run(1, new Date(2026, 10, 24, 9).toISOString()),
          run(3, new Date(2026, 10, 26, 13).toISOString()),
          run(2, new Date(2026, 10, 25, 9).toISOString()),
        ],
      },
    });

    const sessions = await fetchHistoryPanelTimerRuns('token-1');

    expect(sessions.map((session) => session.id)).toEqual(['3', '2', '1']);
  });
});
