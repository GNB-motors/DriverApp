/* global requestAnimationFrame, cancelAnimationFrame */
import React, { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SvgXml } from "react-native-svg";
import OsmBasemap from "./OsmBasemap";
import { OSM_ROAD_BACKGROUND, OsmRoadAttribution } from "./osmRoadTiles";
import { INDIA_CORNERS, INDIA_REGION, MARKER_SIZE, fleetOverview, markerHeading } from "./liveMap";
import { clusterVehicles } from "./clustering";
import { truckSvg } from "./truckIcon";
import { TILE_SIZE, closeUpCamera, fitRoute, projectRoutePoint, relativeLongitude, screenPoint } from "./replayTileGeometry";
import useOsmMapGestures from "./useOsmMapGestures";

const center = { ...projectRoutePoint(INDIA_REGION.latitude, INDIA_REGION.longitude), zoom: 5 };
const project = ({ latitude, longitude }) => projectRoutePoint(latitude, longitude);
const latitudeAt = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI;
const corners = (latitude, longitude, latitudeDelta, longitudeDelta) => [
  { latitude: latitude - latitudeDelta / 2, longitude: longitude - longitudeDelta / 2 },
  { latitude: latitude + latitudeDelta / 2, longitude: longitude + longitudeDelta / 2 },
];

const Truck = memo(function Truck({ vehicle, selected }) {
  const heading = markerHeading(vehicle);
  const xml = useMemo(() => truckSvg({ status: vehicle.status, heading, selected }), [vehicle.status, heading, selected]);
  return (
    <>
      <SvgXml xml={xml} width={MARKER_SIZE} height={MARKER_SIZE} />
      {selected && <Text numberOfLines={1} style={styles.plate}>{vehicle.plate}</Text>}
    </>
  );
});

export default forwardRef(function LiveOsmMap({
  vehicles, selectedId, overviewKey, onSelectVehicle, onClearSelection, topInset = 0, bottomInset = 0,
}, ref) {
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [camera, setCamera] = useState(center);
  const current = useRef(camera);
  current.current = camera;
  const animation = useRef(null);
  const queuedFocus = useRef(null);
  const fittedSignature = useRef(null);
  const ready = viewport.width > 0 && viewport.height > 0;
  const stopPan = useCallback(() => {
    if (animation.current != null) cancelAnimationFrame(animation.current);
    animation.current = null;
  }, []);
  useEffect(() => stopPan, [stopPan]);
  const move = useCallback((target, animated = true) => {
    stopPan();
    if (!target) return;
    const start = current.current;
    if (!animated || Math.abs(target.zoom - start.zoom) > 2) {
      setCamera(target);
      return;
    }
    const dx = relativeLongitude(target.x, start.x);
    let from;
    const frame = (now) => {
      from ??= now;
      const progress = Math.min(1, (now - from) / 280);
      const t = 1 - (1 - progress) ** 3;
      setCamera({ x: start.x + dx * t, y: start.y + (target.y - start.y) * t, zoom: start.zoom + (target.zoom - start.zoom) * t });
      animation.current = progress < 1 ? requestAnimationFrame(frame) : null;
    };
    animation.current = requestAnimationFrame(frame);
  }, [stopPan]);
  const fit = useCallback((points, animated, maxZoom = 15) => {
    if (ready) move(fitRoute(points.map(project), viewport, topInset, bottomInset, maxZoom), animated);
  }, [ready, move, viewport, topInset, bottomInset]);
  const fitFleet = useCallback((animated) => {
    const points = vehicles.map((v) => v.coordinates);
    if (!points.length) return fit(INDIA_CORNERS, animated);
    if (points.length === 1) {
      const { latitude, longitude } = points[0];
      return fit(corners(latitude, longitude, 0.016, 0.016), animated);
    }
    const { latitude, longitude, latitudeDelta, longitudeDelta } = fleetOverview(points);
    return fit(corners(latitude, longitude, latitudeDelta, longitudeDelta), animated);
  }, [vehicles, fit]);
  const focus = useCallback((vehicle, { closeUp = false } = {}) => {
    if (!ready) { queuedFocus.current = { vehicle, closeUp }; return; }
    const { latitude, longitude } = vehicle.coordinates;
    if (closeUp) {
      fit(corners(latitude, longitude, 0.016, 0.016), true);
    } else {
      const zoom = Math.max(12, current.current.zoom);
      const target = closeUpCamera(latitude, longitude, viewport, topInset, bottomInset, zoom);
      move(target);
    }
  }, [ready, fit, move, viewport, topInset, bottomInset]);
  const signature = useMemo(() => `${overviewKey}:${vehicles.map((v) => v.id).sort().join(",")}`, [overviewKey, vehicles]);
  const selected = vehicles.find((v) => v.id === selectedId);
  useLayoutEffect(() => {
    if (!ready) return;
    const pending = queuedFocus.current;
    queuedFocus.current = null;
    if (selected) {
      if (fittedSignature.current == null || pending?.vehicle.id === selected.id) {
        fittedSignature.current = signature;
        focus(selected, { closeUp: pending?.closeUp });
      }
      return;
    }
    if (fittedSignature.current === signature) return;
    const animated = fittedSignature.current != null;
    fittedSignature.current = signature;
    fitFleet(animated);
  }, [ready, selected, signature, fitFleet, focus]);

  useImperativeHandle(ref, () => ({
    focus,
    showIndia: () => { fittedSignature.current = signature; fit(INDIA_CORNERS, true); },
    showFleet: () => { fittedSignature.current = signature; fitFleet(true); },
  }), [focus, signature, fit, fitFleet]);

  const panHandlers = useOsmMapGestures(current, setCamera, stopPan);
  const items = useMemo(() => {
    if (!ready) return [];
    const scale = TILE_SIZE * 2 ** camera.zoom;
    const halfHeight = viewport.height / (scale * 2);
    const clusters = clusterVehicles(vehicles.filter((v) => v !== selected), {
      latitudeDelta: latitudeAt(camera.y - halfHeight) - latitudeAt(camera.y + halfHeight),
      longitudeDelta: viewport.width * 360 / scale,
    });
    if (selected) clusters.push({ vehicle: selected, coordinates: selected.coordinates });
    return clusters.map((item) => ({ ...item, point: screenPoint(project(item.coordinates), camera, viewport) }));
  }, [ready, camera, vehicles, viewport, selected]);

  return (
    <View style={styles.frame} {...panHandlers} onLayout={({ nativeEvent: { layout: { width, height } } }) =>
      setViewport((prev) => prev.width === width && prev.height === height ? prev : { width, height })}>
      <OsmBasemap camera={camera} viewport={viewport} />
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClearSelection} />
      {items.map((item) => {
        const { point: { x, y } } = item;
        if (x < -40 || x > viewport.width + 40 || y < -40 || y > viewport.height + 40) return null;
        if (item.isCluster) {
          const size = item.count >= 100 ? 50 : item.count >= 10 ? 44 : 38;
          return (
            <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${item.count} trucks`} style={[
              styles.cluster, { left: x - size / 2, top: y - size / 2, width: size, height: size, backgroundColor: item.statusColor },
            ]} onPress={() => fit(item.vehicles.map((v) => v.coordinates), true, Math.min(17, camera.zoom + 2))}>
              <Text style={styles.count}>{item.count > 999 ? "999+" : item.count}</Text>
            </Pressable>
          );
        }
        const isSelected = item.vehicle === selected;
        return (
          <Pressable key={item.vehicle.id} accessibilityRole="button" accessibilityLabel={`${item.vehicle.plate} · ${item.vehicle.status}`}
            onPress={() => onSelectVehicle(item.vehicle)} style={[styles.truck, { left: x - MARKER_SIZE / 2, top: y - MARKER_SIZE / 2, zIndex: isSelected ? 3 : 2 }]}>
            <Truck vehicle={item.vehicle} selected={isSelected} />
          </Pressable>
        );
      })}
      <OsmRoadAttribution topInset={topInset} />
    </View>
  );
});

const styles = StyleSheet.create({
  frame: { ...StyleSheet.absoluteFill, overflow: "hidden", backgroundColor: OSM_ROAD_BACKGROUND },
  truck: { position: "absolute", width: MARKER_SIZE, alignItems: "center" },
  plate: { minWidth: MARKER_SIZE, textAlign: "center", color: "white", fontSize: 10, fontWeight: "700", borderRadius: 6, backgroundColor: "#0C1020", paddingHorizontal: 4, paddingVertical: 3 },
  cluster: { position: "absolute", alignItems: "center", justifyContent: "center", borderWidth: 2.5, borderColor: "white", borderRadius: 25, zIndex: 1 },
  count: { color: "white", fontSize: 14, fontWeight: "800" },
});
