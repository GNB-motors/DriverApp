import React from "react";
import {
  View, Pressable, ScrollView, StyleSheet, Alert, Animated,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { AppText, colors, spacing, radius } from "../../../components/ui";
import { useAuth } from "../../../context/AuthContext";
import { useDrawer, DRAWER_WIDTH_EXPORT } from "../../../context/DrawerContext";
import { useAppView } from "../../../context/AppViewContext";
import AppViewStatusLine from "../../../components/appView/AppViewStatusLine";
import { DRIVER_SIDEBAR_ITEMS } from "./driverNav";

/**
 * Primary navigation links inside the Driver sidebar.
 *
 * D2: the list itself is data (driverNav.js) and each entry names the API
 * operations its screen performs. Whether an entry opens is NOT decided here —
 * it is what the server answered for this user in this org
 * (useAppView → appViewService). An entry that was refused, or that could not
 * be checked, stays visible and inert and says which guard said no, because a
 * menu that quietly loses a screen is indistinguishable from a bug.
 */

/**
 * DriverSidebar — animated side-drawer for Driver role.
 * Animation state lives in DrawerContext (spring-in / timing-out).
 * Rendered at the DriverStack root so it overlays the tab bar too.
 *
 * Props:
 *   navigation — React-Navigation navigation prop.
 */
export default function DriverSidebar() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { user, organization, logout } = useAuth();
  const { isOpen, translateX, scrimOpacity, closeDrawer } = useDrawer();
  const { sections } = useAppView();
  const navSections = sections(DRIVER_SIDEBAR_ITEMS);
  const counts = navSections.reduce(
    (acc, s) => ({
      total: acc.total + s.counts.total,
      allowed: acc.allowed + s.counts.allowed,
      denied: acc.denied + s.counts.denied,
      unknown: acc.unknown + s.counts.unknown,
    }),
    { total: 0, allowed: 0, denied: 0, unknown: 0 },
  );

  if (!isOpen) return null;

  const fullName =
    user?.name ||
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    "—";
  const roleLabel = user?.role
    ? user.role.charAt(0) + user.role.slice(1).toLowerCase().replace(/_/g, " ")
    : "";
  const company = organization?.companyName || organization?.name || "";

  const confirmLogout = () => {
    closeDrawer();
    setTimeout(() =>
      Alert.alert(
        "Log out?",
        "You will need to sign in again.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Log out", style: "destructive", onPress: logout },
        ],
      ), 250);
  };

  const go = (key) => {
    closeDrawer();
    setTimeout(() => navigation.navigate(key), 220);
  };

  return (
    <View style={styles.overlay} pointerEvents="box-none">
      {/* Animated panel */}
      <Animated.View
        style={[styles.panel, { paddingTop: insets.top, transform: [{ translateX }] }]}
      >
        {/* Brand / identity header */}
        <LinearGradient
          colors={colors.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.brand}
        >
          <View style={styles.brandRow}>
            <LinearGradient
              colors={colors.avatarGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.brandAvatar}
            >
              <AppText weight="extrabold" color={colors.white} style={styles.brandAvatarText}>
                {(fullName[0] || "D").toUpperCase()}
              </AppText>
            </LinearGradient>
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong" weight="extrabold" color={colors.white} numberOfLines={1}>
                {fullName}
              </AppText>
              {(roleLabel || company) ? (
                <AppText variant="caption" color={colors.onPrimaryMuted} numberOfLines={1}>
                  {[roleLabel, company].filter(Boolean).join(" · ")}
                </AppText>
              ) : null}
            </View>
          </View>
        </LinearGradient>

        {/* Scrollable nav list */}
        <ScrollView
          contentContainerStyle={[styles.navScroll, { paddingBottom: spacing.lg }]}
          showsVerticalScrollIndicator={false}
          style={{ flex: 1 }}
        >
          {navSections.map((section) => (
            <View key={section.group} style={styles.section}>
              <AppText variant="label" muted style={styles.sectionLabel}>
                {section.group}
              </AppText>
              {section.items.map((item) => {
                const open = item.access === 'allowed';
                return (
                <Pressable
                  key={item.key}
                  onPress={() => open && go(item.key)}
                  disabled={!open}
                  accessibilityState={{ disabled: !open }}
                  style={[styles.navItem, !open && styles.navItemClosed]}
                  android_ripple={{ color: colors.tealTint }}
                >
                  <Ionicons
                    name={item.icon}
                    size={19}
                    color={item.danger ? colors.error : (open ? colors.textMuted : colors.border)}
                  />
                  <View style={{ flex: 1 }}>
                    <AppText
                      variant="bodyStrong"
                      weight="semibold"
                      color={item.danger ? colors.error : (open ? colors.text : colors.textMuted)}
                    >
                      {item.label}
                    </AppText>
                    {!open && item.reasonText ? (
                      <AppText variant="caption" color={colors.textMuted}>
                        {item.reasonText}
                      </AppText>
                    ) : null}
                  </View>
                  <Ionicons name={open ? "chevron-forward" : "lock-closed"} size={15} color={colors.textMuted} />
                </Pressable>
                );
              })}
            </View>
          ))}
          <AppViewStatusLine counts={counts} />
        </ScrollView>

        {/* Fixed logout footer */}
        <View style={[styles.logoutFooter, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <Pressable
            onPress={confirmLogout}
            style={styles.logoutBtn}
            android_ripple={{ color: colors.expiredBg }}
          >
            <Ionicons name="log-out-outline" size={19} color={colors.error} />
            <AppText variant="bodyStrong" weight="semibold" color={colors.error}>
              Log out
            </AppText>
          </Pressable>
        </View>
      </Animated.View>

      {/* Animated scrim */}
      <Animated.View
        style={[styles.scrim, { opacity: scrimOpacity }]}
        pointerEvents={isOpen ? "auto" : "none"}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={closeDrawer} accessibilityLabel="Close menu" />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: "row",
    zIndex: 200,
  },
  panel: {
    width: DRAWER_WIDTH_EXPORT,
    maxWidth: "84%",
    backgroundColor: colors.surface,
    flexDirection: "column",
    zIndex: 201,
    shadowColor: "#000",
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 16,
  },
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(18,18,20,0.52)",
    zIndex: 200,
  },
  brand: {
    padding: spacing.lg,
    paddingBottom: spacing.lg,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  brandAvatar: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  brandAvatarText: { fontSize: 18 },
  navScroll: {
    padding: spacing.md,
    flexGrow: 1,
  },
  section: { marginBottom: spacing.md },
  sectionLabel: { marginLeft: 8, marginBottom: 4 },
  navItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 13,
    borderRadius: radius.md,
  },
  navItemClosed: { opacity: 0.72 },
  logoutFooter: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 13,
    borderRadius: radius.md,
  },
});
