import { useMemo } from "react";
import { PanResponder } from "react-native";
import { OSM_ROAD_MAX_ZOOM } from "./osmRoadTiles";
import { TILE_SIZE, clamp } from "./replayTileGeometry";

function pinchDistance(touches) {
  if (touches.length < 2) return 0;
  return Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY);
}

export default function useOsmMapGestures(currentCamera, setCamera, onStart) {
  return useMemo(() => {
    let start;
    const anchor = (event, { dx, dy }) => {
      start = { camera: currentCamera.current, dx, dy, distance: pinchDistance(event.nativeEvent.touches) };
    };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, state) => state.numberActiveTouches > 1 || Math.hypot(state.dx, state.dy) > 5,
      onPanResponderGrant: (event, state) => {
        onStart?.();
        anchor(event, state);
      },
      onPanResponderMove: (event, state) => {
        const distance = pinchDistance(event.nativeEvent.touches);
        if (Boolean(distance) !== Boolean(start.distance)) anchor(event, state);
        const zoom = clamp(start.camera.zoom + (distance ? Math.log2(distance / start.distance) : 0), 2, OSM_ROAD_MAX_ZOOM);
        const scale = TILE_SIZE * 2 ** zoom;
        setCamera({ zoom, x: start.camera.x - (state.dx - start.dx) / scale, y: clamp(start.camera.y - (state.dy - start.dy) / scale, 0, 1) });
      },
    }).panHandlers;
  }, [currentCamera, setCamera, onStart]);
}
