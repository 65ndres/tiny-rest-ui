import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { layout } from '@/app/constants/screenLayout';
import SlidePager, { type SlidePagerPage } from '@/app/sharedComponents/SlidePager';

const WIDTH = 300;
const GAP = layout.space16;

const makePages = (count: number): SlidePagerPage[] =>
  Array.from({ length: count }, (_, index) => ({
    key: index === 0 ? 'timer' : `history-${index - 1}`,
    label: index === 0 ? 'Timer' : `History page ${index} of ${count - 1}`,
    content: <Text>{`page ${index}`}</Text>,
  }));

const layoutEvent = (width: number, height: number) => ({
  nativeEvent: { layout: { x: 0, y: 0, width, height } },
});

const render = (pages: SlidePagerPage[], fill = false, onPageSpaceChange?: (h: number) => void) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <SlidePager pages={pages} fill={fill} onPageSpaceChange={onPageSpaceChange} />
    );
  });
  return tree;
};

/** Give the pager its width (and height for fill mode) like a real layout pass. */
const lay = (tree: ReactTestRenderer, { width = WIDTH, fillHeight = 0 } = {}) => {
  const [container, ...rest] = tree.root.findAll(
    (node) => node.type === View && typeof node.props.onLayout === 'function'
  );
  act(() => container.props.onLayout(layoutEvent(width, 0)));
  if (fillHeight > 0) {
    act(() => rest[0].props.onLayout(layoutEvent(width, fillHeight)));
  }
};

/** Report the first page's natural content height. */
const measureFirstPage = (tree: ReactTestRenderer, height: number) => {
  const firstPageContent = tree.root
    .findAll((node) => node.type === View && typeof node.props.onLayout === 'function')
    .find((node) => node.findAll((child) => child.props.children === 'page 0').length > 0 &&
      node.findAll((child) => child.props.children === 'page 1').length === 0);
  act(() => firstPageContent!.props.onLayout(layoutEvent(WIDTH, height)));
};

const pageViews = (tree: ReactTestRenderer) =>
  tree.root.findAll(
    (node) => node.type === View && node.props.accessibilityElementsHidden !== undefined
  );

const dots = (tree: ReactTestRenderer) =>
  tree.root.findAll(
    (node) =>
      typeof node.props.onPress === 'function' &&
      typeof node.props.accessibilityLabel === 'string' &&
      node.props.accessibilityLabel.startsWith('Show ')
  );

const selectedDot = (tree: ReactTestRenderer) =>
  dots(tree).findIndex((dot) => dot.props.accessibilityState?.selected);

const horizontalScroll = (tree: ReactTestRenderer) =>
  tree.root.find((node) => node.type === ScrollView && node.props.horizontal);

describe('SlidePager', () => {
  it('renders nothing for the pages until it knows its width', () => {
    const tree = render(makePages(3));
    expect(pageViews(tree)).toHaveLength(0);
    lay(tree);
    expect(pageViews(tree)).toHaveLength(3);
  });

  it('shows one dot per page, labelled for screen readers', () => {
    const tree = render(makePages(4));
    lay(tree);
    expect(dots(tree).map((dot) => dot.props.accessibilityLabel)).toEqual([
      'Show timer',
      'Show history page 1 of 3',
      'Show history page 2 of 3',
      'Show history page 3 of 3',
    ]);
    expect(selectedDot(tree)).toBe(0);
  });

  it('hides the dots when there is only one page', () => {
    const tree = render(makePages(1));
    lay(tree);
    expect(dots(tree)).toHaveLength(0);
  });

  it('makes every page as tall as the first one', () => {
    const tree = render(makePages(4));
    lay(tree);
    measureFirstPage(tree, 520);
    for (const page of pageViews(tree)) {
      expect(StyleSheet.flatten(page.props.style).height).toBe(520);
    }
    expect(StyleSheet.flatten(horizontalScroll(tree).props.style).height).toBe(520);
  });

  it('follows the first page when it changes height', () => {
    const tree = render(makePages(2));
    lay(tree);
    measureFirstPage(tree, 520);
    measureFirstPage(tree, 400);
    for (const page of pageViews(tree)) {
      expect(StyleSheet.flatten(page.props.style).height).toBe(400);
    }
  });

  it('on a fixed screen, never makes pages taller than the free space', () => {
    const tree = render(makePages(3), true);
    lay(tree, { fillHeight: 450 });
    measureFirstPage(tree, 600);
    for (const page of pageViews(tree)) {
      expect(StyleSheet.flatten(page.props.style).height).toBe(450);
    }
  });

  it('on a fixed screen, tells the screen how much height the cards can use', () => {
    const onPageSpaceChange = jest.fn();
    const tree = render(makePages(3), true, onPageSpaceChange);
    lay(tree, { fillHeight: 450 });
    expect(onPageSpaceChange).toHaveBeenLastCalledWith(450);
  });

  it('a first page that fits keeps its own height on a fixed screen', () => {
    const tree = render(makePages(2), true);
    lay(tree, { fillHeight: 450 });
    measureFirstPage(tree, 420);
    for (const page of pageViews(tree)) {
      expect(StyleSheet.flatten(page.props.style).height).toBe(420);
    }
  });

  it('leaves a gap between cards: each page is wider than the cards by the gap', () => {
    const tree = render(makePages(2));
    lay(tree);
    const page = StyleSheet.flatten(pageViews(tree)[0].props.style);
    expect(page.width).toBe(WIDTH + GAP);
    expect(page.paddingHorizontal).toBe(GAP / 2);
    expect(StyleSheet.flatten(horizontalScroll(tree).props.style).marginHorizontal).toBe(-GAP / 2);
  });

  it('only lets screen readers into the page on screen', () => {
    const tree = render(makePages(3));
    lay(tree);
    expect(pageViews(tree).map((page) => page.props.accessibilityElementsHidden)).toEqual([
      false,
      true,
      true,
    ]);
  });

  it('switches pages after a swipe settles', () => {
    const tree = render(makePages(4));
    lay(tree);
    act(() =>
      horizontalScroll(tree).props.onMomentumScrollEnd({
        nativeEvent: { contentOffset: { x: 2 * (WIDTH + GAP), y: 0 } },
      })
    );
    expect(selectedDot(tree)).toBe(2);
    expect(pageViews(tree)[2].props.accessibilityElementsHidden).toBe(false);
  });

  it('jumps to a page when its dot is tapped', () => {
    const tree = render(makePages(4));
    lay(tree);
    act(() => dots(tree)[3].props.onPress());
    expect(selectedDot(tree)).toBe(3);
  });

  it('moves to the new last page when pages are removed', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = renderer.create(<SlidePager pages={makePages(4)} />);
    });
    lay(tree);
    act(() => dots(tree)[3].props.onPress());

    act(() => tree.update(<SlidePager pages={makePages(2)} />));

    expect(dots(tree)).toHaveLength(2);
    expect(selectedDot(tree)).toBe(1);
  });
});
