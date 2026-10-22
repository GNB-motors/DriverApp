import React from 'react';
import { View, StyleSheet, Pressable, ActivityIndicator } from 'react-native';
import { AppText, colors, spacing } from '../ui';
import { useAppView } from '../../context/AppViewContext';
import { statusLine } from '../../appView/appViewAccess';

/**
 * One line under a menu telling the user what the answer was — and offering to
 * ask again when there was not one.
 *
 * It exists because "the app looks different per role" is only trustworthy if
 * the user can see WHY. Without this, a greyed entry is a mystery; with it, the
 * app is saying "the server says you may not, here is the guard, ask again".
 */
export default function AppViewStatusLine({ counts }) {
  const { status, error, retry } = useAppView();
  const line = statusLine(status, counts);

  if (!line && status !== 'unavailable') return null;

  return (
    <View style={styles.wrap}>
      {status === 'loading' ? (
        <ActivityIndicator size="small" color={colors.textMuted} style={styles.spinner} />
      ) : null}
      <AppText variant="caption" color={colors.textMuted} style={styles.text}>
        {line}
        {status === 'unavailable' && error ? ` (${error})` : ''}
      </AppText>
      {status === 'unavailable' ? (
        <Pressable onPress={retry} accessibilityRole="button" accessibilityLabel="Check again">
          <AppText variant="caption" weight="semibold" color={colors.primary}>
            Check again
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  spinner: { marginRight: 2 },
  text: { flex: 1 },
});