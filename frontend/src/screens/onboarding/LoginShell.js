import React from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle, Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { AppText, fontFamily } from '../../components/ui';
import { R } from '../../telematics/theme/redesignTheme';
import { useDriverCopy } from '../../driverUi/kit';

const TERMS_URL = process.env.EXPO_PUBLIC_TERMS_URL;
const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_URL;

function PolicyLink({ label, url }) {
  if (!url) {
    return (
      <AppText variant="caption" weight="bold" color={R.blue} style={loginStyles.policyInline}>
        {label}
      </AppText>
    );
  }
  return (
    <AppText
      variant="caption"
      weight="bold"
      color={R.blue}
      accessibilityRole="link"
      onPress={() => Linking.openURL(url).catch(() => {})}
      style={[loginStyles.policyInline, loginStyles.policyUnderline]}
    >
      {label}
    </AppText>
  );
}

export function TermsAgreement({ style }) {
  const { t } = useDriverCopy();
  return (
    <AppText variant="caption" color={R.muted} center style={[loginStyles.termsCopy, style]}>
      {t('agreePre')}
      <PolicyLink label={t('terms')} url={TERMS_URL} />
      {t('and')}
      <PolicyLink label={t('privacy')} url={PRIVACY_URL} />
      {t('agreePost')}
    </AppText>
  );
}

/**
 * Shared R14 Sign-in visual shell used by both Password login and OTP login:
 * solid blue Highway Sahayak hero header overlapping a rounded light sheet.
 */
export default function LoginShell({
  navigation,
  subtitle = 'For owners and managers. See your trucks, drivers and bills in one place.',
  children,
}) {
  const insets = useSafeAreaInsets();

  return (
    <View style={loginStyles.screen}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        style={loginStyles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={[
            loginStyles.hero,
            {
              paddingTop: Math.max(insets.top + 16, 44),
              paddingLeft: 24 + insets.left,
              paddingRight: 24 + insets.right,
            },
          ]}
        >
          {navigation?.canGoBack?.() ? (
            <Pressable
              onPress={() => navigation.goBack()}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={({ pressed }) => [loginStyles.backBtn, pressed && { opacity: 0.75 }]}
            >
              <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
            </Pressable>
          ) : null}

          <View style={loginStyles.badge}>
            <Svg
              width={30}
              height={30}
              viewBox="0 0 24 24"
              fill="none"
              stroke={R.blue}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <Path d="M3 16V7h11v9" />
              <Path d="M14 10h4l3 3v3h-7" />
              <Circle cx="7" cy="17" r="2" />
              <Circle cx="17" cy="17" r="2" />
            </Svg>
          </View>

          <AppText variant="display" weight="extrabold" color="#FFFFFF" style={loginStyles.heroTitle}>
            Highway Sahayak
          </AppText>
          <AppText variant="body" color={R.blueSoft} style={loginStyles.heroSub}>
            {subtitle}
          </AppText>
        </View>

        <View style={loginStyles.sheet}>
          <ScrollView
            style={loginStyles.flex}
            contentContainerStyle={[
              loginStyles.sheetBody,
              {
                paddingLeft: 20 + insets.left,
                paddingRight: 20 + insets.right,
                paddingBottom: Math.max(insets.bottom + 18, 24),
              },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

export const loginStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: R.canvas,
  },
  flex: {
    flex: 1,
  },
  hero: {
    backgroundColor: R.blue,
    paddingBottom: 60,
    gap: 10,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.4,
  },
  heroSub: {
    fontSize: 16,
    lineHeight: 22,
    maxWidth: 320,
  },
  sheet: {
    flex: 1,
    marginTop: -30,
    backgroundColor: R.canvas,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
  },
  sheetBody: {
    flexGrow: 1,
    paddingTop: 24,
  },
  form: {
    gap: 14,
  },
  fieldGroup: {
    gap: 6,
  },
  inputWrap: {
    minHeight: 54,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inputWrapFocused: {
    borderColor: R.blue,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    color: R.ink,
    fontFamily: fontFamily.display.medium,
    paddingVertical: 12,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  primaryBtn: {
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: R.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnDisabled: {
    opacity: 0.55,
  },
  primaryLabel: {
    fontSize: 16,
  },
  switchLinkBtn: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  switchLinkText: {
    fontSize: 15,
  },
  spacer: {
    flex: 1,
    minHeight: 20,
  },
  termsText: {
    marginTop: 8,
  },
  termsCopy: {
    fontSize: 13,
    lineHeight: 19,
  },
  policyInline: {
    fontSize: 13,
    lineHeight: 19,
  },
  policyUnderline: {
    textDecorationLine: 'underline',
  },
});
