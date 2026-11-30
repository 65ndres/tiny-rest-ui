jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null, MaterialIcons: () => null, MaterialCommunityIcons: () => null }));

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
  fetchUserProfile: jest.fn().mockResolvedValue({ day_start_minutes: 570, day_end_minutes: 1320 }),
}));

const mockFetchRange = jest.fn();
const mockFetchLatest = jest.fn();
jest.mock('@/app/utils/timerHistory', () => ({
  ...jest.requireActual('@/app/utils/timerHistory'),
  fetchTimerRunsInRange: (...args: unknown[]) => mockFetchRange(...args),
  fetchLatestTimerSession: (...args: unknown[]) => mockFetchLatest(...args),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import NapTimelineScreen from '@/app/screens/NapTimelineScreen';
import type { TimerSession } from '@/app/utils/timerHistory';

const nap: TimerSession = {
  id: '1964',
  start_time: new Date(2026, 10, 27, 17, 40).toISOString(),
  end_time: new Date(2026, 10, 27, 17, 59).toISOString(),
  duration_ms: 19 * 60000,
  run_type: 'sleeping',
};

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
    tree = renderer.create(<NapTimelineScreen />);
  });
  await flush();
  return tree;
};

const banner = (tree: ReactTestRenderer) =>
  tree.root.find(
    (node) =>
      node.props.accessibilityHint === 'Shows all details' && typeof node.props.onPress === 'function'
  );

const byLabel = (tree: ReactTestRenderer, label: string) =>
  tree.root.find(
    (node) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function'
  );

const sheets = (tree: ReactTestRenderer) =>
  tree.root.findAll((node) => node.props.testID === 'entry-sheet');

beforeEach(async () => {
  jest.clearAllMocks();
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  jest.setSystemTime(new Date(2026, 10, 27, 20, 0));
  await AsyncStorage.setItem('token', 'token-1');
  mockFetchRange.mockResolvedValue([nap]);
  mockFetchLatest.mockImplementation(async (_token: string, session: TimerSession) => session);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('Timeline banner', () => {
  it('opens the details sheet instead of going straight to editing', async () => {
    const tree = await render();
    expect(sheets(tree)).toHaveLength(0);

    await act(async () => {
      banner(tree).props.onPress();
    });
    await flush();

    expect(sheets(tree).length).toBeGreaterThan(0);
    expect(mockFetchLatest).toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('Edit in the sheet opens the edit screen with that entry', async () => {
    const tree = await render();
    await act(async () => {
      banner(tree).props.onPress();
    });
    await flush();
    const shownId = mockFetchLatest.mock.calls[0][1].id;

    act(() => byLabel(tree, 'Edit entry').props.onPress());

    expect(mockNavigate).toHaveBeenCalledWith(
      'EditTimelineEntry',
      expect.objectContaining({ session: expect.objectContaining({ id: shownId }) })
    );
    expect(sheets(tree)).toHaveLength(0);
  });

  it('the sheet closes with its close button', async () => {
    const tree = await render();
    await act(async () => {
      banner(tree).props.onPress();
    });
    await flush();

    act(() => byLabel(tree, 'Close').props.onPress());

    expect(sheets(tree)).toHaveLength(0);
  });
});

describe('Timeline diaper changes', () => {
  const diaper: TimerSession = {
    id: '3001',
    start_time: new Date(2026, 10, 27, 15, 0).toISOString(),
    end_time: new Date(2026, 10, 27, 15, 0).toISOString(),
    duration_ms: 0,
    run_type: 'diaper',
    metadata: { kind: 'mixed' },
  };

  it('are not shown, listed in the legend or picked for the banner', async () => {
    mockFetchRange.mockResolvedValue([nap, diaper]);
    const tree = await render();
    const labels = tree.root
      .findAll((node) => typeof node.props.children === 'string')
      .map((node) => node.props.children);
    expect(labels).not.toContain('Diaper');
    expect(banner(tree).props.accessibilityLabel).toMatch(/napped/);
  });
});
