import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle, Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { AppText, colors, fontFamily } from '../../components/ui';
import { R } from '../../telematics/theme/redesignTheme';

/**
 * R14 Sign in — email OR mobile + password for owners, managers, and staff.
 * Preserves AuthContext.login contract while matching the exact redesigned shell.
 */
export default function LoginScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { login } = useAuth();
  const passwordRef = useRef(null);
  const [emailOrMobile, setEmailOrMobile] = useState('');
  const [password, setPassword] = useState('');
  const [hidden, setHidden] = useState(true);
  const [focus, setFocus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const ready = emailOrMobile.trim().length > 0 && password.length > 0;

  const signIn = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      await login(emailOrMobile.trim(), password);
    } catch (e) {
      setError(e?.message || 'Sign in failed. Check your details and try again.');
      setBusy(false);
    }
  };

  return (
    <View style={s.screen}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        style={s.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={[
            s.hero,
            {
              paddingTop: Math.max(insets.top + 16, 44),
              paddingLeft: 24 + insets.left,
              paddingRight: 24 + insets.right,
            },
          ]}
        >
          {navigation.canGoBack() ? (
            <Pressable
              onPress={() => navigation.goBack()}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={({ pressed }) => [s.backBtn, pressed && { opacity: 0.75 }]}
            >
              <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
            </Pressable>
          ) : null}

          <View style={s.badge}>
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

          <AppText variant="display" weight="extrabold" color="#FFFFFF" style={s.heroTitle}>
            Highway Sahayak
          </AppText>
          <AppText variant="body" color={R.blueSoft} style={s.heroSub}>
            For owners and managers. See your trucks, drivers and bills in one place.
          </AppText>
        </View>

        <View style={s.sheet}>
          <ScrollView
            style={s.flex}
            contentContainerStyle={[
              s.sheetBody,
              {
                paddingLeft: 20 + insets.left,
                paddingRight: 20 + insets.right,
                paddingBottom: Math.max(insets.bottom + 18, 24),
              },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={s.form}>
              <View style={s.fieldGroup}>
                <AppText variant="small" weight="bold" color={R.ink}>
                  Email or mobile
                </AppText>
                <View style={[s.inputWrap, focus === 'id' && s.inputWrapFocused]}>
                  <TextInput
                    value={emailOrMobile}
                    onChangeText={setEmailOrMobile}
                    placeholder="you@company.com or 98220 41188"
                    placeholderTextColor={R.subtle}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                    onFocus={() => setFocus('id')}
                    onBlur={() => setFocus(null)}
                    style={s.input}
                  />
                </View>
              </View>

              <View style={s.fieldGroup}>
                <AppText variant="small" weight="bold" color={R.ink}>
                  Password
                </AppText>
                <View style={[s.inputWrap, focus === 'pw' && s.inputWrapFocused]}>
                  <TextInput
                    ref={passwordRef}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Password"
                    placeholderTextColor={R.subtle}
                    secureTextEntry={hidden}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="go"
                    onSubmitEditing={signIn}
                    onFocus={() => setFocus('pw')}
                    onBlur={() => setFocus(null)}
                    style={s.input}
                  />
                  <Pressable
                    onPress={() => setHidden((h) => !h)}
                    accessibilityRole="button"
                    accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
                    style={s.eyeBtn}
                  >
                    <Ionicons
                      name={hidden ? 'eye-outline' : 'eye-off-outline'}
                      size={20}
                      color={R.muted}
                    />
                  </Pressable>
                </View>
                {error ? (
                  <View style={s.errorRow}>
                    <Ionicons name="alert-circle" size={16} color={colors.error} />
                    <AppText variant="caption" color={colors.error} style={{ flex: 1 }}>
                      {error}
                    </AppText>
                  </View>
                ) : null}
              </View>

              <Pressable
                onPress={() => navigation.navigate('Forgot password')}
                accessibilityRole="button"
                style={s.forgotBtn}
              >
                <AppText variant="small" weight="bold" color={R.blue}>
                  Forgot password?
                </AppText>
              </Pressable>

              <Pressable
                onPress={signIn}
                disabled={!ready || busy}
                accessibilityRole="button"
                style={({ pressed }) => [
                  s.signInBtn,
                  (!ready || busy) && s.signInBtnDisabled,
                  pressed && ready && !busy && { opacity: 0.9 },
                ]}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <AppText variant="body" weight="bold" color="#FFFFFF" style={s.signInLabel}>
                    Sign in
                  </AppText>
                )}
              </Pressable>
            </View>

            <View style={s.spacer} />

            <Pressable
              onPress={() => navigation.navigate('Mobile login')}
              accessibilityRole="button"
              style={({ pressed }) => [s.driverCard, pressed && { opacity: 0.9 }]}
            >
              <AppText variant="small" color={R.muted} style={s.driverText}>
                <AppText variant="small" weight="bold" color={R.ink}>
                  Driver?{' '}
                </AppText>
                Use your mobile number and OTP.
              </AppText>
              <AppText variant="small" weight="bold" color={R.blue}>
                Open
              </AppText>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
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
  eyeBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  forgotBtn: {
    alignSelf: 'flex-end',
    minHeight: 44,
    justifyContent: 'center',
  },
  signInBtn: {
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: R.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signInBtnDisabled: {
    opacity: 0.55,
  },
  signInLabel: {
    fontSize: 16,
  },
  spacer: {
    flex: 1,
    minHeight: 24,
  },
  driverCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  driverText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
});
