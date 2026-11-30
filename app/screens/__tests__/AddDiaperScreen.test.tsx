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

// Remembers the pager's props so tests can check fill mode and report its space.
let mockPagerProps: { fill?: boolean; onPageSpaceChange?: (height: number) => void } = {};
jest.mock('@/app/sharedComponents/SlidePager', () => {
  const { View } = require('react-native');
  return (props: {
    pages: { key: string; content: React.ReactNode }[];
    fill?: boolean;
    onPageSpaceChange?: (height: number) => void;
  }) => {
    mockPagerProps = props;
    return (
      <View>
        {props.pages.map((page) => (
          <View key={page.key}>{page.content}</View>
        ))}
      </View>
    );
  };
});

jest.mock('@/app/sharedComponents/TimerDateTimePickerDrawer', () => {
  const { View } = require('react-native');
  return (props: { isOpen: boolean; title: string }) =>
    props.isOpen ? <View testID={`picker:${props.title}`} {...props} /> : null;
});

const mockCreateDiaperChange = jest.fn();
jest.mock('@/app/utils/diapers', () => ({
  ...jest.requireActual('@/app/utils/diapers'),
  createDiaperChange: (...args: unknown[]) => mockCreateDiaperChange(...args),
}));

const mockFetchHistory = jest.fn();
jest.mock('@/app/utils/timerHistory', () => ({
  ...jest.requireActual('@/app/utils/timerHistory'),
  fetchHistoryPanelTimerRuns: (...args: unknown[]) => mockFetchHistory(...args),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import { Alert } from 'react-native';
import renderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import AddDiaperScreen, { diaperCardMinHeight } from '@/app/screens/AddDiaperScreen';
import type { TimerSession } from '@/app/utils/timerHistory';

const NOW = new Date(2026, 10, 27, 18, 45);

const savedPee: TimerSession = {
  id: '77',
  start_time: new Date(2026, 10, 27, 15, 0).toISOString(),
  end_time: new Date(2026, 10, 27, 15, 0).toISOString(),
  duration_ms: 0,
  run_type: 'diaper',
  metadata: { kind: 'pee', pee_size: 'big' },
};

const flush = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

/**
 * The screen also lays out an invisible Mixed copy of the form, only to
 * measure it; these find nodes in the real form and skip that copy.
 */
const probeNodes = (tree: ReactTestRenderer) =>
  new Set(
    tree.root.findAllByProps({ testID: 'diaper-height-probe' }).flatMap((probe) => probe.findAll(() => true))
  );
const findAllReal = (tree: ReactTestRenderer, predicate: (node: ReactTestInstance) => boolean) => {
  const hidden = probeNodes(tree);
  return tree.root.findAll(predicate).filter((node) => !hidden.has(node));
};
const findReal = (tree: ReactTestRenderer, predicate: (node: ReactTestInstance) => boolean) => {
  // Like find(): stop at the first match down each branch.
  const hidden = probeNodes(tree);
  const found = tree.root.findAll(predicate, { deep: false }).filter((node) => !hidden.has(node));
  if (found.length !== 1) throw new Error(`Expected 1 node, found ${found.length}`);
  return found[0];
};

const render = async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<AddDiaperScreen />);
  });
  await flush();
  return tree;
};

const press = async (tree: ReactTestRenderer, label: string) => {
  const node = findReal(
    tree,
    (n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function'
  );
  await act(async () => {
    node.props.onPress();
  });
  await flush();
};

const save = async (tree: ReactTestRenderer) => {
  const button = findReal(tree, (n) => n.props.label === 'Save' && n.props.onPress);
  await act(async () => {
    button.props.onPress();
  });
  await flush();
};

beforeEach(async () => {
  jest.clearAllMocks();
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  jest.setSystemTime(NOW);
  await AsyncStorage.setItem('token', 'token-1');
  mockFetchHistory.mockResolvedValue([savedPee]);
  mockCreateDiaperChange.mockResolvedValue({ id: 78 });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('Add diaper screen', () => {
  it('loads the last week of diaper changes for its History', async () => {
    const tree = await render();
    expect(mockFetchHistory).toHaveBeenCalledWith('token-1', { run_type: 'diaper' });
    const rows = findAllReal(tree, (n) => n.props.accessibilityHint === 'Shows all details');
    expect(rows[0].props.accessibilityLabel).toMatch(/^Pee, .*Big pee$/);
  });

  it('saves now when no time was picked, then resets and reloads History', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const tree = await render();

    await press(tree, 'Poo');
    await press(tree, 'Select poo amount');
    const options = (Alert.alert as jest.Mock).mock.calls[0][2];
    await act(async () => {
      options.find((o: { text: string }) => o.text === 'Little').onPress();
    });
    await save(tree);

    expect(mockCreateDiaperChange).toHaveBeenCalledWith('token-1', {
      start_time: NOW.toISOString(),
      metadata: { kind: 'poo', poo_size: 'little' },
    });
    expect(Alert.alert).toHaveBeenCalledWith('Success', 'Diaper change saved.');
    expect(mockFetchHistory).toHaveBeenCalledTimes(2);
    // Back on the Pee tab with nothing else chosen.
    const selected = findReal(tree, 
      (n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function' && n.props.accessibilityState?.selected
    );
    expect(selected.props.accessibilityLabel).toBe('Pee');
    const sizes = findAllReal(tree, 
      (n) => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function' && n.props.accessibilityState?.checked
    );
    expect(sizes).toHaveLength(0);
  });

  it('saves the picked time', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const picked = new Date(2026, 10, 27, 18, 10);
    const tree = await render();

    await press(tree, 'Select diaper time');
    const picker = tree.root.findByProps({ testID: 'picker:Diaper time' });
    act(() => picker.props.onChange(picked));
    await press(tree, 'Pee');
    await save(tree);

    expect(mockCreateDiaperChange.mock.calls[0][1].start_time).toBe(picked.toISOString());
  });

  it('blocks a time in the future', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const tree = await render();

    await press(tree, 'Select diaper time');
    act(() => tree.root.findByProps({ testID: 'picker:Diaper time' }).props.onChange(new Date(2026, 10, 27, 19, 30)));
    await press(tree, 'Pee');
    await save(tree);

    expect(alert).toHaveBeenCalledWith('Error', 'Start time cannot be in the future.');
    expect(mockCreateDiaperChange).not.toHaveBeenCalled();
  });

  it('keeps the choices when saving fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockCreateDiaperChange.mockRejectedValue(new Error('offline'));
    const tree = await render();

    await press(tree, 'Mixed');
    await save(tree);

    expect(alert).toHaveBeenCalledWith('Error', 'Could not save diaper change.');
    const mixed = findReal(tree, 
      (n) => n.props.accessibilityLabel === 'Mixed' && typeof n.props.onPress === 'function'
    );
    expect(mixed.props.accessibilityState.selected).toBe(true);
  });

  it('asks to sign in when there is no account', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await AsyncStorage.removeItem('token');
    const tree = await render();

    await press(tree, 'Dry');
    await save(tree);

    expect(alert).toHaveBeenCalledWith('Error', 'You must be signed in to save.');
    expect(mockCreateDiaperChange).not.toHaveBeenCalled();
  });

  it('gives every tab the Mixed tab\'s height', async () => {
    const tree = await render();
    const probe = tree.root.findByProps({ testID: 'diaper-height-probe' });
    // The hidden copy is on Mixed, can't be tapped, and screen readers skip it.
    expect(probe.props.pointerEvents).toBe('none');
    expect(probe.props.accessibilityElementsHidden).toBe(true);
    const probeMixed = probe.find(
      (n) => n.props.accessibilityLabel === 'Mixed' && typeof n.props.onPress === 'function'
    );
    expect(probeMixed.props.accessibilityState.selected).toBe(true);

    await act(async () => {
      probe.props.onLayout({ nativeEvent: { layout: { width: 300, height: 512.4 } } });
    });

    const cardMinHeights = () =>
      findAllReal(tree, (n) => typeof n.props.contentStyle === 'object').map(
        (n) => n.props.style?.minHeight
      );
    for (const kind of ['Pee', 'Poo', 'Mixed', 'Dry']) {
      await press(tree, kind);
      expect(cardMinHeights()).toEqual([513]);
    }
  });

  it('has no minimum height until the Mixed copy is measured', async () => {
    const tree = await render();
    const card = findReal(tree, (n) => typeof n.props.contentStyle === 'object');
    expect(card.props.style).toBeUndefined();
  });
});

describe('Add diaper card always shows completely', () => {
  const card = (tree: ReactTestRenderer) =>
    findReal(tree, (n) => typeof n.props.contentStyle === 'object');
  const measureMixed = async (tree: ReactTestRenderer, height: number) => {
    await act(async () => {
      tree.root
        .findByProps({ testID: 'diaper-height-probe' })
        .props.onLayout({ nativeEvent: { layout: { width: 300, height } } });
    });
  };
  const reportSpace = async (height: number) => {
    await act(async () => {
      mockPagerProps.onPageSpaceChange?.(height);
    });
  };

  it('is a fixed screen: the pager fills the free space and never grows past it', async () => {
    await render();
    expect(mockPagerProps.fill).toBe(true);
    expect(typeof mockPagerProps.onPageSpaceChange).toBe('function');
  });

  it('uses the Mixed height when it fits the screen', async () => {
    const tree = await render();
    await reportSpace(600);
    await measureMixed(tree, 540);
    expect(card(tree).props.style).toEqual({ minHeight: 540 });
  });

  it('never makes the card taller than the screen, even if Mixed is taller', async () => {
    const tree = await render();
    await measureMixed(tree, 700);
    await reportSpace(600);
    expect(card(tree).props.style).toEqual({ minHeight: 600 });
  });

  it('keeps every tab within the screen on a small phone', async () => {
    const tree = await render();
    await measureMixed(tree, 700);
    await reportSpace(480);
    for (const kind of ['Pee', 'Poo', 'Mixed', 'Dry']) {
      await press(tree, kind);
      expect(card(tree).props.style.minHeight).toBeLessThanOrEqual(480);
    }
  });

  it('follows the space when it changes (rotation, text size)', async () => {
    const tree = await render();
    await measureMixed(tree, 560);
    await reportSpace(500);
    expect(card(tree).props.style).toEqual({ minHeight: 500 });
    await reportSpace(620);
    expect(card(tree).props.style).toEqual({ minHeight: 560 });
  });
});

describe('diaperCardMinHeight', () => {
  it('is 0 (no minimum) until Mixed is measured', () => {
    expect(diaperCardMinHeight(0, 600)).toBe(0);
  });

  it('is the Mixed height before the space is known', () => {
    expect(diaperCardMinHeight(540, 0)).toBe(540);
  });

  it('is the smaller of the Mixed height and the space', () => {
    expect(diaperCardMinHeight(540, 600)).toBe(540);
    expect(diaperCardMinHeight(700, 600)).toBe(600);
    expect(diaperCardMinHeight(600, 600)).toBe(600);
  });
});
