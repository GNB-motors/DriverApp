import React from 'react';
import { View, StyleSheet, ScrollView, Pressable } from 'react-native';
import { AppText, colors, spacing, radius } from '../ui';
import { useAppView } from '../../context/AppViewContext';

/**
 * Shown instead of a tab bar when the server permitted nothing this stack does.
 *
 * The alternative — an empty tab bar, or a silent redirect to some other stack —
 * is the lie this task exists to remove: the user would be shown a working app
 * that is quietly not showing them anything. This says exactly what happened,
 * names the guards that refused, and offers to ask again.
 */
export default function AppViewNotice({ items, title }) {
  const { status, retry: askAgain } = useAppView();

  const refused = (items || []).filter((i) => i.access !== 'allowed');

  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <AppText variant="bodyStrong" weight="bold" color={colors.text} style={styles.title}>
        {title}
      </AppText>
      <AppText variant="body" color={colors.textMuted} style={styles.body}>
        {status === 'loading'
          ? 'Checking with the server what you can do here…'
          : status === 'unavailable'
            ? 'The server could not be asked, so nothing here is confirmed as yours. Nothing below is shown as working rather than shown and then failing.'
            : 'The server did not permit any of the work this screen performs for your role.'}
      </AppText>

      {refused.length ? (
        <View style={styles.list}>
          {refused.map((item) => (
            <View key={item.key} style={styles.row}>
              <AppText variant="bodyStrong" weight="semibold" color={colors.text}>
                {item.label}
              </AppText>
              <AppText variant="caption" color={colors.textMuted}>
                {item.reasonText || 'Not available to you'}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}

      {status === 'unavailable' ? (
        <Pressable onPress={askAgain} style={styles.btn} accessibilityRole="button">
          <AppText variant="bodyStrong" weight="semibold" color={colors.white}>
            Check again
          </AppText>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, padding: spacing.lg, gap: spacing.md, justifyContent: 'center' },
  title: { marginBottom: spacing.xs },
  body: { marginBottom: spacing.sm },
  list: { gap: spacing.sm, marginBottom: spacing.md },
  row: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  btn: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
  },
});