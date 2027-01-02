/* eslint-env browser */
import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import L from "leaflet";
import { attachOsmBasemap } from "./leafletOsmBasemap";
import { OSM_ROAD_BACKGROUND, OSM_ROAD_MAX_ZOOM, OsmRoadAttribution, OsmRoadUnavailable } from "./osmRoadTiles";
import { INDIA_BOUNDS, INDIA_REGION, MARKER_SIZE, fleetOverview, markerHeading, truckCloseUpBounds } from "./liveMap";
import { truckSvg } from "./truckIcon";

const bounds = ({ south, west, north, east }) => [[south, west], [north, east]];
const padding = (top, bottom) => ({ paddingTopLeft: [30, top + 30], paddingBottomRight: [30, bottom + 30], maxZoom: 15 });

export default forwardRef(function LiveOsmMap({
  vehicles, selectedId, overviewKey, onSelectVehicle, onClearSelection, topInset = 0, bottomInset = 0,
}, ref) {
  const node = useRef(null);
  const clearSelection = useRef(onClearSelection);
  clearSelection.current = onClearSelection;
  const selectedHandler = useRef(onSelectVehicle);
  selectedHandler.current = onSelectVehicle;
  const pending = useRef(null);
  const fittedSignature = useRef(null);
  const [scene, setScene] = useState(null);
  const [tilesUnavailable, setTilesUnavailable] = useState(false);
  const signature = useMemo(() => `${overviewKey}:${vehicles.map((v) => v.id).sort().join(",")}`, [overviewKey, vehicles]);
  const selected = vehicles.find((v) => v.id === selectedId);

  useLayoutEffect(() => {
    const map = L.map(node.current, { attributionControl: false, zoomControl: false, maxZoom: OSM_ROAD_MAX_ZOOM })
      .setView([INDIA_REGION.latitude, INDIA_REGION.longitude], 5);
    const markers = L.layerGroup().addTo(map);
    map.on("click", () => clearSelection.current?.());
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(node.current);
    setScene({ map, markers });
    return () => { observer.disconnect(); map.remove(); };
  }, []);

  const fitFleet = useCallback((animated) => {
    if (!scene) return;
    const points = vehicles.map((v) => v.coordinates);
    let fitBounds = INDIA_BOUNDS;
    if (points.length === 1) fitBounds = truckCloseUpBounds(points[0]);
    else if (points.length > 1) {
      const { latitude, longitude, latitudeDelta, longitudeDelta } = fleetOverview(points);
      fitBounds = {
        south: latitude - latitudeDelta / 2, west: longitude - longitudeDelta / 2,
        north: latitude + latitudeDelta / 2, east: longitude + longitudeDelta / 2,
      };
    }
    scene.map.fitBounds(bounds(fitBounds), { ...padding(topInset, bottomInset), animate: animated });
  }, [scene, vehicles, topInset, bottomInset]);

  const focus = useCallback((vehicle, { closeUp = false } = {}) => {
    if (!scene) { pending.current = { vehicle, closeUp }; return; }
    if (closeUp) {
      scene.map.fitBounds(bounds(truckCloseUpBounds(vehicle.coordinates)), padding(topInset, bottomInset));
      return;
    }
    const { latitude, longitude } = vehicle.coordinates;
    const zoom = Math.max(12, scene.map.getZoom());
    const center = scene.map.project([latitude, longitude], zoom).add([0, (bottomInset - topInset) / 2]);
    scene.map.setView(scene.map.unproject(center, zoom), zoom, { animate: true });
  }, [scene, topInset, bottomInset]);

  useLayoutEffect(() => {
    if (!scene) return;
    const queued = pending.current;
    pending.current = null;
    if (selected) {
      if (fittedSignature.current == null || queued?.vehicle.id === selected.id) {
        fittedSignature.current = signature;
        focus(selected, { closeUp: queued?.closeUp });
      }
      return;
    }
    if (fittedSignature.current === signature) return;
    const animated = fittedSignature.current != null;
    fittedSignature.current = signature;
    fitFleet(animated);
  }, [scene, selected, signature, fitFleet, focus]);

  useEffect(() => scene ? attachOsmBasemap(scene.map, setTilesUnavailable) : undefined, [scene]);

  useEffect(() => {
    if (!scene) return;
    scene.markers.clearLayers();
    for (const vehicle of vehicles) {
      const isSelected = vehicle.id === selectedId;
      const { latitude, longitude } = vehicle.coordinates;
      const svg = truckSvg({ status: vehicle.status, heading: markerHeading(vehicle), selected: isSelected });
      const icon = L.icon({
        iconUrl: `data:image/svg+xml,${encodeURIComponent(svg)}`,
        iconSize: [MARKER_SIZE, MARKER_SIZE], iconAnchor: [MARKER_SIZE / 2, MARKER_SIZE / 2],
      });
      const marker = L.marker([latitude, longitude], {
        icon, title: `${vehicle.plate} · ${vehicle.status}`, zIndexOffset: isSelected ? 3000 : vehicle.status === "moving" ? 500 : 100,
      }).on("click", () => selectedHandler.current?.(vehicle));
      if (isSelected) {
        const plate = document.createElement("span");
        plate.textContent = vehicle.plate;
        marker.bindTooltip(plate, { permanent: true, direction: "bottom", offset: [0, MARKER_SIZE / 2] });
      }
      marker.addTo(scene.markers);
    }
  }, [scene, selectedId, vehicles]);

  useImperativeHandle(ref, () => ({
    focus,
    showIndia: () => {
      if (!scene) return;
      fittedSignature.current = signature;
      scene.map.fitBounds(bounds(INDIA_BOUNDS), padding(topInset, bottomInset));
    },
    showFleet: () => { fittedSignature.current = signature; fitFleet(true); },
  }), [focus, scene, signature, fitFleet, topInset, bottomInset]);

  return (
    <View style={styles.frame}>
      <div ref={node} style={styles.map} />
      <OsmRoadAttribution topInset={topInset} />
      {tilesUnavailable && <OsmRoadUnavailable topInset={topInset + 18} />}
    </View>
  );
});

const styles = StyleSheet.create({
  frame: { ...StyleSheet.absoluteFill, overflow: "hidden", backgroundColor: OSM_ROAD_BACKGROUND },
  map: { position: "absolute", inset: 0, zIndex: 0, backgroundColor: OSM_ROAD_BACKGROUND },
});
