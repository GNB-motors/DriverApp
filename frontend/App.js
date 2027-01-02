import React, { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import * as Sentry from '@sentry/react-native';
import * as Updates from 'expo-updates';
import { isRunningInExpoGo } from 'expo';
import AppNavigator from './src/navigation/AppNavigator';
import ErrorBoundary from './src/components/ErrorBoundary';
import { LanguageProvider } from './src/context/LanguageContext';
import { AuthProvider } from './src/context/AuthContext';
import { useAppFonts } from './src/theme/fonts';
import SplashScreen from './src/components/ui/SplashScreen';
import NotificationRouter from './src/services/NotificationRouter';
import DigiLockerCallbackRouter from './src/services/DigiLockerCallbackRouter';
import { setupAndroidChannel } from './src/services/pushNotifications';

export const navigationRef = createNavigationContainerRef();


// Crash reporting — only initialise when a DSN is configured (per-env via eas.json),
// and tag the environment/release so events are attributable. Without a DSN this is
// a no-op and Sentry.wrap() below stays inert.
const IN_EXPO_GO = typeof isRunningInExpoGo === 'function' && isRunningInExpoGo();
const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN;
if (SENTRY_DSN && !IN_EXPO_GO) {
  try {
    Sentry.init({
      dsn: SENTRY_DSN,
      environment: process.env.EXPO_PUBLIC_ENV || (__DEV__ ? 'development' : 'production'),
      enableAutoSessionTracking: true,
      enableNative: true,
      tracesSampleRate: __DEV__ ? 0 : 0.2,
    });
  } catch {
    // Do not block app boot if Sentry native init is unavailable.
  }
}

function App() {
  const [fontsLoaded, fontError] = useAppFonts();
  const [navigationReady, setNavigationReady] = useState(false);
  useEffect(() => { setupAndroidChannel(); }, []);

  // OTA: pull + apply a published update on launch (no-op in dev or until EAS
  // Update is configured — Updates.isEnabled is false then).
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const u = await Updates.checkForUpdateAsync();
        if (!cancelled && u.isAvailable) {
          await Updates.fetchUpdateAsync();
          await Updates.reloadAsync();
        }
      } catch {
        // offline / no update server — ignore
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Gate the UI until fonts resolve so the first paint uses the brand type.
  // fontsReady={false} → splash uses system type (custom families aren't loaded yet).
  if (!fontsLoaded && !fontError) {
    return (
      <ErrorBoundary>
        <SplashScreen fontsReady={false} />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <LanguageProvider>
          <AuthProvider>
            <NotificationRouter navigationRef={navigationRef} ready={navigationReady} />
            <DigiLockerCallbackRouter navigationRef={navigationRef} ready={navigationReady} />
            <NavigationContainer ref={navigationRef} onReady={() => setNavigationReady(true)}>
              <StatusBar style="dark" />
              <AppNavigator />
            </NavigationContainer>
          </AuthProvider>
        </LanguageProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}

export default IN_EXPO_GO ? App : Sentry.wrap(App);

