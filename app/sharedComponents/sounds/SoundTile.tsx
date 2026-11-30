import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';
import type { SoundTrack } from '@/app/constants/soundCatalog';
import {
  CARD_BORDER_COLOR,
  GLASS_ACCENT,
  GLASS_BACKGROUND_COLOR,
  GLASS_ON_ACCENT,
  GLASS_BORDER_COLOR,
  layout,
} from '@/app/constants/screenLayout';

type SoundTileProps = {
  track: SoundTrack;
  isActive: boolean;
  tileWidth: number;
  tileHeight: number;
  onPress: () => void;
};

/** Play circle size relative to the tile, so it sits centered in the glass. */
const IMAGE_SCALE = 0.42;

const SoundTile: React.FC<SoundTileProps> = ({
  track,
  isActive,
  tileWidth,
  tileHeight,
  onPress,
}) => {
  const playable = track.source != null;
  const imageSize = Math.round(Math.min(tileWidth, tileHeight) * IMAGE_SCALE);

  return (
    <Pressable
      accessibilityLabel={track.title}
      accessibilityState={{ selected: isActive, disabled: !playable }}
      onPress={onPress}
      disabled={!playable}
      style={[
        styles.wrapper,
        { width: tileWidth },
        !playable ? styles.tileDisabled : null,
      ]}
    >
      <View
        style={[
          styles.tile,
          { width: tileWidth, height: tileHeight },
          isActive ? styles.tileActive : styles.tileInactive,
        ]}
      >
        {/* Gold circle with a navy play icon, like the icons on Home. */}
        <View
          style={{
            width: imageSize,
            height: imageSize,
            borderRadius: imageSize / 2,
            backgroundColor: GLASS_ACCENT,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons
            name="play"
            size={imageSize * 0.45}
            color={GLASS_ON_ACCENT}
            style={{ marginLeft: imageSize * 0.06 }}
          />
        </View>
      </View>
      <Text style={styles.title} numberOfLines={2}>
        {track.title}
      </Text>
    </Pressable>
  );
};

export default SoundTile;

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
  },
  tile: {
    borderRadius: layout.radius15,
    backgroundColor: GLASS_BACKGROUND_COLOR,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tileInactive: {
    borderWidth: 3,
    borderColor: GLASS_BORDER_COLOR, // invisible; keeps the size equal to the active tile
  },
  tileActive: {
    borderWidth: 3,
    borderColor: CARD_BORDER_COLOR, // moon gold
  },
  tileDisabled: {
    opacity: 0.55,
  },
  title: {
    marginTop: layout.space8,
    color: '#ffffff',
    fontSize: layout.fontLg,
    fontWeight: '600',
    textAlign: 'center',
  },
});
