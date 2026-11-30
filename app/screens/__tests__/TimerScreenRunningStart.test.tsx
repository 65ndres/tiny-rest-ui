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

jest.mock('@/app/sharedComponents/ScreenScrollLayout', () => {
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
import TimerScreen from '@/app/screens/TimerScreen';
import TimerElapsedDisplay from '@/app/sharedComponents/TimerElapsedDisplay';
import type { TimerSession } from '@/app/utils/timerHistory';

// Today, 7:00 PM; the nap has been running since 6:15 PM.
const NOW = new Date(2026, 10, 27, 19, 0, 0);
const at = (hours: number, minutes: number) => new Date(2026, 10, 27, hours, minutes, 0);
const RUN_START = at(18, 15);

const runningNap = {
  id: 1965,
  start_time: RUN_START.toISOString(),
  end_time: null,
  duration: null,
  submitted: false,
  active: true,
  paused: false,
  run_type: 'sleeping',
};

const savedNap: TimerSession = {
  id: '1964',
  start_time: at(17, 40).toISOString(),
  end_time: at(17, 59).toISOString(),
  duration_ms: 19 * 60000,
  run_type: 'sleeping',
};

/** Let pending promises (token read, fetches, server calls) settle. */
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
    tree = renderer.create(<TimerScreen />);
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

const startLabel = (tree: ReactTestRenderer) =>
  startRow(tree).findAll(
    (node) => typeof node.props.children === 'string' && /\d:\d\d/.test(node.props.children)
  )[0]?.props.children as string | undefined;

beforeEach(async () => {
  jest.clearAllMocks();
  mockWidget.getStoredPausedElapsedForRun.mockReturnValue(null);
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  jest.setSystemTime(NOW);
  await AsyncStorage.setItem('token', 'token-1');
  mockFetchActiveTimerRun.mockResolvedValue(runningNap);
  mockFetchHistory.mockResolvedValue([savedNap]);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('Add sleep: editing the start of a running timer', () => {
  it('shows the running timer with its start row enabled', async () => {
    const tree = await render();
    expect(elapsedMs(tree)).toBe(45 * 60000);
    expect(startRow(tree).props.disabled).toBeFalsy();
  });

  it('keeps "Ended at" locked while it runs', async () => {
    const tree = await render();
    const endRow = tree.root.find(
      (node) => node.props.accessibilityLabel === 'Select end time' && node.props.disabled !== undefined
    );
    expect(endRow.props.disabled).toBe(true);
  });

  it('moves the start, updates the clock and saves it on the server', async () => {
    const newStart = at(18, 13);
    mockUpdateRunningTimerStart.mockResolvedValue({ ...runningNap, start_time: newStart.toISOString() });
    const tree = await render();

    await pickStart(tree, newStart);

    expect(mockUpdateRunningTimerStart).toHaveBeenCalledWith('token-1', 1965, newStart.toISOString());
    expect(elapsedMs(tree)).toBe(47 * 60000);
    expect(startLabel(tree)).toMatch(/6:13/);
    expect(mockWidget.syncWidgetActiveTimer).toHaveBeenLastCalledWith(
      expect.objectContaining({ start_time: newStart.toISOString() })
    );
  });

  it('can move the start later too', async () => {
    const newStart = at(18, 40);
    mockUpdateRunningTimerStart.mockResolvedValue({ ...runningNap, start_time: newStart.toISOString() });
    const tree = await render();

    await pickStart(tree, newStart);

    expect(elapsedMs(tree)).toBe(20 * 60000);
  });

  it('keeps counting from the new start afterwards', async () => {
    const newStart = at(18, 13);
    mockUpdateRunningTimerStart.mockResolvedValue({ ...runningNap, start_time: newStart.toISOString() });
    const tree = await render();
    await pickStart(tree, newStart);

    await act(async () => {
      jest.advanceTimersByTime(3000);
    });

    expect(elapsedMs(tree)).toBe(47 * 60000 + 3000);
  });

  it('blocks a start that runs over a saved nap, without calling the server', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const tree = await render();

    await pickStart(tree, at(17, 13));

    expect(alert).toHaveBeenCalledWith('Error', expect.stringMatching(/^This overlaps a sleep from /));
    expect(mockUpdateRunningTimerStart).not.toHaveBeenCalled();
    expect(elapsedMs(tree)).toBe(45 * 60000);
    expect(startLabel(tree)).toMatch(/6:15/);
  });

  it('blocks a start in the future', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const tree = await render();

    await pickStart(tree, at(19, 30));

    expect(alert).toHaveBeenCalledWith('Error', 'Start time cannot be in the future.');
    expect(mockUpdateRunningTimerStart).not.toHaveBeenCalled();
  });

  it('puts the old start back when the server refuses', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockUpdateRunningTimerStart.mockRejectedValue(new Error('offline'));
    const tree = await render();

    await pickStart(tree, at(18, 5));

    expect(alert).toHaveBeenCalledWith('Error', 'Could not change the start time. Please try again.');
    expect(elapsedMs(tree)).toBe(45 * 60000);
    expect(startLabel(tree)).toMatch(/6:15/);
  });
});
