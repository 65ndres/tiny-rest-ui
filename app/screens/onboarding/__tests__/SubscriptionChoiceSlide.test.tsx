jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ setOptions: jest.fn(), navigate: jest.fn() }),
}));

jest.mock('@/app/context/AuthContext', () => ({
  useAuth: () => ({ refreshUser: jest.fn() }),
}));

let mockPackages: unknown[] | null = [];
jest.mock('@/app/context/RevenueCatContext', () => ({
  useRevenueCat: () => ({
    getPackages: () => mockPackages,
    presentPaywall: jest.fn(),
    refreshCustomerInfo: jest.fn(),
    reloadOfferings: jest.fn(),
    isLoading: false,
  }),
}));

// Render every plan card inline (the real carousel needs a native layout pass).
jest.mock('react-native-reanimated-carousel', () => {
  const { View } = require('react-native');
  return ({ data, renderItem }: { data: unknown[]; renderItem: (info: { item: unknown }) => React.ReactNode }) => (
    <View testID="carousel">
      {data.map((item, index) => (
        <View key={index}>{renderItem({ item })}</View>
      ))}
    </View>
  );
});

let mockShellProps: { fillHeight?: boolean } = {};
jest.mock('@/app/screens/onboarding/OnboardingSlideShell', () => {
  const { View } = require('react-native');
  return (props: { children: React.ReactNode; fillHeight?: boolean }) => {
    mockShellProps = props;
    return <View>{props.children}</View>;
  };
});

import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import renderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import SubscriptionChoiceSlide, {
  PLAN_CARD_MIN_HEIGHT,
} from '@/app/screens/onboarding/SubscriptionChoiceSlide';

const monthly = {
  identifier: 'monthly',
  packageType: 'MONTHLY',
  product: { identifier: 'tinyrest_monthly', priceString: '$9.99' },
};

const render = () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = renderer.create(<SubscriptionChoiceSlide />);
  });
  return tree;
};

const byTestId = (tree: ReactTestRenderer, id: string) => tree.root.findByProps({ testID: id });
const content = (tree: ReactTestRenderer) => byTestId(tree, 'plan-choice-content');
const cta = (tree: ReactTestRenderer) => byTestId(tree, 'plan-choice-cta');
const continueButtons = (node: ReactTestInstance) =>
  node.findAll((n) => n.props.accessibilityLabel === 'Continue' && typeof n.props.onPress === 'function', {
    deep: false,
  });

/** The box the carousel is measured from (fills the free space, has a minimum). */
const carouselBox = (tree: ReactTestRenderer) =>
  content(tree).findAll((n) => n.type === View && typeof n.props.onLayout === 'function', { deep: false })[0];

/** Lay out the carousel box, as a real layout pass would. */
const layCarousel = (tree: ReactTestRenderer, height = 500) => {
  act(() => carouselBox(tree).props.onLayout({ nativeEvent: { layout: { width: 320, height } } }));
};

/** Nearest ancestor view that has its own style. */
const styledParent = (node: ReactTestInstance): ReactTestInstance => {
  let current = node.parent;
  while (current && !(current.type === View && current.props.style)) current = current.parent;
  return current!;
};

beforeEach(() => {
  mockPackages = [monthly];
});

describe('Plan choice: Continue always shows', () => {
  it('uses the full height of the slide', () => {
    render();
    expect(mockShellProps.fillHeight).toBe(true);
  });

  it('puts the title and plan cards in a scroll area that takes the free space', () => {
    const tree = render();
    expect(content(tree).type).toBe(ScrollView);
    expect(StyleSheet.flatten(content(tree).props.style)).toEqual(
      expect.objectContaining({ flex: 1, minHeight: 0 })
    );
    // At least as tall as the scroll area, so the cards stretch on a normal screen.
    expect(StyleSheet.flatten(content(tree).props.contentContainerStyle).flexGrow).toBe(1);
  });

  it('keeps Continue outside that scroll area, so scrolling never moves it off screen', () => {
    const tree = render();
    expect(continueButtons(content(tree))).toHaveLength(0);
    expect(continueButtons(cta(tree))).toHaveLength(1);
  });

  it('never lets the button area shrink', () => {
    const tree = render();
    expect(StyleSheet.flatten(cta(tree).props.style).flexShrink).toBe(0);
  });

  it('gives the cards a minimum height, so a short screen scrolls instead of squashing them', () => {
    const tree = render();
    const style = StyleSheet.flatten(carouselBox(tree).props.style);
    expect(style.flex).toBe(1);
    expect(style.minHeight).toBe(PLAN_CARD_MIN_HEIGHT);
  });

  it('lays the carousel over its box, so it never stretches the space it was measured from', () => {
    const tree = render();
    layCarousel(tree);
    const carousel = byTestId(tree, 'carousel');
    expect(StyleSheet.flatten(styledParent(carousel).props.style)).toEqual(
      expect.objectContaining({ position: 'absolute', top: 0, bottom: 0 })
    );
  });

  it('lets each feature list scroll inside its card', () => {
    const tree = render();
    layCarousel(tree);
    expect(byTestId(tree, 'plan-features-pro').type).toBe(ScrollView);
    expect(byTestId(tree, 'plan-features-basic').type).toBe(ScrollView);
  });

  it('still shows Continue when the Pro plans could not be loaded', () => {
    mockPackages = null;
    const tree = render();
    expect(continueButtons(cta(tree))).toHaveLength(1);
  });
});

describe('Plan features use paper stars as bullets', () => {
  const features = (tree: ReactTestRenderer, plan: 'pro' | 'basic') => byTestId(tree, `plan-features-${plan}`);
  /** The row (star + label) whose label is exactly `label`, on the Basic card. */
  const featureRow = (tree: ReactTestRenderer, label: string) => {
    const text = features(tree, 'basic').findAll(
      (n) => n.type === Text && n.props.children === label,
      { deep: false }
    )[0];
    let row = text.parent;
    while (row && !(row.type === View && row.props.style)) row = row.parent;
    return row!;
  };

  it('shows one star per feature and no "•" bullets', () => {
    const tree = render();
    layCarousel(tree);
    const pro = features(tree, 'pro');
    const labels = pro.findAll((n) => n.type === Text).map((n) => [n.props.children].flat().join(''));
    expect(labels.some((label) => label.includes('•'))).toBe(false);
    const stars = pro.findAll((n) => n.props.testID === 'star-bullet' && typeof n.type !== 'string', { deep: false });
    expect(stars).toHaveLength(9);
  });

  it('fades a crossed-out Basic row as a whole, star included', () => {
    const tree = render();
    layCarousel(tree);
    const row = featureRow(tree, 'Feeding tracking');
    expect(StyleSheet.flatten(row.props.style).opacity).toBe(0.45);
  });

  it('keeps included Basic rows at full strength', () => {
    const tree = render();
    layCarousel(tree);
    const row = featureRow(tree, 'Sleep tracking');
    expect(StyleSheet.flatten(row.props.style).opacity).toBeUndefined();
  });
});
