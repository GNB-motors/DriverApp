import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { AppText, colors } from '../../components/ui';
import { R } from '../../telematics/theme/redesignTheme';
import { useDriverCopy } from '../../driverUi/kit';
import LoginShell, { TermsAgreement, loginStyles } from './LoginShell';

/**
 * R14 Sign in — default login screen with email or mobile + password,
 * plus Login with OTP link and Terms/Privacy agreement.
 */
export default function LoginScreen({ navigation }) {
  const { login } = useAuth();
  const { t } = useDriverCopy();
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
    <LoginShell navigation={navigation}>
      <View style={loginStyles.form}>
        <View style={loginStyles.fieldGroup}>
          <AppText variant="small" weight="bold" color={R.ink}>
            Email or mobile
          </AppText>
          <View style={[loginStyles.inputWrap, focus === 'id' && loginStyles.inputWrapFocused]}>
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
              style={loginStyles.input}
            />
          </View>
        </View>

        <View style={loginStyles.fieldGroup}>
          <AppText variant="small" weight="bold" color={R.ink}>
            Password
          </AppText>
          <View style={[loginStyles.inputWrap, focus === 'pw' && loginStyles.inputWrapFocused]}>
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
              style={loginStyles.input}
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
            <View style={loginStyles.errorRow}>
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
            loginStyles.primaryBtn,
            (!ready || busy) && loginStyles.primaryBtnDisabled,
            pressed && ready && !busy && { opacity: 0.9 },
          ]}
        >
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <AppText variant="body" weight="bold" color="#FFFFFF" style={loginStyles.primaryLabel}>
              Sign in
            </AppText>
          )}
        </Pressable>

        <Pressable
          onPress={() => navigation.navigate('Mobile login')}
          accessibilityRole="button"
          style={({ pressed }) => [loginStyles.switchLinkBtn, pressed && { opacity: 0.75 }]}
          hitSlop={8}
        >
          <AppText variant="body" weight="bold" color={R.blue} style={loginStyles.switchLinkText}>
            {t('loginWithOtp') || 'Login with OTP'}
          </AppText>
        </Pressable>
      </View>

      <View style={loginStyles.spacer} />

      <TermsAgreement style={loginStyles.termsText} />
    </LoginShell>
  );
}

const s = StyleSheet.create({
  eyeBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  forgotBtn: {
    alignSelf: 'flex-end',
    minHeight: 44,
    justifyContent: 'center',
  },
});
