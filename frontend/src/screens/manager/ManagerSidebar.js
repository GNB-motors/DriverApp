import React, { useEffect } from "react";
import { View, Pressable, ScrollView, StyleSheet, Alert, Animated, Dimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { AppText, colors, spacing, radius } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useDrawer } from "../../context/DrawerContext";
import { useNavigation } from "@react-navigation/native";
import { MANAGER_NAV } from "./managerNav";
import { useAppView } from "../../context/AppViewContext";
import AppViewStatusLine from "../../components/appView/AppViewStatusLine";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

export default function ManagerSidebar() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { logout, organization } = useAuth();
  const { isOpen, closeDrawer, translateX, scrimOpacity } = useDrawer();
  // D2: the manager's menu is what the server permits, not what MANAGER_NAV
  // implies. A manager in an org that has not bought ERP sees ERP entries
  // closed and why — without an app release.
  const { sections } = useAppView();
  const navSections = sections(MANAGER_NAV);
  const counts = navSections.reduce(
    (acc, s) => ({
      total: acc.total + s.counts.total,
      allowed: acc.allowed + s.counts.allowed,
      denied: acc.denied + s.counts.denied,
      unknown: acc.unknown + s.counts.unknown,
    }),
    { total: 0, allowed: 0, denied: 0, unknown: 0 },
  );
  const company = organization?.companyName || organization?.name || "Company";

  const confirmLogout = () => Alert.alert("Log out?", "You will need to sign in again.", [{ text: "Cancel", style: "cancel" }, { text: "Log out", style: "destructive", onPress: logout }]);

  const go = (key) => {
    closeDrawer();
    navigation.navigate(key);
  };

  const [renderState, setRenderState] = React.useState(isOpen);
  useEffect(() => {
    if (isOpen) setRenderState(true);
    else {
      const timer = setTimeout(() => setRenderState(false), 300);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  if (!renderState && !isOpen) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={isOpen ? "auto" : "none"}>
      <Animated.View style={[styles.scrim, { opacity: scrimOpacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeDrawer} accessibilityLabel="Close menu" />
      </Animated.View>

      <Animated.View style={[styles.panel, { transform: [{ translateX }], paddingTop: insets.top }]}>
        <LinearGradient colors={colors.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.brand}>
          <View style={styles.brandRow}>
            <View style={styles.brandLogo}><Ionicons name="cube" size={20} color={colors.white} /></View>
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong" weight="extrabold" color={colors.white} numberOfLines={1}>{company}</AppText>
              <AppText variant="caption" color={colors.onPrimaryMuted}>Manager dashboard</AppText>
            </View>
          </View>
        </LinearGradient>

        <ScrollView contentContainerStyle={styles.navScroll} showsVerticalScrollIndicator={false}>
          {navSections.map((section) => (
            <View key={section.group} style={styles.section}>
              <AppText variant="label" muted style={styles.sectionLabel}>{section.group}</AppText>
              {section.items.map((item) => {
                const open = item.access === 'allowed';
                return (
                <Pressable
                  key={item.key}
                  onPress={() => open && go(item.key)}
                  disabled={!open}
                  accessibilityState={{ disabled: !open }}
                  style={[styles.navItem, !open && styles.navItemClosed]}
                >
                  <Ionicons name={item.icon} size={19} color={open ? colors.textMuted : colors.border} />
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong" weight="semibold" color={open ? colors.text : colors.textMuted}>
                      {item.label}
                    </AppText>
                    {!open && item.reasonText ? (
                      <AppText variant="caption" color={colors.textMuted}>{item.reasonText}</AppText>
                    ) : null}
                  </View>
                  <Ionicons name={open ? 'chevron-forward' : 'lock-closed'} size={15} color={colors.textMuted} />
                </Pressable>
                );
              })}
            </View>
          ))}
          <AppViewStatusLine counts={counts} />
        </ScrollView>

        <View style={[styles.navFooter, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <Pressable onPress={() => { closeDrawer(); confirmLogout(); }} style={styles.backItem}>
            <Ionicons name="log-out-outline" size={19} color={colors.error} />
            <AppText variant="bodyStrong" weight="semibold" color={colors.error}>Log out</AppText>
          </Pressable>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(18,18,20,0.5)" },
  panel: { position: "absolute", top: 0, bottom: 0, left: 0, width: Math.min(SCREEN_WIDTH * 0.84, 320), backgroundColor: colors.surface, flexDirection: "column" },
  brand: { padding: spacing.lg, paddingBottom: spacing.lg },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  brandLogo: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.onPrimaryFaint, alignItems: "center", justifyContent: "center" },
  navScroll: { padding: spacing.md, paddingBottom: spacing.xl },
  section: { marginBottom: spacing.md },
  sectionLabel: { marginLeft: 8, marginBottom: 6 },
  navItem: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 12, borderRadius: radius.md },
  navItemClosed: { opacity: 0.72 },
  navFooter: { borderTopWidth: 1, borderTopColor: colors.border, paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  backItem: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 12, borderRadius: radius.md },
});
