import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ScreenComponent from '@/app/sharedComponents/ScreenComponent';
import { HOME_HORIZONTAL_PADDING } from '@/app/constants/screenLayout';
import { ONBOARDING_FOOTER_RESERVE } from './onboardingLayout';

type OnboardingSlideShellProps = {
  children: React.ReactNode;
  paddingHorizontal?: number;
  /**
   * Give the slide all the height down to just above the logo and dots, so a
   * card can fill it (with `flex: 1`) without ever running into them.
   */
  fillHeight?: boolean;
};

/** Bottom padding that keeps a full-height slide clear of the logo and dots. */
export const onboardingFillPaddingBottom = (safeAreaBottom: number): number =>
  Math.max(0, ONBOARDING_FOOTER_RESERVE - safeAreaBottom);

const OnboardingSlideShell: React.FC<OnboardingSlideShellProps> = ({
  children,
  paddingHorizontal = HOME_HORIZONTAL_PADDING,
  fillHeight = false,
}) => {
  const insets = useSafeAreaInsets();
  return (
    <ScreenComponent enableFocusFade={false} showFooter={false} contentFlex={fillHeight}>
      <View
        style={[
          { flex: 1, width: '100%', paddingHorizontal },
          // The screen sits inside the safe area; the logo is measured from the very bottom.
          fillHeight ? { minHeight: 0, paddingBottom: onboardingFillPaddingBottom(insets.bottom) } : null,
        ]}
      >
        {children}
      </View>
    </ScreenComponent>
  );
};

export default OnboardingSlideShell;
