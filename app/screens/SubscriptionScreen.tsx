import { API_URL } from '@/constants/Config';
import { PRIVACY_POLICY_URL, TERMS_OF_USE_URL } from '@/constants/legalUrls';
import { APP_DISPLAY_NAME, BASIC_PLAN_DISPLAY_NAME } from '@/constants/appBranding';
import { proPlanDisplayName, subscriptionPlanPerks } from '@/constants/subscriptionPlanPerks';
import { useColorScheme } from '@/hooks/useColorScheme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DrawerNavigationProp } from '@react-navigation/drawer';
import { useNavigation } from '@react-navigation/native';
import axios from 'axios';
import { useFonts } from 'expo-font';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Linking, ScrollView, StyleSheet, TextStyle, View, ViewStyle } from 'react-native';
import { Text } from '@/components/AppText';
import { PurchasesPackage } from 'react-native-purchases';
import 'react-native-reanimated';
import {
  isProSubscriptionTier,
  subscriptionProCtaLabel,
  upgradeFromSubscriptionScreen,
} from '@/app/utils/subscriptionUpgrade';
import { useAuth } from '../context/AuthContext';
import { ENTITLEMENT_IDENTIFIER, useRevenueCat } from '../context/RevenueCatContext';
import { vh } from '@/constants/appViewport';
import ScreenComponent from '../sharedComponents/ScreenComponent';
import GlassBackground from '../sharedComponents/GlassBackground';
import {
  GLASS_ACCENT,
  GLASS_FILL,
  GLASS_INSET_FILL,
  GLASS_ON_ACCENT,
} from '@/app/constants/screenLayout';
import TimerOutlineButton from '../sharedComponents/timer/TimerOutlineButton';

type RootDrawerParamList = {
  Home: undefined;
  Settings: undefined;
  Subscription: undefined;
};

type NavigationProp = DrawerNavigationProp<RootDrawerParamList>;

const SubscriptionScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const colorScheme = useColorScheme();
  const {
    customerInfo,
    offerings,
    isLoading: revenueCatLoading,
    isPro,
    refreshCustomerInfo,
    purchasePackage,
    restorePurchases,
    presentPaywall,
    presentCustomerCenter,
    getPackages,
  } = useRevenueCat();
  const { refreshUser } = useAuth();
  const [isSubscribing, setIsSubscribing] = useState<boolean>(false);
  const [isRestoring, setIsRestoring] = useState<boolean>(false);
  const [serverSubscriptionType, setServerSubscriptionType] = useState<string | null>(null);
  const contentFadeAnim = useRef(new Animated.Value(0)).current;
  const revenueCatLoadingRef = useRef(revenueCatLoading);
  revenueCatLoadingRef.current = revenueCatLoading;
  const [loaded] = useFonts({
    SpaceMono: require('../../assets/fonts/SpaceMono-Regular.ttf'),
  });

  const fetchProfile = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem('token');
      const response = await axios.get<{
        subscription_type?: string;
        user?: { subscription_type?: string };
      }>(`${API_URL}/user`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const d = response.data;
      const type = d.subscription_type ?? d.user?.subscription_type ?? null;
      setServerSubscriptionType(type ?? null);
    } catch (error) {
      console.error('Error fetching profile:', error);
    }
  }, []);

  // Focus: refresh data, reset opacity; fade in when Revenue Cat is ready (including return visits).
  useEffect(() => {
    const fadeInContent = () => {
      contentFadeAnim.setValue(0);
      Animated.timing(contentFadeAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }).start();
    };

    const unsubscribe = navigation.addListener('focus', () => {
      contentFadeAnim.setValue(0);
      void refreshCustomerInfo();
      void fetchProfile();
      if (!revenueCatLoadingRef.current) {
        fadeInContent();
      }
    });

    if (!revenueCatLoading) {
      fadeInContent();
    }

    return unsubscribe;
  }, [
    navigation,
    revenueCatLoading,
    contentFadeAnim,
    refreshCustomerInfo,
    fetchProfile,
  ]);

  // Handle upgrade using RevenueCat Paywall
  const handleUpgrade = async () => {
    try {
      setIsSubscribing(true);
      await upgradeFromSubscriptionScreen({
        presentPaywall,
        refreshCustomerInfo,
        fetchProfile,
        refreshUser,
      });
    } catch (error) {
      console.error('Error presenting paywall:', error);
    } finally {
      setIsSubscribing(false);
    }
  };

  // Handle direct package purchase (alternative to paywall)
  const handlePurchasePackage = async (packageToPurchase: PurchasesPackage) => {
    try {
      setIsSubscribing(true);
      const success = await purchasePackage(packageToPurchase);
      if (success) {
        await refreshCustomerInfo();
        await fetchProfile();
        await refreshUser();
      }
    } catch (error) {
      console.error('Error purchasing package:', error);
    } finally {
      setIsSubscribing(false);
    }
  };

  // Handle restore purchases
  const handleRestore = async () => {
    try {
      setIsRestoring(true);
      const success = await restorePurchases();
      if (success) {
        await refreshCustomerInfo();
        await fetchProfile();
        await refreshUser();
      }
    } catch (error) {
      console.error('Error restoring purchases:', error);
    } finally {
      setIsRestoring(false);
    }
  };

  // Handle manage subscription (Customer Center)
  const handleManageSubscription = async () => {
    try {
      await presentCustomerCenter();
      // Refresh customer info after customer center interaction
      await refreshCustomerInfo();
    } catch (error) {
      console.error('Error opening customer center:', error);
    }
  };

  // Handle Basic subscription — call your server here
  const handleBasicSubscribe = async () => {
    // TODO: Add your server call for Basic subscription
  };

  // Format price from RevenueCat package
  const formatPrice = (packageToFormat: PurchasesPackage | null) => {
    if (!packageToFormat) return 'Loading...';
    return packageToFormat.product.priceString;
  };

  // Format date
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  // Get expiration date from customer info
  const getExpirationDate = (): string | null => {
    if (!customerInfo) return null;
    const entitlement = customerInfo.entitlements.active[ENTITLEMENT_IDENTIFIER];
    if (!entitlement) return null;
    return entitlement.expirationDate || null;
  };

  // Get active subscription period
  const getSubscriptionPeriod = (): string | null => {
    if (!customerInfo) return null;
    const entitlement = customerInfo.entitlements.active[ENTITLEMENT_IDENTIFIER];
    if (!entitlement) return null;
    
    // Get the latest transaction
    const latestTransaction = entitlement.latestPurchaseDate;
    if (!latestTransaction) return null;
    
    // Get period type from product identifier
    const productIdentifier = entitlement.productIdentifier;
    if (productIdentifier?.includes('monthly')) {
      return 'Monthly';
    } else if (productIdentifier?.includes('annual') || productIdentifier?.includes('yearly')) {
      return 'Annual';
    }
    return 'Subscription';
  };

  // Get monthly package from offerings
  const getMonthlyPackage = (): PurchasesPackage | null => {
    const packages = getPackages();
    if (!packages) return null;
    
    // Look for monthly package
    const monthlyPackage = packages.find(
      pkg => pkg.identifier === 'monthly' || 
             pkg.packageType === 'MONTHLY' ||
             pkg.product.identifier?.toLowerCase().includes('monthly')
    );
    
    return monthlyPackage || (packages.length > 0 ? packages[0] : null);
  };

  const monthlyPackage = getMonthlyPackage();
  const expirationDate = getExpirationDate();
  const subscriptionPeriod = getSubscriptionPeriod();
  const isBasicServerTier = serverSubscriptionType === 'basic';
  const isProTier = isProSubscriptionTier({
    isPro,
    serverSubscriptionType,
  });
  const showProFeatureList = isBasicServerTier || !isPro;
  const proCtaLabel = subscriptionProCtaLabel({ isBasicServerTier });

  if (revenueCatLoading) {
    return (
      <ScreenComponent style={styles.screen}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="white" />
          <Text style={styles.loadingText}>Loading subscription...</Text>
        </View>
      </ScreenComponent>
    );
  }

  return (
    <ScreenComponent style={styles.screen}>
      <View style={styles.topSpacer} />

      <Animated.View style={[styles.scrollWrap, { opacity: contentFadeAnim }]}>
        <ScrollView
          contentContainerStyle={styles.scrollContainer}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.contentColumn}>
            <View style={styles.plansContainer}>
            {/* Basic Plan Card — hidden when user is on Pro (RevenueCat or server) */}
            {!isProTier && (
              <View style={styles.planCard}>
              <GlassBackground borderRadius={vh(15)} />
                <View style={styles.planHeader}>
                  <Text style={styles.planName}>{BASIC_PLAN_DISPLAY_NAME}</Text>
                  {isBasicServerTier ? (
                    <View style={styles.activeBadge}>
                      <Text style={styles.activeBadgeText}>Current</Text>
                    </View>
                  ) : (
                    <View style={styles.inactiveBadge}>
                      <Text style={styles.inactiveBadgeText}>Subscription</Text>
                    </View>
                  )}
                </View>

                <View style={styles.planPriceContainer}>
                  <Text style={styles.planPrice}>Free</Text>
                </View>

                <View style={styles.featuresContainer}>
                  <Text style={styles.featuresTitle}>
                    {subscriptionPlanPerks.basic.sectionTitle}
                  </Text>
                  {subscriptionPlanPerks.basic.lines.map((line) => (
                    <Text key={line} style={styles.featureItem}>
                      • {line}
                    </Text>
                  ))}
                </View>

                <View style={styles.actionButtonContainer}>
                  {isBasicServerTier ? (
                    <TimerOutlineButton
                      label="Selected"
                      onPress={() => {}}
                      disabled
                      variant="solid"
                      size="xl"
                    />
                  ) : (
                    <TimerOutlineButton
                      label="Subscribe to Basic"
                      onPress={handleBasicSubscribe}
                      variant="solid"
                      size="xl"
                    />
                  )}
                </View>
              </View>
            )}

            {/* TinyRest Pro Plan Card */}
            <View style={styles.planCard}>
              <GlassBackground borderRadius={vh(15)} />
              <View style={styles.planHeader}>
                <Text style={styles.planName}>{proPlanDisplayName}</Text>
                {isProTier && (
                  <View style={styles.activeBadge}>
                    <Text style={styles.activeBadgeText}>Active</Text>
                  </View>
                )}
                {!isProTier && (
                  <View style={styles.inactiveBadge}>
                    <Text style={styles.inactiveBadgeText}>Inactive</Text>
                  </View>
                )}
              </View>
              
              <View style={styles.planPriceContainer}>
                <Text style={styles.planPrice}>
                  {monthlyPackage ? formatPrice(monthlyPackage) : 'Loading...'}
                </Text>
                {monthlyPackage && (
                  <Text style={styles.planInterval}>/month</Text>
                )}
              </View>

              {/* Subscription Details */}
              {isProTier && customerInfo && (
                <View style={styles.subscriptionDetails}>
                  {subscriptionPeriod && (
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Plan:</Text>
                      <Text style={styles.detailValue}>{subscriptionPeriod}</Text>
                    </View>
                  )}
                  {expirationDate && (
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Renews:</Text>
                      <Text style={styles.detailValue}>
                        {formatDate(expirationDate)}
                      </Text>
                    </View>
                  )}
                </View>
              )}

              {/* Features List */}
              {showProFeatureList && (
                <View style={styles.featuresContainer}>
                  <Text style={styles.featuresTitle}>
                    {subscriptionPlanPerks.pro.sectionTitle}
                  </Text>
                  {subscriptionPlanPerks.pro.lines.map((line) => (
                    <Text key={line} style={styles.featureItem}>
                      • {line}
                    </Text>
                  ))}
                </View>
              )}

              {/* Action Buttons */}
              <View style={styles.actionButtonContainer}>
                {!isProTier ? (
                  <TimerOutlineButton
                    label={proCtaLabel}
                    onPress={handleUpgrade}
                    disabled={isSubscribing || !monthlyPackage}
                    isLoading={isSubscribing}
                    variant="solid"
                    size="xl"
                  />
                ) : (
                  <TimerOutlineButton
                    label="Manage Subscription"
                    onPress={handleManageSubscription}
                    variant="solid"
                    size="xl"
                  />
                )}
              </View>
            </View>

            {/* Additional Info */}
            <View style={styles.infoContainer}>
              <Text style={styles.infoText}>
                Subscriptions automatically renew unless cancelled at least 24 hours before the end of the current period.
              </Text>
              <Text style={styles.infoText}>
                Manage your subscription and billing in your account settings or through the App Store.
              </Text>
              <Text style={styles.infoText}>
                <Text
                  onPress={() => void Linking.openURL(PRIVACY_POLICY_URL)}
                  style={styles.legalLink}
                >
                  Privacy Policy
                </Text>
                <Text style={styles.infoText}>{' · '}</Text>
                <Text
                  onPress={() => void Linking.openURL(TERMS_OF_USE_URL)}
                  style={styles.legalLink}
                >
                  Terms of Use
                </Text>
              </Text>
            </View>
          </View>
          </View>
        </ScrollView>
      </Animated.View>
    </ScreenComponent>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  } as ViewStyle,
  topSpacer: {
    paddingTop: vh(45),
  } as ViewStyle,
  scrollWrap: {
    flex: 1,
    minHeight: 0,
  } as ViewStyle,
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  } as ViewStyle,
  loadingText: {
    color: 'white',
    fontSize: vh(18),
    fontWeight: '300',
    marginTop: vh(10),
  } as TextStyle,
  scrollContainer: {
    flexGrow: 1,
    paddingBottom: vh(18),
    paddingHorizontal: vh(40),
  } as ViewStyle,
  contentColumn: {
    width: '100%',
    alignSelf: 'center',
  } as ViewStyle,
  plansContainer: {
    gap: vh(20),
  } as ViewStyle,
  planCard: {
    // Fill comes from <GlassBackground /> ("Night Glass").
    borderRadius: vh(15),
    padding: vh(20),
  } as ViewStyle,
  planHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: vh(15),
  } as ViewStyle,
  planName: {
    color: 'white',
    fontSize: vh(24),
    fontWeight: '600',
  } as TextStyle,
  activeBadge: {
    backgroundColor: GLASS_ACCENT,
    paddingHorizontal: vh(12),
    paddingVertical: vh(4),
    borderRadius: vh(12),
  } as ViewStyle,
  activeBadgeText: {
    color: GLASS_ON_ACCENT,
    fontSize: vh(12),
    fontWeight: '600',
    textTransform: 'uppercase',
  } as TextStyle,
  inactiveBadge: {
    backgroundColor: GLASS_INSET_FILL,
    paddingHorizontal: vh(12),
    paddingVertical: vh(4),
    borderRadius: vh(12),
  } as ViewStyle,
  inactiveBadgeText: {
    color: 'white',
    fontSize: vh(12),
    fontWeight: '600',
    textTransform: 'uppercase',
  } as TextStyle,
  planPriceContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: vh(10),
  } as ViewStyle,
  planPrice: {
    color: GLASS_ACCENT,
    fontSize: vh(32),
    fontWeight: '700',
  } as TextStyle,
  planInterval: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: vh(18),
    fontWeight: '400',
    marginLeft: vh(4),
  } as TextStyle,
  subscriptionDetails: {
    marginTop: vh(15),
    marginBottom: vh(10),
    paddingTop: vh(15),
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.2)',
  } as ViewStyle,
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: vh(8),
  } as ViewStyle,
  detailLabel: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: vh(14),
    fontWeight: '300',
  } as TextStyle,
  detailValue: {
    color: 'white',
    fontSize: vh(14),
    fontWeight: '500',
  } as TextStyle,
  featuresContainer: {
    marginBottom: vh(10),
  } as ViewStyle,
  featuresTitle: {
    color: 'white',
    fontSize: vh(22),
    fontWeight: '600',
    marginBottom: vh(10),
  } as TextStyle,
  featureItem: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: vh(18),
    fontWeight: '300',
    marginVertical: vh(4),
  } as TextStyle,
  actionButtonContainer: {
    marginTop: vh(10),
  } as ViewStyle,
  infoContainer: {
    marginTop: vh(10),
    padding: vh(15),
    backgroundColor: GLASS_FILL,
    borderRadius: vh(10),
  } as ViewStyle,
  infoText: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: vh(12),
    fontWeight: '300',
    lineHeight: vh(18),
    marginVertical: vh(4),
    textAlign: 'center',
  } as TextStyle,
  legalLink: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: vh(12),
    fontWeight: '500',
    textDecorationLine: 'underline',
  } as TextStyle,
});

export default SubscriptionScreen;
