import React from "react";
import { Linking, StyleSheet, Text } from "react-native";

const configuredUrl = process.env.EXPO_PUBLIC_OSM_ROAD_TILE_URL?.trim();
const host = configuredUrl?.match(/^https:\/\/([a-z0-9.-]+)(?::\d+)?\/[^\s]+$/i)?.[1];
const isPublicOsm = /(^|\.)openstreetmap\.org\.?$/i.test(host ?? "");

export const OSM_ROAD_TILE_URL =
  host && !isPublicOsm && ["{z}", "{x}", "{y}"].every((key) => configuredUrl.includes(key))
    ? configuredUrl
    : null;

export const OSM_ROAD_MAX_ZOOM = 18;

export function installOsmRoadMap(map, maps, tileUrl) {
  const mapType = "osm-road";
  map.mapTypes.set(mapType, new maps.ImageMapType({
    name: "OpenStreetMap",
    tileSize: new maps.Size(256, 256),
    maxZoom: OSM_ROAD_MAX_ZOOM,
    getTileUrl({ x, y }, zoom) {
      const size = 2 ** zoom;
      if (y < 0 || y >= size) return "";
      const wrappedX = ((x % size) + size) % size;
      return tileUrl.replace("{z}", zoom).replace("{x}", wrappedX).replace("{y}", y);
    },
  }));
  map.setMapTypeId(mapType);
}

export function OsmRoadAttribution() {
  return (
    <Text
      accessibilityRole="link"
      onPress={() => Linking.openURL("https://www.openstreetmap.org/copyright")}
      style={styles.attribution}
    >
      {"\u00a9 OpenStreetMap contributors"}
    </Text>
  );
}

const styles = StyleSheet.create({
  attribution: {
    position: "absolute",
    top: 6,
    left: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
    backgroundColor: "#ffffff",
    color: "#334155",
    fontSize: 10,
  },
});
