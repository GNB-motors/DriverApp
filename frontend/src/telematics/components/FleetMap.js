import React, { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppText, colors, elevation, radius } from "../../components/ui";
import { mapPoints, trailCoordinates, trailSegments, validCoordinate } from "./mapGeometry";
import TrackReplayMap from "./TrackReplayMap";

const EMPTY = [];
const routePoint = ({ latitude, longitude }) => ({ lat: Number(latitude), lng: Number(longitude) });

export default function FleetMap({
  vehicles = EMPTY, trailPoints = EMPTY, traveledTrailPoints = EMPTY, activePosition,
  onSelectVehicle, onExpand, caption, style, mapStyle, children,
}) {
  const markers = useMemo(() => mapPoints(vehicles), [vehicles]);
  const fixedHeight = StyleSheet.flatten(style)?.height != null;
  const active = validCoordinate(activePosition) ? {
    latitude: Number(activePosition.latitude), longitude: Number(activePosition.longitude),
    heading: activePosition.courseDegrees, speedKmh: activePosition.speed,
  } : null;
  const track = useMemo(() => {
    const points = trailCoordinates(trailPoints).map(routePoint);
    const boundsPoints = [...points, ...markers.map(({ coordinates }) => routePoint(coordinates))];
    if (!boundsPoints.length && active) boundsPoints.push(routePoint(active));
    return {
      points,
      boundsPoints,
      runs: trailSegments(trailPoints).map((coords, key) => ({ coords, key, kind: "UNKNOWN" })),
    };
  }, [trailPoints, markers, active?.latitude, active?.longitude]);
  const previewProgress = useMemo(() => trailCoordinates(traveledTrailPoints), [traveledTrailPoints]);

  return (
    <View style={[styles.frame, style]}>
      <TrackReplayMap
        track={track}
        style={[fixedHeight ? styles.fillMap : styles.map, mapStyle]}
        vehicleMarkers={markers}
        onSelectVehicle={onSelectVehicle}
        previewProgress={previewProgress}
        playhead={active}
        plate={active ? activePosition.plate || "REPLAY" : ""}
      />
      {children}
      {onExpand && (
        <Pressable accessibilityRole="button" accessibilityLabel="Open full-screen map" onPress={onExpand} style={styles.expand}>
          <Ionicons name="expand-outline" size={20} color={colors.text} />
        </Pressable>
      )}
      {caption !== false && caption !== null && (
        <AppText variant="caption" muted style={styles.caption}>
          {caption || `${markers.length} trucks with reported coordinates${onSelectVehicle ? " · Tap a marker for details" : ""}`}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: 22, overflow: "hidden", backgroundColor: colors.surface },
  map: { flex: 0, height: 340, width: "100%" },
  fillMap: { flex: 1, width: "100%" },
  caption: { padding: 12 },
  expand: {
    position: "absolute", top: 12, right: 12, width: 44, height: 44, borderRadius: radius.md,
    backgroundColor: colors.white, alignItems: "center", justifyContent: "center", ...elevation.md,
  },
});
