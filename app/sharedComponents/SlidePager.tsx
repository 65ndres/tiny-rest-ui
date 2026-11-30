import React, { useEffect, useRef, useState } from 'react';
import {
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { layout } from '@/app/constants/screenLayout';

export type SlidePagerPage = {
  key: string;
  /** Read by screen readers on the page's dot, e.g. "Timer". */
  label: string;
  /**
   * The page's card. Pages after the first are stretched to the first page's
   * height, so give their card `flexGrow: 1` to fill it.
   */
  content: React.ReactNode;
};

type SlidePagerProps = {
  pages: SlidePagerPage[];
  /**
   * Fill the parent's height instead of growing with the page (for screens
   * that don't scroll). A page taller than that scrolls inside itself.
   */
  fill?: boolean;
  /**
   * Fixed screens: called with the height the cards can use, so a screen can
   * keep its card within it (never cut off).
   */
  onPageSpaceChange?: (height: number) => void;
};

const DOT_COLOR = '#ffffff';
/**
 * Space between cards while swiping. Each page is this much wider than the
 * cards and the pager reaches half of it past each side, so a snapped card
 * sits exactly where it would without the pager.
 */
const PAGE_GAP = layout.space16;

/**
 * Swipe sideways between full cards (e.g. a timer, then its history), with
 * dots right below. Every page is as tall as the first one, so the cards
 * match and the dots never move; a longer page scrolls inside itself.
 */
const SlidePager: React.FC<SlidePagerProps> = ({ pages, fill = false, onPageSpaceChange }) => {
  const scrollRef = useRef<ScrollView>(null);
  const [width, setWidth] = useState(0);
  const [fillHeight, setFillHeight] = useState(0);
  // Natural height of the first page's content; it sets every page's height.
  const [firstPageHeight, setFirstPageHeight] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);

  const pageWidth = width + PAGE_GAP;

  const handleContainerLayout = (event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.width);
    if (next > 0 && next !== width) setWidth(next);
  };

  const handlePagerAreaLayout = (event: LayoutChangeEvent) => {
    const next = Math.floor(event.nativeEvent.layout.height);
    if (next > 0 && next !== fillHeight) {
      setFillHeight(next);
      onPageSpaceChange?.(next);
    }
  };

  const handleFirstPageLayout = (event: LayoutChangeEvent) => {
    const next = Math.ceil(event.nativeEvent.layout.height);
    if (next > 0 && next !== firstPageHeight) setFirstPageHeight(next);
  };

  const handleScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width <= 0) return;
    const index = Math.round(event.nativeEvent.contentOffset.x / pageWidth);
    setActiveIndex(Math.min(Math.max(index, 0), pages.length - 1));
  };

  const goTo = (index: number) => {
    setActiveIndex(index);
    scrollRef.current?.scrollTo({ x: index * pageWidth, animated: true });
  };

  // On a fixed screen the pages can't be taller than the free space.
  const pageHeight =
    firstPageHeight > 0
      ? fill
        ? Math.min(firstPageHeight, fillHeight)
        : firstPageHeight
      : 0;

  // Pages can go away (e.g. deleting history entries empties the last
  // slide); land on the new last page instead of an empty spot.
  useEffect(() => {
    if (activeIndex > pages.length - 1) goTo(Math.max(pages.length - 1, 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages.length]);

  // If the pager's size changes (layout or text-size change), keep the
  // current page lined up instead of stopping halfway between pages.
  useEffect(() => {
    if (width > 0) scrollRef.current?.scrollTo({ x: activeIndex * pageWidth, animated: false });
    // Only re-align on size changes; page changes scroll on their own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, fillHeight]);

  const renderPage = (page: SlidePagerPage, index: number) => {
    const isFirst = index === 0;
    return (
      <View
        key={page.key}
        style={{
          width: pageWidth,
          paddingHorizontal: PAGE_GAP / 2,
          height: pageHeight > 0 ? pageHeight : undefined,
        }}
        // Only the page on screen is read by screen readers.
        importantForAccessibility={
          index === activeIndex ? 'auto' : 'no-hide-descendants'
        }
        accessibilityElementsHidden={index !== activeIndex}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          // Content that fits doesn't bounce.
          alwaysBounceVertical={false}
          contentContainerStyle={{ flexGrow: 1 }}
        >
          {isFirst ? (
            // Measured at its natural height (never stretched).
            <View onLayout={handleFirstPageLayout}>{page.content}</View>
          ) : (
            <View style={{ flexGrow: 1 }}>{page.content}</View>
          )}
        </ScrollView>
      </View>
    );
  };

  const pagesReady = width > 0 && (!fill || fillHeight > 0);
  const showDots = pages.length > 1;

  return (
    <View
      className={fill ? 'w-full flex-1 min-h-0' : 'w-full'}
      onLayout={handleContainerLayout}
    >
      <View
        style={fill ? { flex: 1, minHeight: 0 } : undefined}
        onLayout={fill ? handlePagerAreaLayout : undefined}
      >
        {pagesReady ? (
          <ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={handleScrollEnd}
            style={[
              { marginHorizontal: -PAGE_GAP / 2, flexGrow: 0 },
              pageHeight > 0 ? { height: pageHeight } : null,
            ]}
          >
            {pages.map(renderPage)}
          </ScrollView>
        ) : null}

        {showDots ? (
          // Right under the cards; on a fixed screen this sits in the free
          // space, which the cards never fill completely (see below).
          <View
            className="flex-row items-center justify-center"
            style={{ marginTop: layout.space12, gap: layout.space8 }}
          >
            {pages.map((page, index) => (
              <Pressable
                key={page.key}
                onPress={() => goTo(index)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={`Show ${page.label.toLowerCase()}`}
                accessibilityState={{ selected: index === activeIndex }}
              >
                <View
                  className="rounded-full"
                  style={{
                    height: layout.space8,
                    width: layout.space8,
                    backgroundColor: DOT_COLOR,
                    opacity: index === activeIndex ? 1 : 0.35,
                  }}
                />
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>

      {/* Fixed screens: keep room for the dots below cards that use all the space. */}
      {fill && showDots ? (
        <View style={{ height: layout.space12 + layout.space8 }} />
      ) : null}
    </View>
  );
};

export default SlidePager;
