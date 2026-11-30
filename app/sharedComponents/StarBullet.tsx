import React from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';

/** One of the gold paper stars from the app background, cut out as a bullet. */
const STAR = require('../../assets/images/star-bullet.png');

type StarBulletProps = {
  size: number;
  style?: StyleProp<ImageStyle>;
};

/** A paper star used in place of "•" in lists (decorative; screen readers skip it). */
const StarBullet: React.FC<StarBulletProps> = ({ size, style }) => (
  <Image
    testID="star-bullet"
    source={STAR}
    style={[{ width: size, height: size }, style]}
    resizeMode="contain"
    accessible={false}
    accessibilityElementsHidden
    importantForAccessibility="no"
  />
);

export default StarBullet;
