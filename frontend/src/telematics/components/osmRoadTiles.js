import React from "react";
import { Linking, StyleSheet, Text } from "react-native";

// Matches the fleet website's components/map/leafletRoadTiles.js.
export const OSM_ROAD_MAX_ZOOM = 19;
export const OSM_ROAD_BACKGROUND = "#DDD";
export const FLEET_WEB_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const OSM_APP_USER_AGENT = "HighwaySahayak/1.0 (com.gnbedge.driverapp; gnbmotors60@gmail.com)";

export function OsmRoadAttribution({ topInset = 0 }) {
  return (
    <Text
      accessibilityRole="link"
      onPress={() => Linking.openURL("https://www.openstreetmap.org/copyright")}
      style={[styles.attribution, { top: topInset + 6 }]}
    >
      {"\u00a9 OpenStreetMap contributors"}
    </Text>
  );
}

export function OsmRoadUnavailable({ topInset = 0 }) {
  return (
    <Text accessibilityLiveRegion="polite" style={[styles.attribution, { top: topInset + 6 }]}>
      OpenStreetMap tiles unavailable
    </Text>
  );
}

const styles = StyleSheet.create({
  attribution: {
    position: "absolute",
    left: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
    backgroundColor: "#ffffff",
    color: "#334155",
    fontSize: 10,
  },
});
