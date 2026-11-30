jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null, MaterialIcons: () => null }));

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

jest.mock('@/app/sharedComponents/ScreenComponent', () => {
  const { View } = require('react-native');
  return ({ children }: { children: React.ReactNode }) => <View>{children}</View>;
});

// Render every pager page inline (no layout pass in tests).
jest.mock('@/app/sharedComponents/SlidePager', () => {
  const { View } = require('react-native');
  return ({ pages }: { pages: { key: string; content: React.ReactNode }[] }) => (
    <View>
      {pages.map((page) => (
        <View key={page.key}>{page.content}</View>
      ))}
    </View>
  );
});

// The picker becomes a plain view; tests call its onChange with a picked date.
jest.mock('@/app/sharedComponents/TimerDateTimePickerDrawer', () => {
  const { View } = require('react-native');
  return (props: { isOpen: boolean; title: string }) =>
    props.isOpen ? <View testID={`picker:${props.title}`} {...props} /> : null;
});

const mockWidget: Record<string, jest.Mock> = {
  clearWidgetTimerAndRefresh: jest.fn(),
  getStoredPausedElapsedForRun: jest.fn(() => null),
  refreshWidgetState: jest.fn(),
  syncLocalTimerToWidget: jest.fn(),
  syncWidgetActiveTimer: jest.fn(),
};
// Wrapped so the mock is read when called, not when the module loads.
jest.mock('@/app/utils/widgetStorage', () => ({
  clearWidgetTimerAndRefresh: (...args: unknown[]) => mockWidget.clearWidgetTimerAndRefresh(...args),
  getStoredPausedElapsedForRun: (...args: unknown[]) => mockWidget.getStoredPausedElapsedForRun(...args),
  refreshWidgetState: (...args: unknown[]) => mockWidget.refreshWidgetState(...args),
  syncLocalTimerToWidget: (...args: unknown[]) => mockWidget.syncLocalTimerToWidget(...args),
  syncWidgetActiveTimer: (...args: unknown[]) => mockWidget.syncWidgetActiveTimer(...args),
}));

const mockFetchActiveTimerRun = jest.fn();
const mockFetchHistory = jest.fn();
const mockUpdateRunningTimerStart = jest.fn();
jest.mock('@/app/utils/timerHistory', () => ({
  ...jest.requireActual('@/app/utils/timerHistory'),
  fetchActiveTimerRun: (...args: unknown[]) => mockFetchActiveTimerRun(...args),
  fetchHistoryPanelTimerRuns: (...args: unknown[]) => mockFetchHistory(...args),
  updateRunningTimerStart: (...args: unknown[]) => mockUpdateRunningTimerStart(...args),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import { Alert } from 'react-native';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import AddFeedingScreen from '@/app/screens/AddFeedingScreen';
import TimerElapsedDisplay from '@/app/sharedComponents/TimerElapsedDisplay';
import type { TimerSession } from '@/app/utils/timerHistory';

// Today, 7:00 PM; nursing on the right since 6:40 PM.
const NOW = new Date(2026, 10, 27, 19, 0, 0);
const at = (hours: number, minutes: number) => new Date(2026, 10, 27, hours, minutes, 0);

const runningNursing = {
  id: 2001,
  start_time: at(18, 40).toISOString(),
  end_time: null,
  duration: null,
  submitted: false,
  active: true,
  paused: false,
  run_type: 'nursing_right',
};

const savedNursing: TimerSession = {
  id: '2000',
  start_time: at(17, 0).toISOString(),
  end_time: at(17, 20).toISOString(),
  duration_ms: 20 * 60000,
  run_type: 'nursing_left',
};

const flush = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

const render = async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<AddFeedingScreen />);
  });
  await flush();
  return tree;
};

const elapsedMs = (tree: ReactTestRenderer) =>
  tree.root.findByType(TimerElapsedDisplay).props.elapsedMs as number;

const startRow = (tree: ReactTestRenderer) =>
  tree.root.find(
    (node) =>
      node.props.accessibilityLabel === 'Select start time' &&
      typeof node.props.onPress === 'function'
  );

const pickStart = async (tree: ReactTestRenderer, picked: Date) => {
  act(() => startRow(tree).props.onPress());
  const picker = tree.root.findByProps({ testID: 'picker:Start time' });
  await act(async () => {
    picker.props.onChange(picked);
  });
  await flush();
};

const checkedSide = (tree: ReactTestRenderer) =>
  tree.root.find(
    (node) =>
      node.props.accessibilityRole === 'radio' &&
      typeof node.props.onPress === 'function' &&
      node.props.accessibilityState?.checked
  ).props.accessibilityLabel as string;

beforeEach(async () => {
  jest.clearAllMocks();
  mockWidget.getStoredPausedElapsedForRun.mockReturnValue(null);
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  jest.setSystemTime(NOW);
  await AsyncStorage.setItem('token', 'token-1');
  mockFetchActiveTimerRun.mockResolvedValue(runningNursing);
  mockFetchHistory.mockResolvedValue([savedNursing]);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('Add feeding: editing the start of a running nursing timer', () => {
  it('shows the running timer with its start row enabled and the side locked', async () => {
    const tree = await render();
    expect(elapsedMs(tree)).toBe(20 * 60000);
    expect(startRow(tree).props.disabled).toBeFalsy();
    expect(checkedSide(tree)).toMatch(/^Right/);
    const radios = tree.root.findAll(
      (node) => node.props.accessibilityRole === 'radio' && typeof node.props.onPress === 'function'
    );
    radios.forEach((radio) => expect(radio.props.disabled).toBe(true));
  });

  it('moves the start, updates the clock, saves it and keeps the side', async () => {
    const newStart = at(18, 30);
    mockUpdateRunningTimerStart.mockResolvedValue({ ...runningNursing, start_time: newStart.toISOString() });
    const tree = await render();

    await pickStart(tree, newStart);

    expect(mockUpdateRunningTimerStart).toHaveBeenCalledWith('token-1', 2001, newStart.toISOString());
    expect(elapsedMs(tree)).toBe(30 * 60000);
    expect(checkedSide(tree)).toMatch(/^Right/);
    expect(mockWidget.syncWidgetActiveTimer).toHaveBeenLastCalledWith(
      expect.objectContaining({ start_time: newStart.toISOString(), run_type: 'nursing_right' })
    );
  });

  it('blocks a start that runs over a saved feeding', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const tree = await render();

    await pickStart(tree, at(17, 10));

    expect(alert).toHaveBeenCalledWith('Error', expect.stringMatching(/^This overlaps a nursing session/));
    expect(mockUpdateRunningTimerStart).not.toHaveBeenCalled();
    expect(elapsedMs(tree)).toBe(20 * 60000);
  });

  it('blocks a start that runs over a saved nap too (a baby cannot feed while asleep)', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const savedNap: TimerSession = {
      id: '1999',
      start_time: at(18, 0).toISOString(),
      end_time: at(18, 30).toISOString(),
      duration_ms: 30 * 60000,
      run_type: 'sleeping',
    };
    mockFetchHistory.mockResolvedValue([savedNursing, savedNap]);
    const tree = await render();

    await pickStart(tree, at(18, 10));

    expect(alert).toHaveBeenCalledWith('Error', expect.stringMatching(/^This overlaps a sleep from /));
    expect(mockUpdateRunningTimerStart).not.toHaveBeenCalled();
    expect(elapsedMs(tree)).toBe(20 * 60000);
  });

  it('still lists only feedings in its history', async () => {
    const savedNap: TimerSession = {
      id: '1999',
      start_time: at(18, 0).toISOString(),
      end_time: at(18, 30).toISOString(),
      duration_ms: 30 * 60000,
      run_type: 'sleeping',
    };
    mockFetchHistory.mockResolvedValue([savedNursing, savedNap]);
    const tree = await render();

    const rows = tree.root.findAll(
      (node) =>
        typeof node.props.accessibilityLabel === 'string' &&
        node.props.accessibilityHint === 'Shows all details'
    );
    const labels = [...new Set(rows.map((row) => row.props.accessibilityLabel as string))];
    expect(labels).toHaveLength(1);
    expect(labels[0]).toMatch(/^Nursing · Left, /);
  });

  it('blocks a start in the future', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const tree = await render();

    await pickStart(tree, at(19, 20));

    expect(alert).toHaveBeenCalledWith('Error', 'Start time cannot be in the future.');
    expect(mockUpdateRunningTimerStart).not.toHaveBeenCalled();
  });

  it('puts the old start back when the server refuses', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockUpdateRunningTimerStart.mockRejectedValue(new Error('offline'));
    const tree = await render();

    await pickStart(tree, at(18, 30));

    expect(alert).toHaveBeenCalledWith('Error', 'Could not change the start time. Please try again.');
    expect(elapsedMs(tree)).toBe(20 * 60000);
  });
});
