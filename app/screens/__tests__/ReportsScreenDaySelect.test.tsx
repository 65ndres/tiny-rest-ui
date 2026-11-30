jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('react-native-svg', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: View, Circle: View };
});

jest.mock('@react-navigation/native', () => {
  const { useEffect } = require('react');
  return {
    useNavigation: () => ({ navigate: jest.fn() }),
    useFocusEffect: (effect: () => void) => {
      useEffect(() => {
        effect();
      }, [effect]);
    },
  };
});

jest.mock('@/app/context/AuthContext', () => ({
  useAuth: () => ({ user: { subscription_type: 'pro' } }),
}));

jest.mock('@/app/sharedComponents/ScreenComponent', () => {
  const { View } = require('react-native');
  return ({ children }: { children: React.ReactNode }) => <View>{children}</View>;
});

jest.mock('@/app/utils/userProfile', () => ({
  fetchUserProfile: jest.fn().mockResolvedValue({ day_start_minutes: 390, day_end_minutes: 1260 }),
}));

const mockFetchRange = jest.fn();
jest.mock('@/app/utils/timerHistory', () => ({
  ...jest.requireActual('@/app/utils/timerHistory'),
  fetchTimerRunsInRange: (...args: unknown[]) => mockFetchRange(...args),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import { Text } from 'react-native';
import renderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import ReportsScreen, { reportNote } from '@/app/screens/ReportsScreen';
import type { TimerSession } from '@/app/utils/timerHistory';

// Monday Nov 30 2026, 8 PM; the 1W range is Tue Nov 24 – Mon Nov 30.
const NOW = new Date(2026, 10, 30, 20, 0);
const at = (day: number, hours: number, minutes = 0) => new Date(2026, 10, day, hours, minutes);
const sleep = (id: string, start: Date, end: Date): TimerSession => ({
  id,
  start_time: start.toISOString(),
  end_time: end.toISOString(),
  duration_ms: end.getTime() - start.getTime(),
  run_type: 'sleeping',
});

const sessions = [
  // Thu Nov 26: two naps (1h + 30m) and a 10h night.
  sleep('1', at(26, 10), at(26, 11)),
  sleep('2', at(26, 14), at(26, 14, 30)),
  sleep('3', at(26, 21), at(27, 7)),
  // Fri Nov 27: one 2h nap, no night.
  sleep('4', at(27, 13), at(27, 15)),
];

const flush = async () => {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

const render = async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<ReportsScreen />);
  });
  await flush();
  return tree;
};

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => n.type === Text).map((n) => [n.props.children].flat().join(''));

/** Exactly one match, stopping at the first match down each branch (like find()). */
const findOne = (tree: ReactTestRenderer, predicate: (node: ReactTestInstance) => boolean) => {
  const found = tree.root.findAll(predicate, { deep: false });
  expect(found).toHaveLength(1);
  return found[0];
};

const dayColumn = (tree: ReactTestRenderer, label: RegExp) =>
  findOne(
    tree,
    (n) =>
      typeof n.props.onPress === 'function' &&
      n.props.accessibilityRole === 'button' &&
      typeof n.props.accessibilityLabel === 'string' &&
      label.test(n.props.accessibilityLabel)
  );

const rangeButton = (tree: ReactTestRenderer, label: string) =>
  findOne(
    tree,
    (n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function'
  );

const press = async (node: ReactTestInstance) => {
  await act(async () => {
    node.props.onPress();
  });
};

beforeEach(async () => {
  jest.clearAllMocks();
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  jest.setSystemTime(NOW);
  await AsyncStorage.setItem('token', 'token-1');
  mockFetchRange.mockResolvedValue(sessions);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('Reports: tapping a day', () => {
  it('shows the averages until a day is tapped', async () => {
    const tree = await render();
    expect(texts(tree)).toEqual(expect.arrayContaining(['Nap avg', 'Night avg', 'Daily total avg']));
    // (1h30m + 2h) / 2 tracked days = 1h 45min of naps; 10h / 2 = 5h of night.
    expect(texts(tree)).toEqual(expect.arrayContaining(['1h 45min', '5h']));
  });

  it("switches the top to that day's own nap and night totals, same layout as the averages", async () => {
    const tree = await render();
    await press(dayColumn(tree, /Thursday/));

    const shown = texts(tree);
    expect(shown).toEqual(expect.arrayContaining(['Nap', 'Night', 'Total sleep']));
    expect(shown).toEqual(expect.arrayContaining(['1h 30min', '10h', '11h 30min']));
    expect(shown.some((t) => /Thursday, Nov 26/.test(t))).toBe(true);
    expect(dayColumn(tree, /Thursday/).props.accessibilityState).toEqual({ selected: true });
    // No extra lines appear, so the chart below doesn't jump when a day is tapped.
    expect(shown.filter((t) => /naps?$/.test(t))).toHaveLength(0);
  });

  it('tapping another day switches to it', async () => {
    const tree = await render();
    await press(dayColumn(tree, /Thursday/));
    await press(dayColumn(tree, /Friday/));

    const shown = texts(tree);
    expect(shown).toEqual(expect.arrayContaining(['2h', '0min']));
    expect(shown.some((t) => /Friday, Nov 27/.test(t))).toBe(true);
  });

  it('tapping the same day again goes back to the averages', async () => {
    const tree = await render();
    await press(dayColumn(tree, /Thursday/));
    await press(dayColumn(tree, /Thursday/));

    expect(texts(tree)).toEqual(expect.arrayContaining(['Nap avg', 'Night avg', 'Daily total avg']));
    expect(dayColumn(tree, /Thursday/).props.accessibilityState).toEqual({ selected: false });
  });

  it('a day with nothing logged shows zero and says so', async () => {
    const tree = await render();
    await press(dayColumn(tree, /Tuesday/));
    expect(texts(tree)).toContain('Nothing logged on this day.');
  });

  it('changing the range clears the picked day', async () => {
    const tree = await render();
    await press(dayColumn(tree, /Thursday/));
    const twoWeeks = rangeButton(tree, 'Last 14 days');
    await press(twoWeeks);
    await flush();
    expect(texts(tree)).toContain('Nap avg');
  });

  it('days are not tappable on 3M, where each bar is a week', async () => {
    const tree = await render();
    const threeMonths = rangeButton(tree, 'Last 90 days');
    await press(threeMonths);
    await flush();
    const columns = tree.root.findAll(
      (n) => n.props.accessibilityHint === 'Shows this day only' && typeof n.props.onPress === 'function'
    );
    expect(columns).toHaveLength(0);
  });
});

describe('reportNote', () => {
  it('hints that a day can be tapped on day ranges', () => {
    expect(reportNote({ trackedDays: 2, isDaySelected: false, canSelectDay: true })).toBe(
      '2 tracked days. Tap a day to see it.'
    );
    expect(reportNote({ trackedDays: 1, isDaySelected: false, canSelectDay: true })).toBe(
      '1 tracked day. Tap a day to see it.'
    );
    expect(reportNote({ trackedDays: 2, isDaySelected: false, canSelectDay: false })).toBe(
      'Averaged over 2 tracked days.'
    );
  });

  it('tells how to get back to the averages while a day is picked', () => {
    expect(reportNote({ trackedDays: 1, isDaySelected: true, canSelectDay: true })).toBe(
      'Tap the day again for averages.'
    );
    expect(reportNote({ trackedDays: 0, isDaySelected: true, canSelectDay: true })).toBe(
      'Nothing logged on this day.'
    );
  });
});
