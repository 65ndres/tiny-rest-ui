import React from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

const LOGO = require('../../assets/images/footer-logo.png');
/** footer-logo.png is 2397 × 1080. */
export const FOOTER_LOGO_ASPECT = 2397 / 1080;
/**
 * The glow: a blurred copy of the white logo behind it, a soft halo.
 * (iOS ignores tintColor on a blurred image, so it can't be recolored.)
 */
export const FOOTER_LOGO_GLOW_BLUR = 6;
export const FOOTER_LOGO_GLOW_OPACITY = 1;

type FooterLogoProps = {
  height: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * The white Tiny Rest logo with a soft glow around it. The glow is a blurred
 * copy of the logo itself (a shadow is clipped by the image), so it follows
 * the letters and the unicorn.
 */
const FooterLogo: React.FC<FooterLogoProps> = ({ height, style }) => {
  const size = { width: height * FOOTER_LOGO_ASPECT, height };
  return (
    <View style={[size, style]} accessible accessibilityRole="image" accessibilityLabel="Tiny Rest">
      <Image
        testID="footer-logo-glow"
        source={LOGO}
        resizeMode="contain"
        blurRadius={FOOTER_LOGO_GLOW_BLUR}
        // Explicit sizes: StyleSheet.absoluteFill left these images blank.
        style={[size, styles.behind, { opacity: FOOTER_LOGO_GLOW_OPACITY }]}
      />
      <Image testID="footer-logo" source={LOGO} resizeMode="contain" style={size} />
    </View>
  );
};

const styles = StyleSheet.create({
  behind: { position: 'absolute', top: 0, left: 0 },
});

export default FooterLogo;
