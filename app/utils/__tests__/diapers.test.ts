jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('axios', () => ({
  __esModule: true,
  default: { post: jest.fn(), isAxiosError: () => false, defaults: { headers: { common: {} } } },
}));

import axios from 'axios';
import {
  cleanDiaperMetadata,
  createDiaperChange,
  diaperDetailRows,
  diaperHasPee,
  diaperHasPoo,
  formatDiaperSummary,
  formatDiaperTitle,
} from '../diapers';
import { findOverlappingSession, type TimerSession } from '../timerHistory';

const mockPost = axios.post as jest.Mock;

describe('diaper kinds', () => {
  it('knows which kinds have pee and poo', () => {
    expect([diaperHasPee('pee'), diaperHasPee('poo'), diaperHasPee('mixed'), diaperHasPee('dry')]).toEqual([true, false, true, false]);
    expect([diaperHasPoo('pee'), diaperHasPoo('poo'), diaperHasPoo('mixed'), diaperHasPoo('dry')]).toEqual([false, true, true, false]);
  });
});

describe('cleanDiaperMetadata', () => {
  const everything = {
    pee_size: 'big', poo_size: 'little', color: 'green', consistency: 'runny', rash: true, notes: '  after bath ',
  } as const;

  it('keeps only pee details for a pee diaper', () => {
    expect(cleanDiaperMetadata({ kind: 'pee', ...everything })).toEqual({
      kind: 'pee', pee_size: 'big', rash: true, notes: 'after bath',
    });
  });

  it('keeps only poo details for a poo diaper', () => {
    expect(cleanDiaperMetadata({ kind: 'poo', ...everything })).toEqual({
      kind: 'poo', poo_size: 'little', color: 'green', consistency: 'runny', rash: true, notes: 'after bath',
    });
  });

  it('keeps both for mixed', () => {
    expect(cleanDiaperMetadata({ kind: 'mixed', ...everything })).toMatchObject({ pee_size: 'big', poo_size: 'little' });
  });

  it('keeps no sizes for a dry diaper', () => {
    expect(cleanDiaperMetadata({ kind: 'dry', ...everything })).toEqual({ kind: 'dry', rash: true, notes: 'after bath' });
  });

  it('drops an empty note and an unticked rash', () => {
    expect(cleanDiaperMetadata({ kind: 'pee', notes: '   ', rash: false })).toEqual({ kind: 'pee' });
  });
});

describe('diaper labels', () => {
  it('titles by kind', () => {
    expect(formatDiaperTitle({ metadata: { kind: 'mixed' } })).toBe('Mixed');
    expect(formatDiaperTitle({ metadata: {} })).toBe('Diaper');
  });

  it('summarises sizes for a list row', () => {
    expect(formatDiaperSummary({ metadata: { kind: 'mixed', pee_size: 'big', poo_size: 'little' } })).toBe('Big pee · Little poo');
    expect(formatDiaperSummary({ metadata: { kind: 'pee' } })).toBe('');
  });

  it('lists every saved detail', () => {
    const rows = diaperDetailRows({
      metadata: { kind: 'poo', poo_size: 'medium', color: 'yellow', consistency: 'mucusy', rash: true, notes: 'ok' },
    });
    expect(rows).toEqual([
      { label: 'Poo', value: 'Medium' },
      { label: 'Color', value: 'Yellow' },
      { label: 'Consistency', value: 'Mucusy' },
      { label: 'Diaper rash', value: 'Yes' },
      { label: 'Notes', value: 'ok' },
    ]);
  });
});

describe('createDiaperChange', () => {
  beforeEach(() => mockPost.mockReset());

  it('saves a submitted diaper moment with cleaned details', async () => {
    mockPost.mockResolvedValue({ data: { timer_run: { id: 5 } } });

    await createDiaperChange('token-1', {
      start_time: '2026-11-27T23:43:00.000Z',
      metadata: { kind: 'pee', pee_size: 'big', color: 'green' },
    });

    const [url, body, config] = mockPost.mock.calls[0];
    expect(url).toMatch(/\/timer_runs$/);
    expect(body).toEqual({
      start_time: '2026-11-27T23:43:00.000Z',
      run_type: 'diaper',
      submitted: true,
      metadata: { kind: 'pee', pee_size: 'big' },
    });
    expect(JSON.stringify(config.headers)).toContain('token-1');
  });
});

describe('diapers never overlap', () => {
  const nap: TimerSession = {
    id: '1', start_time: '2026-11-27T14:00:00.000Z', end_time: '2026-11-27T16:00:00.000Z', duration_ms: 7_200_000, run_type: 'sleeping',
  };
  const diaper: TimerSession = {
    id: '2', start_time: '2026-11-27T15:00:00.000Z', end_time: '2026-11-27T15:00:00.000Z', duration_ms: 0, run_type: 'diaper', metadata: { kind: 'pee' },
  };

  it('a diaper during a nap is fine', () => {
    const at = new Date(diaper.start_time);
    expect(findOverlappingSession([nap], { start: at, end: at, run_type: 'diaper' })).toBeNull();
  });

  it('a nap over a diaper is fine', () => {
    expect(findOverlappingSession([diaper], { start: new Date(nap.start_time), end: new Date(nap.end_time) })).toBeNull();
  });

  it('other overlaps are still caught', () => {
    const other = { ...nap, id: '3' };
    expect(findOverlappingSession([other], { start: new Date(nap.start_time), end: new Date(nap.end_time) })).toBe(other);
  });
});
