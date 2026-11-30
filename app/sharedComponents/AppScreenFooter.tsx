import { useFonts } from 'expo-font';
import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { VStack } from '@/components/ui/vstack';
import { layout } from '@/app/constants/screenLayout';
import FooterLogo from '@/app/sharedComponents/FooterLogo';

type AppScreenFooterProps = {
  /** Extra downward offset for the logo (e.g. onboarding). */
  logoOffset?: number;
};

const AppScreenFooter: React.FC<AppScreenFooterProps> = ({ logoOffset = 0 }) => {
  const [loaded] = useFonts({
    PlaywriteGBJ: require('../../assets/fonts/PlaywriteGBJ-VariableFont_wght.ttf'),
  });

  if (!loaded) {
    return <View style={styles.container} />;
  }

  return (
    <View style={styles.container}>
      <VStack
        className="w-full items-center justify-center flex-1"
        style={{ padding: layout.space12 }}
        space="xs"
      >
        <FooterLogo
          height={layout.footerLogo}
          style={{ marginTop: layout.space14 + logoOffset }}
        />
      </VStack>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
  } as ViewStyle,
});

export default AppScreenFooter;
