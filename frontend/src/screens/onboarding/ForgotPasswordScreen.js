import React from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Svg, { Path, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '../../components/ui';
import { R } from '../../telematics/theme/redesignTheme';

const HELPLINE_TEL = 'tel:+918319353177';
const HELPLINE_WA =
  'https://wa.me/918319353177?text=Hello,%20I%20need%20a%20password%20reset%20for%20Highway%20Sahayak';

const STEPS = [
  { n: 1, text: 'Call or message your owner' },
  { n: 2, text: 'They set a new password in Team' },
  { n: 3, text: 'Sign in with the new password' },
];

export default function ForgotPasswordScreen({ navigation }) {
  const insets = useSafeAreaInsets();

  const handleCall = () => {
    Linking.openURL(HELPLINE_TEL).catch(() => {
      Alert.alert(
        'Phone Helpline',
        'Direct dialer could not be launched. Please call +91 831 935 3177 directly.',
      );
    });
  };

  const handleWhatsApp = () => {
    Linking.openURL(HELPLINE_WA).catch(() => {
      Alert.alert(
        'WhatsApp Helpdesk',
        'WhatsApp could not be opened. Please message +91 831 935 3177.',
      );
    });
  };

  return (
    <View style={s.screen}>
      <StatusBar style="dark" />
      <View
        style={[
          s.header,
          {
            paddingTop: insets.top + 10,
            paddingLeft: 16 + insets.left,
            paddingRight: 16 + insets.right,
          },
        ]}
      >
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={8}
          style={({ pressed }) => [s.backBtn, pressed && { opacity: 0.75 }]}
        >
          <Ionicons name="chevron-back" size={20} color={R.ink} />
        </Pressable>
        <AppText variant="h2" weight="extrabold" color={R.ink} style={s.headerTitle}>
          Forgot password
        </AppText>
      </View>

      <ScrollView
        contentContainerStyle={[
          s.body,
          {
            paddingLeft: 16 + insets.left,
            paddingRight: 16 + insets.right,
            paddingBottom: Math.max(insets.bottom + 16, 28),
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={s.banner}>
          <View style={s.lockCircle}>
            <Svg width={30} height={30} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round">
              <Rect x="5" y="11" width="14" height="10" rx="2" />
              <Path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </Svg>
          </View>
          <AppText variant="h2" weight="extrabold" color={R.ink} center style={s.bannerTitle}>
            Your owner can reset it
          </AppText>
          <AppText variant="body" color={R.muted} center style={s.bannerCopy}>
            The app can&apos;t send reset links. It takes your owner a minute.
          </AppText>
        </View>

        <View style={s.stepsCard}>
          <AppText variant="caption" weight="bold" color={R.muted} style={s.stepsLabel}>
            WHAT HAPPENS
          </AppText>
          {STEPS.map((step) => (
            <View key={step.n} style={s.stepRow}>
              <View style={s.stepCircle}>
                <AppText variant="small" weight="extrabold" color={R.blue}>
                  {step.n}
                </AppText>
              </View>
              <AppText variant="body" weight="medium" color={R.ink} style={s.stepText}>
                {step.text}
              </AppText>
            </View>
          ))}
        </View>

        <Pressable
          onPress={handleCall}
          accessibilityRole="button"
          style={({ pressed }) => [s.primaryBtn, pressed && { opacity: 0.9 }]}
        >
          <Ionicons name="call-outline" size={19} color="#FFFFFF" />
          <AppText variant="body" weight="bold" color="#FFFFFF" style={s.btnText}>
            Call owner
          </AppText>
        </Pressable>

        <Pressable
          onPress={handleWhatsApp}
          accessibilityRole="button"
          style={({ pressed }) => [s.softBtn, pressed && { opacity: 0.85 }]}
        >
          <AppText variant="body" weight="bold" color={R.blue} style={s.btnText}>
            Send a WhatsApp
          </AppText>
        </Pressable>

        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          style={s.backLinkBtn}
        >
          <AppText variant="body" weight="bold" color={R.blue}>
            Back to sign in
          </AppText>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: R.canvas,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 12,
    backgroundColor: R.card,
    borderBottomWidth: 1,
    borderBottomColor: R.border,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    fontSize: 20,
    lineHeight: 24,
  },
  body: {
    paddingTop: 20,
    gap: 14,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  banner: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 26,
    paddingHorizontal: 20,
    borderRadius: 20,
    backgroundColor: R.blueTint,
  },
  lockCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: R.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTitle: {
    fontSize: 22,
    lineHeight: 27,
  },
  bannerCopy: {
    fontSize: 15,
    lineHeight: 21,
  },
  stepsCard: {
    borderRadius: 18,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  stepsLabel: {
    paddingVertical: 8,
    fontSize: 12,
    letterSpacing: 0.72,
    textTransform: 'uppercase',
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
  },
  stepCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: R.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
  },
  primaryBtn: {
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: R.blue,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  softBtn: {
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: R.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    fontSize: 16,
  },
  backLinkBtn: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
