/* eslint-env browser */
import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { View, StyleSheet } from "react-native";
import { GoogleMap, MarkerF, useJsApiLoader } from "@react-google-maps/api";
import { AppText, colors } from "../../components/ui";
import {
  INDIA_BOUNDS,
  LIVE_MAP_STYLE,
  MARKER_SIZE,
  fleetOverview,
  markerHeading,
} from "./liveMap";
import { truckSvg } from "./truckIcon";
const mapStyle = { width: "100%", height: "100%" };
const FOCUS_ZOOM = 8;
const EDGE = 24;
const padding = (top, bottom) => ({
  top: top + EDGE,
  right: EDGE,
  bottom: bottom + EDGE,
  left: EDGE,
});
function markerIcon(vehicle, selected) {
  const svg = truckSvg({
    status: vehicle.status,
    heading: markerHeading(vehicle),
    selected,
    shadow: true,
  });
  const half = MARKER_SIZE / 2;
  const { maps } = window.google;
  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new maps.Size(MARKER_SIZE, MARKER_SIZE),
    anchor: new maps.Point(half, half),
    labelOrigin: new maps.Point(half, MARKER_SIZE + 6),
  };
}
const LiveFleetMap = forwardRef(function LiveFleetMap(
  {
    vehicles,
    selectedId,
    onSelectVehicle,
    onClearSelection,
    satellite = false,
    topInset = 0,
    bottomInset = 0,
  },
  ref,
) {
  const key =
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ||
    "AIzaSyBTdzCwl2NZxdXjQP9chBV5F7FxKj3triA";
  const { isLoaded, loadError } = useJsApiLoader({
    id: "driver-app-google-maps",
    googleMapsApiKey: key || "",
  });
  const map = useRef(null);
  const intro = useRef(null);
  const [mapReady, setMapReady] = useState(false);
  const lastFittedSignature = useRef(null);
  useEffect(() => () => clearTimeout(intro.current), []);
  const fitWebFleet = useMemo(
    () => (list) => {
      if (!map.current) return;
      const coords = (list || []).map((v) => v.coordinates).filter(Boolean);
      if (!coords.length) {
        map.current.fitBounds(INDIA_BOUNDS, padding(topInset, bottomInset));
        return;
      }
      if (coords.length === 1) {
        map.current.panTo({ lat: coords[0].latitude, lng: coords[0].longitude });
        map.current.setZoom(12);
        return;
      }
      const overview = fleetOverview(coords);
      if (!overview) return;
      const halfLat = overview.latitudeDelta / 2;
      const halfLng = overview.longitudeDelta / 2;
      map.current.fitBounds(
        {
          south: overview.latitude - halfLat,
          north: overview.latitude + halfLat,
          west: overview.longitude - halfLng,
          east: overview.longitude + halfLng,
        },
        padding(topInset, bottomInset),
      );
    },
    [topInset, bottomInset],
  );
  const vehicleSignature = useMemo(
    () =>
      vehicles
        .map((v) => String(v.id))
        .sort()
        .join(","),
    [vehicles],
  );
  useEffect(() => {
    if (!mapReady || !map.current || !vehicles.length) return;
    if (lastFittedSignature.current === vehicleSignature) return;
    lastFittedSignature.current = vehicleSignature;
    clearTimeout(intro.current);
    intro.current = setTimeout(() => fitWebFleet(vehicles), 150);
  }, [mapReady, vehicleSignature, vehicles, fitWebFleet]);
  useImperativeHandle(
    ref,
    () => ({
      showIndia: () =>
        map.current?.fitBounds(INDIA_BOUNDS, padding(topInset, bottomInset)),
      showFleet: () => fitWebFleet(vehicles),
      focus: ({ coordinates }) => {
        if (!map.current) return;
        map.current.panTo({
          lat: coordinates.latitude,
          lng: coordinates.longitude,
        });
        if (map.current.getZoom() < FOCUS_ZOOM) map.current.setZoom(FOCUS_ZOOM);
      },
    }),
    [vehicles, topInset, bottomInset, fitWebFleet],
  );
  const message = !key
    ? "Google Maps key is not configured for this web app."
    : loadError
      ? "Google Maps could not load. Check the map key and allowed website address."
      : !isLoaded
        ? "Loading map…"
        : null;
  if (message)
    return (
      <View style={styles.message}>
        <AppText muted={!loadError} color={loadError ? colors.error : undefined}>
          {message}
        </AppText>
      </View>
    );
  return (
    <View style={StyleSheet.absoluteFill}>
      <GoogleMap
        mapContainerStyle={mapStyle}
        onLoad={(instance) => {
          map.current = instance;
          setMapReady(true);
          if (vehicles.length > 0) {
            lastFittedSignature.current = vehicleSignature;
            intro.current = setTimeout(() => fitWebFleet(vehicles), 150);
          } else {
            lastFittedSignature.current = "";
            instance.fitBounds(INDIA_BOUNDS, padding(topInset, bottomInset));
          }
        }}
        onUnmount={() => {
          map.current = null;
          setMapReady(false);
        }}
        onClick={onClearSelection}
        options={{
          disableDefaultUI: true,
          clickableIcons: false,
          gestureHandling: "greedy",
          mapTypeId: satellite ? "hybrid" : "roadmap",
          styles: satellite ? undefined : LIVE_MAP_STYLE,
        }}
      >
        {vehicles.map((vehicle) => {
          const selected = vehicle.id === selectedId;
          return (
            <MarkerF
              key={vehicle.id}
              position={{
                lat: vehicle.coordinates.latitude,
                lng: vehicle.coordinates.longitude,
              }}
              icon={markerIcon(vehicle, selected)}
              title={`${vehicle.plate} · ${vehicle.status}`}
              label={
                selected
                  ? {
                      text: vehicle.plate,
                      color: colors.text,
                      fontSize: "12px",
                      fontWeight: "700",
                    }
                  : undefined
              }
              zIndex={selected ? 1000 : vehicle.status === "moving" ? 500 : 100}
              onClick={() => onSelectVehicle(vehicle)}
            />
          );
        })}
      </GoogleMap>
    </View>
  );
});
export default LiveFleetMap;
const styles = StyleSheet.create({
  message: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
});
