jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
  MaterialIcons: () => null,
  MaterialCommunityIcons: () => null,
}));

jest.mock('react-native-svg', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: View, Circle: View };
});

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => {
  const { useEffect } = require('react');
  return {
    useNavigation: () => ({ navigate: mockNavigate }),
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

// The real drawer animates through a portal; render its children inline.
jest.mock('@/components/ui/drawer', () => {
  const { View } = require('react-native');
  return {
    Drawer: ({ isOpen, children }: { isOpen: boolean; children: React.ReactNode }) =>
      isOpen ? <View testID="entry-sheet">{children}</View> : null,
    DrawerBackdrop: () => null,
    DrawerContent: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
  };
});

jest.mock('@/app/utils/userProfile', () => ({
  fetchUserProfile: jest.fn().mockResolvedValue({ day_start_minutes: 390, day_end_minutes: 1260 }),
}));

const mockFetchRange = jest.fn();
const mockFetchLatest = jest.fn();
const mockDelete = jest.fn();
jest.mock('@/app/utils/timerHistory', () => ({
  ...jest.requireActual('@/app/utils/timerHistory'),
  fetchTimerRunsInRange: (...args: unknown[]) => mockFetchRange(...args),
  fetchLatestTimerSession: (...args: unknown[]) => mockFetchLatest(...args),
  deleteTimerRun: (...args: unknown[]) => mockDelete(...args),
  removeTimerSessionFromCache: jest.fn().mockResolvedValue(undefined),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import { Alert, Text } from 'react-native';
import renderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import ReportsScreen from '@/app/screens/ReportsScreen';
import type { TimerSession } from '@/app/utils/timerHistory';

const NOW = new Date(2026, 10, 30, 20, 0);
const at = (day: number, hours: number, minutes = 0) => new Date(2026, 10, day, hours, minutes);
const entry = (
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

const night = entry('11', 'sleeping', at(28, 21), at(29, 6));
const nap = entry('12', 'sleeping', at(29, 13), at(29, 14, 30));
const pee = entry('13', 'diaper', at(30, 9), at(30, 9), { kind: 'pee' });
const nursing = entry('14', 'nursing_left', at(30, 7), at(30, 7, 20));
const all = [night, nap, pee, nursing];

const flush = async () => {
  for (let i = 0; i < 8; i += 1) {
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

const findOne = (tree: ReactTestRenderer, predicate: (node: ReactTestInstance) => boolean) => {
  const found = tree.root.findAll(predicate, { deep: false });
  expect(found).toHaveLength(1);
  return found[0];
};

const byLabel = (tree: ReactTestRenderer, label: string | RegExp) =>
  findOne(
    tree,
    (n) =>
      typeof n.props.onPress === 'function' &&
      typeof n.props.accessibilityLabel === 'string' &&
      (typeof label === 'string' ? n.props.accessibilityLabel === label : label.test(n.props.accessibilityLabel))
  );

const allTab = (tree: ReactTestRenderer) =>
  findOne(tree, (n) => n.props.accessibilityLabel === 'All' && typeof n.props.onPress === 'function');

const openAll = async (tree: ReactTestRenderer) => {
  await act(async () => {
    allTab(tree).props.onPress();
  });
  await flush();
};

const rows = (tree: ReactTestRenderer) =>
  tree.root
    .findAll((n) => n.props.accessibilityHint === 'Shows all details' && typeof n.props.onPress === 'function', {
      deep: false,
    })
    .map((n) => n.props.accessibilityLabel as string);

beforeEach(async () => {
  jest.clearAllMocks();
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  jest.setSystemTime(NOW);
  await AsyncStorage.setItem('token', 'token-1');
  mockFetchRange.mockResolvedValue(all);
  mockFetchLatest.mockImplementation(async (_token: string, session: TimerSession) => session);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('Reports: All tab', () => {
  it('is a third tab next to Sleep and Feeding', async () => {
    const tree = await render();
    expect(texts(tree)).toEqual(expect.arrayContaining(['Sleep', 'Feeding', 'All']));
  });

  it('loads the last 30 days of entries when opened', async () => {
    const tree = await render();
    mockFetchRange.mockClear();
    await openAll(tree);

    expect(mockFetchRange).toHaveBeenCalledTimes(1);
    const [, from, to] = mockFetchRange.mock.calls[0];
    const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
    expect(days).toBeGreaterThanOrEqual(29);
    expect(days).toBeLessThanOrEqual(31);
  });

  it('lists every kind of entry, newest first, with clear titles', async () => {
    const tree = await render();
    await openAll(tree);

    const labels = rows(tree);
    expect(labels.map((label) => label.split(',')[0])).toEqual([
      'Diaper · Pee',
      'Nursing · Left',
      'Nap',
      'Night sleep',
    ]);
    expect(texts(tree)).toContain('4 entries in the last 30 days.');
  });

  it('puts the list in a scroll view and hides the ranges and charts', async () => {
    const tree = await render();
    await openAll(tree);

    expect(tree.root.findAllByProps({ testID: 'all-entries' }).length).toBeGreaterThan(0);
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Last 7 days')).toHaveLength(0);
    expect(texts(tree)).not.toContain('Daily total avg');
  });

  it('says so when nothing was logged', async () => {
    const tree = await render();
    mockFetchRange.mockResolvedValue([]);
    await openAll(tree);
    expect(texts(tree)).toContain('Nothing logged in the last 30 days.');
  });

  it('says so when loading fails', async () => {
    const tree = await render();
    mockFetchRange.mockRejectedValue(new Error('offline'));
    await openAll(tree);
    expect(texts(tree)).toContain('Could not load your entries. Please try again.');
  });

  it('opens the details sheet for a row', async () => {
    const tree = await render();
    await openAll(tree);

    await act(async () => {
      byLabel(tree, /^Nap, /).props.onPress();
    });
    await flush();
    expect(tree.root.findAllByProps({ testID: 'entry-sheet' }).length).toBeGreaterThan(0);
  });

  it('Edit opens the edit screen and comes back to Reports', async () => {
    const tree = await render();
    await openAll(tree);
    await act(async () => {
      byLabel(tree, /^Nap, /).props.onPress();
    });
    await flush();

    act(() => byLabel(tree, 'Edit entry').props.onPress());
    expect(mockNavigate).toHaveBeenCalledWith(
      'EditTimelineEntry',
      expect.objectContaining({ session: expect.objectContaining({ id: '12' }), returnTo: 'Reports' })
    );
  });

  it('a deleted entry leaves the list', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockDelete.mockResolvedValue(undefined);
    const tree = await render();
    await openAll(tree);
    await act(async () => {
      byLabel(tree, /^Nap, /).props.onPress();
    });
    await flush();

    act(() => byLabel(tree, 'Delete entry').props.onPress());
    const confirm = alert.mock.calls[0][2]!.find((button) => button.style === 'destructive');
    await act(async () => {
      confirm?.onPress?.();
    });
    await flush();

    expect(mockDelete).toHaveBeenCalledWith('token-1', 12);
    expect(rows(tree).some((label) => label.startsWith('Nap,'))).toBe(false);
    expect(texts(tree)).toContain('3 entries in the last 30 days.');
  });

  it('going back to Sleep shows the charts again', async () => {
    const tree = await render();
    await openAll(tree);
    await act(async () => {
      findOne(tree, (n) => n.props.accessibilityLabel === 'Sleep' && typeof n.props.onPress === 'function').props.onPress();
    });
    await flush();
    expect(texts(tree)).toContain('Daily total avg');
  });
});
