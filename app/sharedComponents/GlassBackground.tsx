import { BlurView } from 'expo-blur';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { GLASS_BLUR, GLASS_FILL } from '@/app/constants/screenLayout';

type GlassBackgroundProps = {
  borderRadius: number;
  /** Overrides the default deep-navy glass tint. */
  fill?: string;
};

/** Frosted navy glass behind a box ("Night Glass"). Render it as the box's first
 * child; it clips itself to the box's corners, so the box can keep overflow visible.
 * Give the box `glassSurfaceStyle` so nothing else paints over it. */
const GlassBackground: React.FC<GlassBackgroundProps> = ({ borderRadius, fill = GLASS_FILL }) => (
  <View
    pointerEvents="none"
    style={[StyleSheet.absoluteFill, { borderRadius, overflow: 'hidden' }]}
  >
    <BlurView intensity={GLASS_BLUR} tint="dark" style={StyleSheet.absoluteFill} />
    <View style={[StyleSheet.absoluteFill, { backgroundColor: fill }]} />
  </View>
);

export default GlassBackground;
