import Ionicons from '@expo/vector-icons/Ionicons';
import Slider from '@react-native-community/slider';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  GLASS_ACCENT,
  GLASS_BACKGROUND_COLOR,
  GLASS_TEXT,
  layout,
} from '@/app/constants/screenLayout';

type VolumeOverlayProps = {
  volume: number;
  onVolumeChange: (value: number) => void;
};

const VolumeOverlay: React.FC<VolumeOverlayProps> = ({
  volume,
  onVolumeChange,
}) => {
  return (
    <View style={styles.container}>
      <Ionicons name="volume-low-outline" size={layout.iconXl} color="white" />
      <Slider
        style={styles.slider}
        minimumValue={0}
        maximumValue={1}
        value={volume}
        onValueChange={onVolumeChange}
        minimumTrackTintColor={GLASS_ACCENT}
        maximumTrackTintColor="rgba(211, 191, 228, 0.35)"
        thumbTintColor={GLASS_TEXT}
      />
      <Ionicons name="volume-high-outline" size={layout.iconXl} color="white" />
    </View>
  );
};

export default VolumeOverlay;

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: layout.space16,
    paddingVertical: layout.space14,
    backgroundColor: GLASS_BACKGROUND_COLOR,
    gap: layout.space8,
  },
  slider: {
    flex: 1,
    height: layout.iconCircle,
  },
});
