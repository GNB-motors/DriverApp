import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Path, SvgXml } from "react-native-svg";
import { truckSvg } from "./truckIcon";
import { OSM_ROAD_BACKGROUND, OsmRoadAttribution } from "./osmRoadTiles";
import OsmBasemap from "./OsmBasemap";
import useOsmMapGestures from "./useOsmMapGestures";
import useReplayFollowCamera from "./useReplayFollowCamera";
import {
  REPLAY_FOLLOW_PERSPECTIVE,
  REPLAY_FOLLOW_TRANSITION_MS, REPLAY_TILT,
  closeUpCamera, fitRoute, projectRoutePoint, screenPoint,
} from "./replayTileGeometry";
import { EVENT_STYLES, REPLAY_ROUTE, REPLAY_TRAVELLED, SEGMENT_STYLES, STOP_STYLES, formatDuration, travelledRuns } from "./trackModel";
import { markerHeading } from "./liveMap";

const INITIAL_CAMERA = { ...projectRoutePoint(21.2514, 81.6296), zoom: 5 };
const EMPTY = [];
function linePath(coords, toScreen) {
  return coords.map(({ latitude, longitude }, index) => {
    const p = toScreen(latitude, longitude);
    return `${index ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  }).join(" ");
}

export default function TrackReplayMap({
  track, mode = "trail", playhead = null, plate = "", follow3D = false, topInset = 0, bottomInset = 0,
  openingPoint, fitRequest = 0, tileReload = 0, onSelectStop, style,
  vehicleMarkers = EMPTY, previewProgress = EMPTY, onSelectVehicle,
}) {
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const { latitude: openingLat, longitude: openingLng } = openingPoint || {};
  const [camera, setCamera] = useState(null);
  const insets = useRef({ topInset, bottomInset });
  insets.current = { topInset, bottomInset };
  const previousFitRequest = useRef(fitRequest);
  const replay = mode === "replay";
  const tilted = replay && follow3D && Boolean(playhead);
  const hasLayout = viewport.width > 0 && viewport.height > 0;
  const routeCamera = useMemo(() => {
    if (!hasLayout) return null;
    const points = (track?.boundsPoints || track?.points || []).map(({ lat, lng }) => projectRoutePoint(lat, lng));
    const { topInset: top, bottomInset: bottom } = insets.current;
    return fitRoute(points, viewport, top, bottom, 15);
  }, [track, viewport, hasLayout]);
  const openingCamera = useMemo(() => {
    if (!hasLayout || !Number.isFinite(openingLat) || !Number.isFinite(openingLng)) return null;
    const { topInset: top, bottomInset: bottom } = insets.current;
    return closeUpCamera(openingLat, openingLng, viewport, top, bottom);
  }, [openingLat, openingLng, viewport, hasLayout]);
  const initialCamera = (replay ? routeCamera : openingCamera) || routeCamera || openingCamera || INITIAL_CAMERA;
  const flatCamera = camera || initialCamera;
  const currentCamera = useRef(flatCamera);
  currentCamera.current = flatCamera;
  const [perspective] = useState(() => new Animated.Value(tilted ? 1 : 0));
  const heading = Math.round((playhead?.heading || 0) / 5) * 5;

  useLayoutEffect(() => {
    if (!hasLayout) return;
    if (tilted) return;
    const fitWholeRoute = previousFitRequest.current !== fitRequest;
    previousFitRequest.current = fitRequest;
    setCamera(fitWholeRoute && routeCamera ? routeCamera : initialCamera);
  }, [fitRequest, hasLayout, initialCamera, routeCamera, tilted]);

  useEffect(() => {
    const animation = Animated.timing(perspective, {
      toValue: tilted ? 1 : 0, duration: REPLAY_FOLLOW_TRANSITION_MS,
      easing: Easing.inOut(Easing.cubic), useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [perspective, tilted]);

  const panHandlers = useOsmMapGestures(currentCamera, setCamera);

  const followCamera = useReplayFollowCamera(tilted, playhead, viewport, topInset, bottomInset);
  const drawCamera = followCamera || flatCamera;
  const toScreen = useMemo(() => (lat, lng) => screenPoint(projectRoutePoint(lat, lng), drawCamera, viewport), [drawCamera, viewport]);
  const base = useMemo(() => (track?.runs || []).map((run) => ({
    key: run.key,
    d: linePath(run.coords, toScreen),
    tone: replay && run.kind !== "GAP" ? REPLAY_ROUTE : SEGMENT_STYLES[run.kind] || SEGMENT_STYLES.UNKNOWN,
  })), [track, toScreen, replay]);
  const progress = replay ? travelledRuns(track, playhead) : [];
  const stops = useMemo(() => (track?.stops || []).filter(({ lat, lng }) => lat != null && lng != null), [track]);
  const events = useMemo(() => (track?.events || [])
    .filter(({ lat, lng, kind }) => lat != null && lng != null && kind !== "GPS_GAP").slice(0, 150), [track]);
  const points = track?.points || [];
  const moving = (playhead?.speedKmh || 0) > 3;
  const icon = useMemo(() => truckSvg({ status: moving ? "moving" : "stopped", heading, selected: true }), [moving, heading]);
  const shownTruck = playhead || openingPoint;
  const truckPosition = shownTruck ? toScreen(shownTruck.latitude, shownTruck.longitude) : null;
  const planeStyle = useMemo(() => ({
    transform: [
      { perspective: REPLAY_FOLLOW_PERSPECTIVE },
      { rotateX: perspective.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${REPLAY_TILT}deg`] }) },
    ],
  }), [perspective]);
  const uprightTruck = useMemo(() => ({
    transform: [{ rotateX: perspective.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${-REPLAY_TILT}deg`] }) }],
  }), [perspective]);

  return (
    <View
      onLayout={({ nativeEvent: { layout: { width, height } } }) =>
        setViewport((previous) => previous.width === width && previous.height === height ? previous : { width, height })}
      style={[styles.frame, style]}
      {...(tilted ? {} : panHandlers)}
    >
      {hasLayout && (
        <>
          <Animated.View style={[StyleSheet.absoluteFill, planeStyle]}>
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <OsmBasemap camera={drawCamera} viewport={viewport} reload={tileReload} />
              <Svg width={viewport.width} height={viewport.height}>
                {base.map(({ key, d, tone }) => (
                  <Path key={key} d={d} stroke={tone.color} strokeWidth={tone.width} strokeDasharray={tone.dash} strokeLinecap="round" fill="none" />
                ))}
                {progress.map((run) => (
                  <Path key={`played-${run.key}`} d={linePath(run.coords, toScreen)} stroke={REPLAY_TRAVELLED.color}
                    strokeWidth={run.gap ? 2 : REPLAY_TRAVELLED.width} strokeDasharray={run.gap ? SEGMENT_STYLES.GAP.dash : undefined}
                    strokeLinecap="round" fill="none" />
                ))}
                {previewProgress.length > 1 && <Path d={linePath(previewProgress, toScreen)} stroke="#218653" strokeWidth={5} strokeLinecap="round" fill="none" />}
              </Svg>
              {events.map((event) => {
                const p = toScreen(event.lat, event.lng);
                const tone = EVENT_STYLES[event.kind] || EVENT_STYLES.GPS_GAP;
                return <View key={`${event.kind}-${event.atMs}`} style={[styles.eventDot, { left: p.x - 5, top: p.y - 5, backgroundColor: tone.color }]} />;
              })}
              {points.length > 0 && [
                { point: points[0], label: "START", color: "#16A34A" },
                ...(points.length > 1 ? [{ point: points[points.length - 1], label: "END", color: "#DC2626" }] : []),
              ].map(({ point, label, color }) => {
                const p = toScreen(point.lat, point.lng);
                return <Text key={label} style={[styles.flag, { left: p.x - 24, top: p.y - 23, backgroundColor: color }]}>{label}</Text>;
              })}
            </View>
            {stops.map((stop, index) => {
              const p = toScreen(stop.lat, stop.lng);
              const tone = STOP_STYLES[stop.reason] || STOP_STYLES.UNEXPLAINED;
              return (
                <Pressable key={stop.id} accessibilityRole="button" accessibilityLabel={`${stop.placeName || tone.label}, ${formatDuration(stop.durationMin)}`}
                  onPress={() => onSelectStop?.(stop, index)} hitSlop={7}
                  style={[styles.stop, { left: p.x - 10, top: p.y - 10, backgroundColor: tone.color }]}>
                  <Ionicons name={tone.icon} size={11} color="white" />
                </Pressable>
              );
            })}
            {vehicleMarkers.map((vehicle) => {
              const p = toScreen(vehicle.coordinates.latitude, vehicle.coordinates.longitude);
              return (
                <Pressable key={vehicle.id} accessibilityRole="button" accessibilityLabel={vehicle.plate}
                  onPress={() => onSelectVehicle?.(vehicle)} style={[styles.truck, { left: p.x - 28, top: p.y - 28 }]}>
                  <SvgXml xml={truckSvg({ status: vehicle.status, heading: markerHeading(vehicle) })} width={56} height={56} />
                  {vehicle.plate && <Text numberOfLines={1} style={styles.plate}>{vehicle.plate}</Text>}
                </Pressable>
              );
            })}
            {truckPosition && (
              <Animated.View pointerEvents="none" style={[styles.truck, uprightTruck, { left: truckPosition.x - 28, top: truckPosition.y - 28 }]}>
                <SvgXml xml={icon} width={56} height={56} />
                {plate ? <Text numberOfLines={1} style={styles.plate}>{plate}</Text> : null}
              </Animated.View>
            )}
          </Animated.View>
        </>
      )}
      <OsmRoadAttribution topInset={topInset} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, overflow: "hidden", backgroundColor: OSM_ROAD_BACKGROUND },
  stop: {
    position: "absolute", width: 20, height: 20, borderRadius: 10,
    borderWidth: 2, borderColor: "white", alignItems: "center", justifyContent: "center",
  },
  eventDot: { position: "absolute", width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: "white" },
  flag: { position: "absolute", width: 48, borderRadius: 5, color: "white", fontSize: 10, fontWeight: "700", textAlign: "center", paddingVertical: 3 },
  truck: { position: "absolute", width: 56, alignItems: "center" },
  plate: { fontSize: 9, fontWeight: "700", color: "#172033", backgroundColor: "white", textAlign: "center" },
});
