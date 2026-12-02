/* eslint-env browser */
import React, { useRef, useState } from "react";
import { Platform, Pressable, Share, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppText, BottomSheet, Button, colors } from "../../components/ui";
import { useManagerData } from "../context/ManagerDataContext";

function Action({ label, icon, onPress, disabled = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Ionicons name={icon} size={14} color={colors.primary} />
      <AppText variant="caption" weight="bold" color={colors.primary} style={styles.label} center>
        {label}
      </AppText>
    </Pressable>
  );
}

export default function VehicleLiveActions({ vehicle, navigation }) {
  const { service, branchId } = useManagerData();
  const [shareOpen, setShareOpen] = useState(false);
  const [link, setLink] = useState(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const creating = useRef(false);
  const registration = String(vehicle.telemetryRegistration || vehicle.plate || "").trim();
  const { latitude, longitude } = vehicle.coordinates || {};
  const canShare = Boolean(registration) && Number.isFinite(latitude) && Number.isFinite(longitude);

  function closeShare() {
    if (creating.current) return;
    setShareOpen(false);
    setFeedback(null);
    setLink(null);
  }

  function openRoute(autoPlay) {
    navigation.navigate("Route replay", {
      vehicleId: vehicle.id,
      plate: vehicle.plate,
      vehicle,
      mode: autoPlay ? "replay" : "history",
      autoPlay,
    });
  }

  async function createLink() {
    if (creating.current) return;
    creating.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      setLink(await service.shareVehicleLocation(registration, branchId));
    } catch (error) {
      setFeedback({ message: error.message || "Could not create a location link.", error: true });
    } finally {
      creating.current = false;
      setBusy(false);
    }
  }

  async function shareLink() {
    setFeedback(null);
    try {
      if (Platform.OS === "web") {
        await navigator.clipboard.writeText(link.url);
        setFeedback({ message: "Link copied." });
      } else {
        await Share.share({ message: `${vehicle.plate || registration} live location\n${link.url}` });
      }
    } catch {
      setFeedback({ message: "Select the link to copy it manually.", error: true });
    }
  }

  return (
    <>
      <View style={styles.actions}>
        <Action label="Replay" icon="play-circle-outline" disabled={!registration} onPress={() => openRoute(true)} />
        <Action label="Track route" icon="trail-sign-outline" disabled={!registration} onPress={() => openRoute(false)} />
        <Action label="Share location" icon="share-social-outline" disabled={!canShare} onPress={() => setShareOpen(true)} />
      </View>
      {shareOpen && (
        <BottomSheet visible onClose={closeShare}>
          <AppText variant="h3">Share {vehicle.plate || registration} location</AppText>
          <AppText muted>Anyone with the link can view this truck’s live location until the link expires.</AppText>
          {link ? (
            <>
              <AppText selectable color={colors.primary}>{link.url}</AppText>
              {link.expiresAt && <AppText variant="small" muted>Expires {new Date(link.expiresAt).toLocaleString()}</AppText>}
              <Button label={Platform.OS === "web" ? "Copy link" : "Share link"} onPress={shareLink} />
            </>
          ) : (
            <Button label="Create location link" loading={busy} onPress={createLink} />
          )}
          {feedback && (
            <AppText accessibilityLiveRegion="polite" color={feedback.error ? colors.error : colors.text}>
              {feedback.message}
            </AppText>
          )}
          <Button label="Close" variant="secondary" disabled={busy} onPress={closeShare} />
        </BottomSheet>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: "row", gap: 5 },
  action: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 3,
    backgroundColor: colors.surface,
    borderColor: colors.hairline,
    borderWidth: 1,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.45 },
  label: { flexShrink: 1 },
});
