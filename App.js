import React, { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Home, LucideProvider, Repeat2, ScanLine, ShoppingBag, Sparkles } from 'lucide-react-native';

import { AuthProvider, useAuth } from './src/AuthContext';
import { DataProvider, useData } from './src/DataContext';
import AuthScreen from './src/screens/AuthScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import HomeScreen from './src/screens/HomeScreen';
import ScannerScreen from './src/screens/ScannerScreen';
import AIMenuScreen from './src/screens/AIMenuScreen';
import AlternativesScreen from './src/screens/AlternativesScreen';
import CheaperProductsScreen from './src/screens/CheaperProductsScreen';
import { colors, spacing, typography } from './src/theme';
import { t } from './src/i18n';

const Tab = createBottomTabNavigator();

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    card: colors.background,
    text: colors.text,
    border: colors.border,
    primary: colors.primary,
    notification: colors.primary,
  },
};

const TAB_ICONS = {
  Home,
  Scanner: ScanLine,
  AI: Sparkles,
  Alternatives: Repeat2,
  Cheaper: ShoppingBag,
};

export default function App() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        {/* One icon library, one stroke weight: 2px rendered at every size. */}
        <LucideProvider strokeWidth={2} nonScalingStroke>
          <AuthProvider>
            <DataProvider>
              <StatusBar style="light" backgroundColor={colors.background} />
              <Root />
            </DataProvider>
          </AuthProvider>
        </LucideProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Root() {
  const { user, loading } = useAuth();
  const { refreshPrices } = useData();
  const insets = useSafeAreaInsets();

  // Every app start: keep the cached table when offline, otherwise pull the
  // newest official archive if the cached day is old.
  useEffect(() => {
    if (!user?.onboarded) return;
    refreshPrices();
  }, [user?.onboarded, refreshPrices]);

  if (loading) {
    return (
      <View style={styles.boot}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!user) return <AuthScreen />;
  if (!user.onboarded) return <OnboardingScreen />;

  // The tab bar must clear the system gesture/navigation area, otherwise the
  // buttons sit underneath it on phones with edge-to-edge navigation.
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 8 : 0);
  const tabBarStyle = {
    ...styles.tabBar,
    height: 58 + bottomInset,
    paddingBottom: bottomInset,
  };

  return (
    <NavigationContainer theme={navTheme}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textFaint,
          tabBarStyle,
          tabBarLabelStyle: styles.tabLabel,
          tabBarItemStyle: styles.tabItem,
          tabBarHideOnKeyboard: true,
          tabBarIcon: ({ color, focused }) => {
            const Icon = TAB_ICONS[route.name] || Home;
            return (
              <View style={styles.iconWrap}>
                {/* Outline is the default state; the active tab fills the glyph. */}
                <Icon
                  size={focused ? 23 : 21}
                  color={color}
                  fill={focused ? color : 'none'}
                  fillOpacity={focused ? 0.18 : 0}
                />
                {focused ? <View style={styles.activeDot} /> : null}
              </View>
            );
          },
        })}
      >
        <Tab.Screen name="Home" component={HomeScreen} options={{ title: t('tab.home') }} />
        <Tab.Screen name="Scanner" component={ScannerScreen} options={{ title: t('tab.scanner') }} />
        <Tab.Screen name="AI" component={AIMenuScreen} options={{ title: t('tab.ai') }} />
        <Tab.Screen
          name="Alternatives"
          component={AlternativesScreen}
          options={{ title: t('tab.alternatives') }}
        />
        <Tab.Screen name="Cheaper" component={CheaperProductsScreen} options={{ title: t('tab.cheaper') }} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  boot: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  tabBar: {
    backgroundColor: colors.background,
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
    elevation: 0,
  },
  tabItem: { paddingTop: 2, paddingBottom: 2 },
  tabLabel: { ...typography.micro, fontSize: 10, letterSpacing: 0.1, textTransform: 'none' },
  iconWrap: { alignItems: 'center', justifyContent: 'center', gap: 3 },
  activeDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.primary },
});
