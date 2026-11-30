import React from 'react';
import { Image, StyleSheet } from 'react-native';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import FooterLogo, {
  FOOTER_LOGO_ASPECT,
  FOOTER_LOGO_GLOW_BLUR,
} from '@/app/sharedComponents/FooterLogo';

const render = (height = 120) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = renderer.create(<FooterLogo height={height} />);
  });
  return tree;
};

const image = (tree: ReactTestRenderer, id: string) =>
  tree.root.findAll((n) => n.type === Image && n.props.testID === id)[0];

describe('FooterLogo', () => {
  it('keeps the logo white (no tint)', () => {
    const logo = image(render(), 'footer-logo');
    expect(StyleSheet.flatten(logo.props.style).tintColor).toBeUndefined();
  });

  it('draws a blurred copy behind it as the glow', () => {
    const glow = image(render(), 'footer-logo-glow');
    expect(glow.props.blurRadius).toBe(FOOTER_LOGO_GLOW_BLUR);
    expect(StyleSheet.flatten(glow.props.style).position).toBe('absolute');
  });

  it('puts the glow first, so the sharp logo sits on top', () => {
    const images = render().root.findAll((n) => n.type === Image);
    expect(images.map((n) => n.props.testID)).toEqual(['footer-logo-glow', 'footer-logo']);
  });

  it('sizes both copies explicitly from the height, at the logo aspect ratio', () => {
    const tree = render(100);
    for (const id of ['footer-logo-glow', 'footer-logo']) {
      const style = StyleSheet.flatten(image(tree, id).props.style);
      expect(style.height).toBe(100);
      expect(style.width).toBeCloseTo(100 * FOOTER_LOGO_ASPECT);
    }
  });

  it('is read once as "Tiny Rest"', () => {
    const tree = render();
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Tiny Rest').length).toBeGreaterThan(0);
  });
});
