jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

// Remembers the shell's props so tests can check the slide asks for the full height.
let mockShellProps: { fillHeight?: boolean } = {};
jest.mock('@/app/screens/onboarding/OnboardingSlideShell', () => {
  const { View } = require('react-native');
  return (props: { children: React.ReactNode; fillHeight?: boolean }) => {
    mockShellProps = props;
    return <View>{props.children}</View>;
  };
});

import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import TrustSlide, { APP_STORE_RATING } from '@/app/screens/onboarding/TrustSlide';

const render = (onPressNext = jest.fn()) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = renderer.create(<TrustSlide babyName="Gaby" napSchedule={null} onPressNext={onPressNext} />);
  });
  return tree;
};

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => n.type === Text).map((n) => [n.props.children].flat().join(''));

describe('TrustSlide', () => {
  it('shows the real App Store rating with five stars', () => {
    const shown = texts(render());
    expect(APP_STORE_RATING).toBe('5.0');
    expect(shown).toEqual(expect.arrayContaining(['★★★★★', '5.0', 'on the App Store']));
  });

  it('reads the rating as one phrase to screen readers', () => {
    const tree = render();
    expect(
      tree.root.findAll((n) => n.props.accessibilityLabel === 'Rated 5.0 out of 5 on the App Store').length
    ).toBeGreaterThan(0);
  });

  it('no longer shows made-up review quotes', () => {
    const shown = texts(render()).join(' ');
    for (const name of ['Maya', 'Jordan', 'Priya', 'Alex']) {
      expect(shown).not.toContain(name);
    }
  });

  it('Choose a plan moves on', () => {
    const onPressNext = jest.fn();
    const tree = render(onPressNext);
    const [button] = tree.root.findAll(
      (n) => n.props.accessibilityLabel === 'Choose a plan' && typeof n.props.onPress === 'function',
      { deep: false }
    );
    act(() => button.props.onPress());
    expect(onPressNext).toHaveBeenCalled();
  });

});

describe('TrustSlide never cuts its card off', () => {
  const card = (tree: ReactTestRenderer) =>
    tree.root.find((n) => typeof n.props.contentStyle === 'object' && n.props.contentStyle !== null);
  const content = (tree: ReactTestRenderer) => tree.root.findByProps({ testID: 'trust-slide-content' });

  it('asks the slide for all the height down to the logo', () => {
    render();
    expect(mockShellProps.fillHeight).toBe(true);
  });

  it('the card fills that height and may shrink to fit it', () => {
    const style = StyleSheet.flatten(card(render()).props.style);
    expect(style).toEqual(expect.objectContaining({ flex: 1, flexShrink: 1, minHeight: 0 }));
  });

  it('puts the text and rating in a scroll area, so long content scrolls inside the card', () => {
    const tree = render();
    expect(content(tree).type).toBe(ScrollView);
    const inside = content(tree)
      .findAll((n) => n.type === Text)
      .map((n) => [n.props.children].flat().join(''));
    expect(inside).toEqual(expect.arrayContaining(['5.0', 'on the App Store']));
  });

  it('keeps Choose a plan outside the scroll area, so it is always visible', () => {
    const tree = render();
    const inScroll = content(tree).findAll((n) => n.props.accessibilityLabel === 'Choose a plan');
    expect(inScroll).toHaveLength(0);
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Choose a plan').length).toBeGreaterThan(0);
  });

  it('still lays out with a very long name (it scrolls instead of growing)', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <TrustSlide babyName={'Maximiliano Alejandro '.repeat(6)} napSchedule={null} onPressNext={jest.fn()} />
      );
    });
    expect(StyleSheet.flatten(card(tree).props.style).flex).toBe(1);
    expect(content(tree).type).toBe(ScrollView);
  });
});
