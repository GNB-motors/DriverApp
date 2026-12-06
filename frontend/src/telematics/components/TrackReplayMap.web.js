/* eslint-env browser */
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import L from "leaflet";
import { attachOsmBasemap } from "./leafletOsmBasemap";
import { truckSvg } from "./truckIcon";
import { markerHeading } from "./liveMap";
import useReplayFollowCamera from "./useReplayFollowCamera";
import { OSM_ROAD_BACKGROUND, OSM_ROAD_MAX_ZOOM, OsmRoadAttribution, OsmRoadUnavailable } from "./osmRoadTiles";
import {
  REPLAY_CLOSE_UP_ZOOM, REPLAY_FOLLOW_PERSPECTIVE,
  REPLAY_FOLLOW_TRANSITION_MS, REPLAY_TILT, TILE_SIZE, closeUpCamera,
} from "./replayTileGeometry";
import {
  EVENT_STYLES, REPLAY_ROUTE, REPLAY_TRAVELLED, SEGMENT_STYLES, STOP_STYLES,
  formatDuration, formatIstTime, travelledRuns,
} from "./trackModel";

const MAX_EVENT_MARKERS = 150;
const EMPTY = [];
const INDIA_CENTER = [21.2514, 81.6296];
const coordinates = ({ latitude, longitude }) => [latitude, longitude];

function line(run, { color, width, dash }, opacity = 0.95) {
  return L.polyline(run.coords.map(coordinates), {
    color, weight: width, opacity, dashArray: dash?.join(" "), interactive: false,
  });
}

function label(text) {
  const node = document.createElement("span");
  node.textContent = text;
  return node;
}

function flag(point, text, color) {
  const node = label(text);
  Object.assign(node.style, {
    display: "block", backgroundColor: color, color: "white", border: "1px solid white",
    borderRadius: "6px", fontSize: "10px", fontWeight: "700", textAlign: "center", lineHeight: "20px",
  });
  return L.marker([point.lat, point.lng], {
    icon: L.divIcon({ className: "", html: node, iconSize: [52, 22], iconAnchor: [26, 22] }),
    title: `${text} · ${formatIstTime(point.tMs)}`,
  });
}

export default function TrackReplayMap({
  track, mode = "trail", playhead = null, plate = "", follow3D = false,
  topInset = 0, bottomInset = 0, openingPoint, fitRequest = 0, tileReload = 0,
  onSelectStop, style, vehicleMarkers = EMPTY, previewProgress = EMPTY, onSelectVehicle,
}) {
  const container = useRef(null);
  const frame = useRef(null);
  const marker = useRef(null);
  const initialOpening = useRef(mode === "replay" ? null : openingPoint);
  const previousFitRequest = useRef(fitRequest);
  const [scene, setScene] = useState(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [tilesUnavailable, setTilesUnavailable] = useState(false);
  const replay = mode === "replay";
  const tilted = replay && follow3D && Boolean(playhead);
  const followCamera = useReplayFollowCamera(tilted, playhead, viewport, topInset, bottomInset);
  const ins = useRef({ topInset, bottomInset });
  ins.current = { topInset, bottomInset };
  const stopSelection = useRef(onSelectStop);
  stopSelection.current = onSelectStop;
  const vehicleSelection = useRef(onSelectVehicle);
  vehicleSelection.current = onSelectVehicle;
  const moving = (playhead?.speedKmh || 0) > 3;
  const heading = Math.round((playhead?.heading || 0) / 5) * 5;
  const { latitude: openingLat, longitude: openingLng } = openingPoint || {};

  useEffect(() => {
    const point = initialOpening.current;
    const map = L.map(container.current, {
      attributionControl: false, zoomControl: false, maxZoom: OSM_ROAD_MAX_ZOOM,
    }).setView(point ? coordinates(point) : INDIA_CENTER, point ? REPLAY_CLOSE_UP_ZOOM : 5);
    const base = L.featureGroup().addTo(map);
    const progress = L.featureGroup().addTo(map);
    const pins = L.featureGroup().addTo(map);
    const vehicles = L.layerGroup().addTo(map);
    setScene({ map, base, progress, pins, vehicles });
    const measure = () => {
      map.invalidateSize({ pan: false });
      const { x: width, y: height } = map.getSize();
      setViewport((current) => current.width === width && current.height === height ? current : { width, height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame.current);
    return () => {
      observer.disconnect();
      marker.current = null;
      map.remove();
    };
  }, []);

  useLayoutEffect(() => {
    if (!scene) return undefined;
    const element = container.current;
    element.style.transition = `transform ${REPLAY_FOLLOW_TRANSITION_MS}ms ease-in-out`;
    element.style.transform = tilted
      ? `rotateX(${REPLAY_TILT}deg)`
      : "none";
    if (tilted) {
      scene.map.dragging.disable();
      scene.map.touchZoom.disable();
      scene.map.scrollWheelZoom.disable();
      scene.map.doubleClickZoom.disable();
    }
    return () => {
      if (!tilted) return;
      scene.map.dragging.enable();
      scene.map.touchZoom.enable();
      scene.map.scrollWheelZoom.enable();
      scene.map.doubleClickZoom.enable();
    };
  }, [scene, tilted]);

  useEffect(() => {
    if (!scene) return undefined;
    return attachOsmBasemap(scene.map, setTilesUnavailable);
  }, [scene, tileReload]);

  useLayoutEffect(() => {
    if (!scene) return;
    if (tilted) return;
    const fitWholeRoute = previousFitRequest.current !== fitRequest;
    previousFitRequest.current = fitRequest;
    const { topInset: top, bottomInset: bottom } = ins.current;
    const viewport = { height: scene.map.getSize().y };
    const hasOpeningPoint = Number.isFinite(openingLat) && Number.isFinite(openingLng);
    if ((!track?.points?.length || (!replay && !fitWholeRoute)) && hasOpeningPoint) {
      const { x, y, zoom } = closeUpCamera(openingLat, openingLng, viewport, top, bottom);
      const scale = TILE_SIZE * 2 ** zoom;
      scene.map.setView(scene.map.unproject([x * scale, y * scale], zoom), zoom, { animate: false });
      return;
    }
    const points = (track?.boundsPoints || track?.points || []).map(({ lat, lng }) => [lat, lng]);
    if (!points.length) return;
    // Leave room for the floating header and playback controls on the full-screen map.
    const verticalPadding = Math.max(0, (scene.map.getSize().y - 100) / 2);
    scene.map.fitBounds(points, {
      paddingTopLeft: [30, Math.min(top + 22, verticalPadding)],
      paddingBottomRight: [30, Math.min(bottom + 22, verticalPadding)],
      maxZoom: 15,
      animate: false,
    });
  }, [scene, track, fitRequest, openingLat, openingLng, replay, tilted]);

  useEffect(() => {
    if (!scene) return;
    scene.base.clearLayers();
    for (const run of track?.runs || []) {
      const style = replay && run.kind !== "GAP" ? REPLAY_ROUTE : SEGMENT_STYLES[run.kind] || SEGMENT_STYLES.UNKNOWN;
      line(run, style, replay && run.kind !== "GAP" ? 0.75 : 0.95).addTo(scene.base).bringToBack();
    }
  }, [scene, track, replay]);

  useEffect(() => {
    if (!scene) return;
    scene.pins.clearLayers();
    const stops = (track?.stops || []).filter(({ lat, lng }) => lat != null && lng != null);
    const events = (track?.events || [])
      .filter(({ lat, lng, kind }) => lat != null && lng != null && kind !== "GPS_GAP")
      .slice(0, MAX_EVENT_MARKERS);
    stops.forEach((stop, index) => {
      const tone = STOP_STYLES[stop.reason] || STOP_STYLES.UNEXPLAINED;
      L.circleMarker([stop.lat, stop.lng], { radius: 9, color: "white", weight: 2, fillColor: tone.color, fillOpacity: 1 })
        .bindTooltip(label(`${stop.placeName || tone.label} · ${formatDuration(stop.durationMin)} · ${formatIstTime(stop.startMs)}–${formatIstTime(stop.endMs)}`))
        .on("click", () => stopSelection.current?.(stop, index))
        .addTo(scene.pins);
    });
    for (const event of events) {
      const tone = EVENT_STYLES[event.kind] || EVENT_STYLES.GPS_GAP;
      L.circleMarker([event.lat, event.lng], { radius: 5, color: "white", weight: 2, fillColor: tone.color, fillOpacity: 1 })
        .bindTooltip(label(`${tone.label} · ${event.text} · ${formatIstTime(event.atMs)}`))
        .addTo(scene.pins);
    }
    const points = track?.points || [];
    if (points.length) flag(points[0], "START", "#16A34A").addTo(scene.pins);
    if (points.length > 1) flag(points[points.length - 1], "END", "#DC2626").addTo(scene.pins);
  }, [scene, track]);

  useEffect(() => {
    if (!scene) return;
    scene.vehicles.clearLayers();
    for (const vehicle of vehicleMarkers) {
      const svg = truckSvg({ status: vehicle.status, heading: markerHeading(vehicle) });
      const icon = L.icon({ iconSize: [56, 56], iconAnchor: [28, 28], iconUrl: `data:image/svg+xml,${encodeURIComponent(svg)}` });
      const pin = L.marker(coordinates(vehicle.coordinates), { icon, title: vehicle.plate })
        .on("click", () => vehicleSelection.current?.(vehicle));
      if (vehicle.plate) pin.bindTooltip(label(vehicle.plate), { permanent: true, direction: "bottom", offset: [0, 17] });
      pin.addTo(scene.vehicles);
    }
  }, [scene, vehicleMarkers]);

  const icon = React.useMemo(() => L.icon({
    iconSize: [56, 56], iconAnchor: [28, 28],
    iconUrl: `data:image/svg+xml,${encodeURIComponent(truckSvg({ status: moving ? "moving" : "stopped", heading, selected: true }))}`,
  }), [moving, heading]);

  useEffect(() => {
    if (!scene) return;
    scene.progress.clearLayers();
    if (previewProgress.length > 1) line({ coords: previewProgress }, { color: "#218653", width: 5 }).addTo(scene.progress);
    const displayedPoint = playhead || openingPoint;
    if (!displayedPoint) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    for (const run of replay ? travelledRuns(track, playhead) : []) {
      const style = run.gap ? { ...SEGMENT_STYLES.GAP, color: REPLAY_TRAVELLED.color } : REPLAY_TRAVELLED;
      line(run, style).addTo(scene.progress);
    }
    const point = coordinates(displayedPoint);
    if (!marker.current) {
      marker.current = L.marker(point, { icon, title: plate, zIndexOffset: 9999 }).addTo(scene.map);
      if (plate) marker.current.bindTooltip(label(plate), { permanent: true, direction: "bottom", offset: [0, 17] });
    } else {
      if (marker.current.options.icon !== icon) marker.current.setIcon(icon);
      marker.current.setLatLng(point);
    }
  }, [scene, track, replay, playhead, openingPoint, icon, plate, previewProgress]);

  useLayoutEffect(() => {
    if (!scene || !followCamera) return;
    const { x, y, zoom } = followCamera;
    const scale = TILE_SIZE * 2 ** zoom;
    const center = scene.map.unproject([x * scale, y * scale], zoom);
    if (scene.map.getZoom() !== zoom) scene.map.setView(center, zoom, { animate: false });
    else scene.map.panTo(center, { animate: false });
  }, [scene, followCamera]);

  return (
    <View style={[styles.frame, style]}>
      <div ref={frame} style={styles.mapFrame}>
        <div ref={container} style={styles.map} />
      </div>
      <OsmRoadAttribution topInset={topInset} />
      {tilesUnavailable && <OsmRoadUnavailable topInset={topInset + 18} />}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, overflow: "hidden", backgroundColor: OSM_ROAD_BACKGROUND },
  mapFrame: { position: "absolute", inset: 0, overflow: "hidden", perspective: REPLAY_FOLLOW_PERSPECTIVE },
  map: { position: "absolute", inset: 0, zIndex: 0, backgroundColor: OSM_ROAD_BACKGROUND },
});
