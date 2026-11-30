import type { TextStyle, ViewStyle } from 'react-native';
import { getAppWindow, padX, vh } from '@/constants/appViewport';

/** Room for the transparent navigation header above every screen's content. */
export const SCREEN_TOP_HEIGHT = '6.5%';
export const SCREEN_CONTENT_HEIGHT = '83.5%'; // top + content + footer = 100%
export const SCREEN_FOOTER_HEIGHT = '10%';
/** Matches ScreenComponent screenContainer width ratio. */
export const SCREEN_CONTENT_WIDTH_RATIO = 1;
/** Shared outer gutter for screen content, including compact iPhones. */
export const SCREEN_HORIZONTAL_INSET = padX(20);

/**
 * Most iOS Larger Text / Android font size can enlarge text (1.15 = +15%).
 * Layout heights are designed around this, so larger settings would clip.
 */
export const MAX_FONT_SCALE = 1.15;

/** Line height with room above and below the glyphs so text never clips. */
export const lineHeightFor = (fontSize: number): number =>
  Math.ceil(fontSize * 1.25);

/**
 * gluestack Heading's built-in vertical margins scale with the system text
 * size without limit; use this fixed value (their size at default text).
 */
export const HEADING_MARGIN = 21;

/** The system font scale, limited to what the app allows. */
export const appliedFontScale = (systemFontScale: number): number =>
  Math.min(Math.max(systemFontScale, 1), MAX_FONT_SCALE);

/** Design px authored at iPhone 17 Pro Max; use for one-off sizes. */
export const layout = {
  space2: vh(2),
  space4: vh(4),
  space6: vh(6),
  space8: vh(8),
  space10: vh(10),
  space12: vh(12),
  space14: vh(14),
  space16: vh(16),
  space20: vh(20),
  space24: vh(24),
  space28: vh(28),
  space32: vh(32),
  space36: vh(36),
  radius12: vh(12),
  radius15: vh(15),
  fontXs: vh(12),
  fontSm: vh(14),
  fontBase: vh(16),
  fontLg: vh(18),
  fontXl: vh(20),
  font2xl: vh(24),
  font3xl: vh(30),
  font5xl: vh(48),
  iconSm: vh(16),
  iconMd: vh(18),
  iconLg: vh(20),
  iconXl: vh(22),
  icon2xl: vh(24),
  iconCircle: vh(40),
  buttonMinHeight: vh(52),
  tileMinHeight: vh(80),
  stackGap: vh(16),
  footerLogo: vh(120),
  carouselHeight: vh(100),
  chevronSize: vh(28),
  padX16: padX(16),
  padX24: padX(32),
};

/** Extra side gutter inside the screen inset (about 32pt from each edge in all). */
export const HOME_HORIZONTAL_PADDING = padX(12);

const HOME_CONTENT_MAX_WIDTH = 380;
const homeAvailableWidth =
  getAppWindow().width - 2 * SCREEN_HORIZONTAL_INSET - 2 * HOME_HORIZONTAL_PADDING;
/** Distance from each screen edge to the edge of the content cards. */
export const CONTENT_SIDE_INSET =
  SCREEN_HORIZONTAL_INSET +
  HOME_HORIZONTAL_PADDING +
  Math.max(0, (homeAvailableWidth - HOME_CONTENT_MAX_WIDTH) / 2);
/**
 * Header button offset so its icon lines up with the cards' edge. Ionicons
 * glyphs have a few points of empty space inside their box, so the button
 * sits slightly outside the cards.
 */
export const HEADER_BUTTON_INSET = Math.max(0, CONTENT_SIDE_INSET - 8);

export const scrollViewClassName = 'flex-1 w-full';
export const scrollContentClassName = 'flex-grow items-center';
export const scrollContentStyle: ViewStyle = {
  paddingHorizontal: HOME_HORIZONTAL_PADDING,
  paddingBottom: vh(16),
  paddingTop: vh(24),
  marginTop: vh(24),
};
export const contentStackClassName = 'w-full max-w-[380px] items-center';
export const stackGapStyle: ViewStyle = { gap: vh(16) };

export const cardClassName = 'border border-white/90 w-full';
export const cardStyle: ViewStyle = {
  borderRadius: vh(12),
  paddingVertical: vh(24),
  paddingHorizontal: padX(32),
};
/** "Night Glass": every box in the app is frosted deep-navy glass over the background,
 * using colors sampled from bg.jpg. Gold is the moon and stars; secondary text is a soft
 * white-gray. Boxes have no outline; the glass runs to the edge. */
export const GLASS_FILL = 'rgba(10, 43, 77, 0.78)'; // deepest sky navy at 78%
/** Rows nested inside a glass box: the lighter sky navy, so they read as a layer above it. */
export const GLASS_INSET_FILL = 'rgba(24, 57, 89, 0.9)';
export const GLASS_BLUR = 20;
export const GLASS_TEXT = '#f4effa'; // front-cloud lavender, lightened
export const GLASS_TEXT_MUTED = '#c8ccd4'; // soft white-gray: subtitles and hints
export const GLASS_ACCENT = '#d0b383'; // moon gold: key numbers, selection, icon circles
export const GLASS_ON_ACCENT = '#0a2b4d'; // deepest sky navy, on gold
/** For StyleSheet code that can't render GlassBackground (no blur). */
export const GLASS_BACKGROUND_COLOR = GLASS_FILL;
export const GLASS_BORDER_COLOR = 'transparent';
export const GLASS_BORDER_COLOR_ACTIVE = GLASS_ACCENT;
/** Selected tile outline. */
export const CARD_BORDER_COLOR = GLASS_ACCENT;

/** Glass panel. Pair with <GlassBackground />, which draws the frosted fill. */
export const glassCardClassName = 'w-full';
export const glassCardStyle: ViewStyle = {
  borderRadius: vh(15),
  paddingVertical: vh(24),
  paddingHorizontal: padX(32),
  overflow: 'visible',
  flexShrink: 0,
  minHeight: 'auto',
};
export const glassCardCenteredClassName = `${glassCardClassName} items-center`;
export const glassInputClassName =
  'border-white/20 data-[hover=true]:border-white/20 data-[focus=true]:border-white/20';
export const HOME_TILE_PURPLE = '#3B1F5C';
export const homeActionTileTextClassName = 'text-[#3B1F5C] font-semibold';
export const homeActionTileTextStyle: TextStyle = { fontSize: vh(20) };
/** Large pressable tile on the home screen. */
export const glassActionTileClassName =
  'border border-[#3B1F5C]/15 bg-white w-full items-center justify-center active:opacity-80';
export const glassActionTileStyle: ViewStyle = {
  borderRadius: vh(15),
  minHeight: vh(80),
  paddingHorizontal: padX(32),
  paddingVertical: vh(20),
};
export const cardCenteredClassName = `${cardClassName} items-center`;
export const buttonTextClassName = 'text-white';
export const buttonTextStyle: TextStyle = { fontSize: vh(18) };
export const mutedTextClassName = 'text-white/75';
export const mutedTextStyle: TextStyle = { fontSize: vh(16) };

/** Home routine timeline (Hatch-inspired). */
export const homeScrollContentClassName = 'flex-grow items-center';
export const homeScrollContentStyle: ViewStyle = {
  paddingHorizontal: HOME_HORIZONTAL_PADDING,
  paddingBottom: vh(16),
  paddingTop: vh(16),
  marginTop: vh(8),
};
export const homeContentStackClassName =
  'w-full max-w-[380px] items-stretch self-center';
export const homePageTitleClassName = 'text-white font-bold';
export const homePageTitleStyle: TextStyle = { fontSize: vh(30) };
export const homeHintClassName = 'text-white/75';
export const homeHintStyle: TextStyle = { fontSize: vh(14) };
export const homeSectionLabelClassName =
  'text-white/75 uppercase tracking-widest';
export const homeSectionLabelStyle: TextStyle = { fontSize: vh(12) };
export const homeRoutineCardClassName =
  'w-full flex-row items-center active:opacity-80';
export const homeRoutineCardStyle: ViewStyle = {
  borderRadius: vh(15),
  paddingVertical: vh(16),
  paddingHorizontal: padX(24),
};
/** Style for a box whose fill comes from <GlassBackground />. */
export const glassSurfaceStyle: ViewStyle = {
  backgroundColor: 'transparent',
  borderWidth: 0,
};
/** Rows nested inside a glass box. */
export const glassInsetSurfaceStyle: ViewStyle = {
  backgroundColor: GLASS_INSET_FILL,
  borderWidth: 0,
};
export const soundTileClassName =
  'border border-white/90 bg-white/10 overflow-hidden items-center justify-between';
export const soundTileStyle: ViewStyle = {
  borderRadius: vh(15),
  padding: vh(10),
};
export const homeAddStepClassName = 'text-white/75';
export const homeAddStepStyle: TextStyle = {
  fontSize: vh(14),
  marginTop: vh(8),
  marginLeft: vh(16),
};

/** Timer section cards (Hatch-inspired). */
export const timerScrollContentClassName = homeScrollContentClassName;
export const timerScrollContentStyle: ViewStyle = {
  paddingHorizontal: HOME_HORIZONTAL_PADDING,
  paddingBottom: layout.space8,
  paddingTop: layout.space8,
};
export const timerContentStackClassName = homeContentStackClassName;
export const timerPageTitleClassName = homePageTitleClassName;
export const timerPageTitleStyle = homePageTitleStyle;
export const timerHintClassName = homeHintClassName;
export const timerHintStyle = homeHintStyle;
export const timerSectionLabelClassName = 'text-white font-semibold';
export const timerSectionLabelStyle: TextStyle = {
  fontSize: vh(16),
  marginBottom: vh(12),
};
export const timerSettingRowClassName =
  'flex-row items-center justify-between border-t border-white/10';
export const timerSettingRowStyle: ViewStyle = {
  paddingVertical: vh(12),
};
export const timerOutlineButtonClassName =
  'w-full border border-white/30 items-center justify-center flex-row active:opacity-80';
/** Navy glass fill, no outline. */
export const timerPrimaryButtonClassName =
  'w-full bg-[#0a2b4d]/80 items-center justify-center flex-row active:opacity-80';
/** Moon gold with navy content. */
export const timerSolidButtonClassName =
  'w-full bg-[#d0b383] items-center justify-center flex-row active:opacity-80';
/** Red, for actions that delete data. */
export const timerDestructiveButtonClassName =
  'w-full border border-error-600 bg-error-600 items-center justify-center flex-row active:opacity-80';
export const timerButtonStyle: ViewStyle = {
  borderRadius: vh(15),
  paddingVertical: vh(16),
};
export const TIMER_SOLID_BUTTON_CONTENT_COLOR = GLASS_ON_ACCENT;
export const timerResetLinkClassName = 'text-white/75 text-center';
export const timerResetLinkStyle: TextStyle = {
  fontSize: vh(14),
  marginTop: vh(12),
};
export const timerSessionResetLinkClassName = 'text-white font-bold text-center';
export const timerSessionResetLinkStyle: TextStyle = {
  fontSize: vh(18),
  marginTop: vh(24),
};

export const textXlStyle: TextStyle = { fontSize: vh(20), fontWeight: '600' };
export const textLgStyle: TextStyle = { fontSize: vh(18), fontWeight: '600' };
export const textBaseStyle: TextStyle = { fontSize: vh(16), fontWeight: '600' };
export const textSmStyle: TextStyle = { fontSize: vh(14) };
export const fieldLabelStyle: TextStyle = {
  fontSize: vh(20),
  fontWeight: '600',
  marginRight: vh(8),
};
export const fieldInputStyle: TextStyle = {
  fontSize: vh(18),
  fontWeight: '600',
};
