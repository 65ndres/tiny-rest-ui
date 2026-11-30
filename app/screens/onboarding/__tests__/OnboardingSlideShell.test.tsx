jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('@/app/sharedComponents/ScreenComponent', () => {
  const { View } = require('react-native');
  return (props: { children: React.ReactNode; contentFlex?: boolean }) => (
    <View testID="screen" {...props}>
      {props.children}
    </View>
  );
});

import React from 'react';
import { StyleSheet, Text } from 'react-native';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import OnboardingSlideShell, {
  onboardingFillPaddingBottom,
} from '@/app/screens/onboarding/OnboardingSlideShell';
import {
  ONBOARDING_FOOTER_BOTTOM,
  ONBOARDING_FOOTER_DOTS_HEIGHT,
  ONBOARDING_FOOTER_LOGO_HEIGHT,
  ONBOARDING_FOOTER_RESERVE,
} from '@/app/screens/onboarding/onboardingLayout';

const render = (fillHeight?: boolean) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <OnboardingSlideShell fillHeight={fillHeight}>
        <Text>slide</Text>
      </OnboardingSlideShell>
    );
  });
  return tree;
};

/** The shell's own wrapper around the slide (the first styled view below the screen). */
const body = (tree: ReactTestRenderer) =>
  tree.root.findAll(
    (n) =>
      n.props.style != null &&
      n.props.testID !== 'screen' &&
      n.findAll((c) => c.props.children === 'slide').length > 0,
    { deep: false }
  )[0];

describe('OnboardingSlideShell', () => {
  it('reserves room above the logo and dots, plus a gap', () => {
    expect(ONBOARDING_FOOTER_RESERVE).toBeGreaterThan(
      ONBOARDING_FOOTER_BOTTOM + ONBOARDING_FOOTER_LOGO_HEIGHT + ONBOARDING_FOOTER_DOTS_HEIGHT
    );
  });

  it('subtracts the safe area (the slide already sits above it), never going negative', () => {
    expect(onboardingFillPaddingBottom(0)).toBe(ONBOARDING_FOOTER_RESERVE);
    expect(onboardingFillPaddingBottom(34)).toBe(ONBOARDING_FOOTER_RESERVE - 34);
    expect(onboardingFillPaddingBottom(ONBOARDING_FOOTER_RESERVE + 50)).toBe(0);
  });

  it('a full-height slide fills the screen and stays clear of the logo', () => {
    const tree = render(true);
    expect(tree.root.findByProps({ testID: 'screen' }).props.contentFlex).toBe(true);
    const style = StyleSheet.flatten(body(tree).props.style);
    expect(style.flex).toBe(1);
    expect(style.minHeight).toBe(0);
    expect(typeof style.paddingBottom).toBe('number');
  });

  it('other slides keep their current layout', () => {
    const tree = render();
    expect(tree.root.findByProps({ testID: 'screen' }).props.contentFlex).toBe(false);
    expect(StyleSheet.flatten(body(tree).props.style).paddingBottom).toBeUndefined();
  });
});
