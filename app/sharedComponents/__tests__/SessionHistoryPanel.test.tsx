jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null, MaterialIcons: () => null }));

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

const mockDeleteTimerRun = jest.fn();
const mockRemoveFromCache = jest.fn();
const mockFetchLatest = jest.fn();
jest.mock('@/app/utils/timerHistory', () => ({
  ...jest.requireActual('@/app/utils/timerHistory'),
  fetchLatestTimerSession: (...args: unknown[]) => mockFetchLatest(...args),
  deleteTimerRun: (...args: unknown[]) => mockDeleteTimerRun(...args),
  removeTimerSessionFromCache: (...args: unknown[]) => mockRemoveFromCache(...args),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import { Alert, Text } from 'react-native';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import SessionHistoryPanel, { entryWhen } from '@/app/sharedComponents/SessionHistoryPanel';
import type { TimerSession } from '@/app/utils/timerHistory';

const at = (hours: number, minutes = 0) => new Date(2026, 10, 27, hours, minutes).toISOString();

const nap: TimerSession = {
  id: '11',
  start_time: at(15, 12),
  end_time: at(16, 36),
  duration_ms: 84 * 60000,
  run_type: 'sleeping',
};
const nursing: TimerSession = {
  id: '12',
  start_time: at(12, 13),
  end_time: at(12, 55),
  duration_ms: 42 * 60000,
  run_type: 'nursing_left',
};
const bottle = {
  id: '13',
  start_time: at(11, 13),
  end_time: at(11, 13),
  duration_ms: 0,
  run_type: 'bottle',
  metadata: { amount: 4, unit: 'oz', feeding_type: 'formula' },
} as TimerSession;

const render = (props: Partial<React.ComponentProps<typeof SessionHistoryPanel>> = {}) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <SessionHistoryPanel
        sessions={[nap, nursing, bottle]}
        isLoading={false}
        emptyMessage="No submitted timers yet."
        {...props}
      />
    );
  });
  return tree;
};

const texts = (tree: ReactTestRenderer) =>
  tree.root
    .findAll((node) => node.type === Text)
    .map((node) => [node.props.children].flat().join(''));

const pressable = (tree: ReactTestRenderer, label: string | RegExp) =>
  tree.root.find(
    (node) =>
      typeof node.props.onPress === 'function' &&
      typeof node.props.accessibilityLabel === 'string' &&
      (typeof label === 'string'
        ? node.props.accessibilityLabel === label
        : label.test(node.props.accessibilityLabel))
  );

/** Tap a row and let the sheet's "latest copy" load finish. */
const openRow = async (tree: ReactTestRenderer, label: RegExp) => {
  await act(async () => {
    pressable(tree, label).props.onPress();
  });
};

const sheet = (tree: ReactTestRenderer) =>
  tree.root.findAll((node) => node.props.testID === 'entry-sheet');

beforeEach(async () => {
  jest.clearAllMocks();
  mockFetchLatest.mockImplementation(async (_token: string, session: TimerSession) => session);
  await AsyncStorage.setItem('token', 'token-1');
});

describe('SessionHistoryPanel list', () => {
  it('shows "Loading..." while loading', () => {
    expect(texts(render({ isLoading: true }))).toContain('Loading...');
  });

  it('shows the empty message when there is nothing yet', () => {
    expect(texts(render({ sessions: [] }))).toContain('No submitted timers yet.');
  });

  it('shows one row per entry with what, when and how long', () => {
    const shown = texts(render());
    expect(shown).toEqual(expect.arrayContaining(['Nap', 'Nursing · Left', 'Bottle']));
    expect(shown).toEqual(expect.arrayContaining(['1h 24m', '42 min', '4 oz']));
    expect(shown.some((text) => /^3:12\s?–\s?4:36\s?PM$/.test(text.replace(/ /g, ' ')))).toBe(true);
  });

  it('groups entries under a day heading', () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 10, 27, 20, 0));
    try {
      expect(texts(render())).toContain('Today');
    } finally {
      jest.useRealTimers();
    }
  });

  it('labels each row for screen readers', () => {
    const row = pressable(render(), /^Nap, /);
    expect(row.props.accessibilityLabel).toMatch(/1h 24m$/);
    expect(row.props.accessibilityHint).toBe('Shows all details');
  });
});

describe('SessionHistoryPanel detail sheet', () => {
  it('opens the details sheet when a row is tapped', async () => {
    const tree = render();
    expect(sheet(tree)).toHaveLength(0);

    await openRow(tree, /^Nursing · Left, /);

    expect(sheet(tree).length).toBeGreaterThan(0);
    const shown = texts(tree);
    expect(shown).toEqual(expect.arrayContaining(['Side', 'Left', 'Duration', 'Started', 'Ended', 'Saved']));
  });

  it('closes the sheet with the close button', async () => {
    const tree = render();
    await openRow(tree, /^Nap, /);
    act(() => pressable(tree, 'Close').props.onPress());
    expect(sheet(tree)).toHaveLength(0);
  });

  it('asks before deleting and does nothing on Cancel', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const onSessionDeleted = jest.fn();
    const tree = render({ onSessionDeleted });

    await openRow(tree, /^Nap, /);
    act(() => pressable(tree, 'Delete entry').props.onPress());

    expect(alert).toHaveBeenCalledWith('Delete entry', expect.any(String), expect.any(Array));
    const cancel = alert.mock.calls[0][2]!.find((button) => button.style === 'cancel');
    act(() => cancel?.onPress?.());
    expect(mockDeleteTimerRun).not.toHaveBeenCalled();
    expect(onSessionDeleted).not.toHaveBeenCalled();
  });

  it('deletes the entry on the server and locally, then closes the sheet', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockDeleteTimerRun.mockResolvedValue(undefined);
    mockRemoveFromCache.mockResolvedValue(undefined);
    const onSessionDeleted = jest.fn();
    const tree = render({ onSessionDeleted });

    await openRow(tree, /^Nap, /);
    act(() => pressable(tree, 'Delete entry').props.onPress());
    const confirm = alert.mock.calls[0][2]!.find((button) => button.style === 'destructive');
    await act(async () => {
      confirm?.onPress?.();
    });

    expect(mockDeleteTimerRun).toHaveBeenCalledWith('token-1', 11);
    expect(mockRemoveFromCache).toHaveBeenCalledWith('11');
    expect(onSessionDeleted).toHaveBeenCalledWith('11');
    expect(sheet(tree)).toHaveLength(0);
  });

  it('keeps the sheet open and says so when the delete fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockDeleteTimerRun.mockRejectedValue(new Error('offline'));
    const onSessionDeleted = jest.fn();
    const tree = render({ onSessionDeleted });

    await openRow(tree, /^Nap, /);
    act(() => pressable(tree, 'Delete entry').props.onPress());
    const confirm = alert.mock.calls[0][2]!.find((button) => button.style === 'destructive');
    await act(async () => {
      confirm?.onPress?.();
    });

    expect(onSessionDeleted).not.toHaveBeenCalled();
    expect(alert).toHaveBeenLastCalledWith('Error', expect.stringContaining('Could not delete'));
    expect(sheet(tree).length).toBeGreaterThan(0);
  });
});

describe('entryWhen', () => {
  const plain = (text: string) => text.replace(/[  ]/g, ' ');

  it('writes a shared AM/PM once', () => {
    expect(plain(entryWhen(nap))).toMatch(/^3:12 – 4:36 PM$/);
  });

  it('keeps both AM and PM when a nap crosses noon', () => {
    const crossing = { ...nap, start_time: at(11, 40), end_time: at(12, 20) };
    expect(plain(entryWhen(crossing))).toMatch(/^11:40 AM – 12:20 PM$/);
  });

  it('shows a bottle as a single time', () => {
    expect(plain(entryWhen(bottle))).toMatch(/^11:13 AM$/);
  });
});

describe('SessionHistoryPanel detail sheet loading and edit', () => {
  it('shows a loader until the latest copy arrives, then the details', async () => {
    let resolve!: (session: TimerSession) => void;
    mockFetchLatest.mockImplementation(
      () => new Promise<TimerSession>((done) => { resolve = done; })
    );
    const tree = render();

    await act(async () => {
      pressable(tree, /^Nap, /).props.onPress();
    });
    // Reading the saved login comes first; wait until the fetch has started.
    for (let i = 0; i < 5 && !resolve; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }
    expect(tree.root.findAllByProps({ testID: 'entry-loading' }).length).toBeGreaterThan(0);
    expect(texts(tree)).not.toContain('Duration');

    await act(async () => resolve(nap));
    expect(tree.root.findAllByProps({ testID: 'entry-loading' })).toHaveLength(0);
    expect(texts(tree)).toContain('Duration');
  });

  it('shows the latest copy from the server, not the one in the list', async () => {
    mockFetchLatest.mockResolvedValue({ ...nap, end_time: at(17, 0), duration_ms: 108 * 60000 });
    const tree = render();

    await openRow(tree, /^Nap, /);

    expect(texts(tree)).toContain('1h 48m');
    expect(mockFetchLatest).toHaveBeenCalledWith('token-1', nap);
  });

  it('says so when the entry no longer exists', async () => {
    mockFetchLatest.mockResolvedValue(null);
    const tree = render();

    await openRow(tree, /^Nap, /);

    expect(texts(tree)).toContain('This entry was deleted or changed somewhere else.');
    expect(tree.root.findAll((node) => node.props.accessibilityLabel === 'Delete entry')).toHaveLength(0);
  });

  it('falls back to the copy it has when loading fails', async () => {
    mockFetchLatest.mockRejectedValue(new Error('offline'));
    const tree = render();

    await openRow(tree, /^Nap, /);

    expect(texts(tree)).toContain('Duration');
  });

  it('has no Edit button unless the screen allows editing', async () => {
    const tree = render();
    await openRow(tree, /^Nap, /);
    expect(tree.root.findAll((node) => node.props.accessibilityLabel === 'Edit entry')).toHaveLength(0);
  });

  it('Edit closes the sheet and hands over the latest copy', async () => {
    const fresh = { ...nap, end_time: at(17, 0) };
    mockFetchLatest.mockResolvedValue(fresh);
    const onEditSession = jest.fn();
    const tree = render({ onEditSession });

    await openRow(tree, /^Nap, /);
    act(() => pressable(tree, 'Edit entry').props.onPress());

    expect(onEditSession).toHaveBeenCalledWith(fresh);
    expect(sheet(tree)).toHaveLength(0);
  });
});
