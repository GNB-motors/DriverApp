export const TILE_SIZE = 256;
export const REPLAY_CLOSE_UP_ZOOM = 15;
// Use street-level tiles and a shallow tilt. Scaling regional tiles also scales their labels.
export const REPLAY_FOLLOW_ZOOM = 15;
export const REPLAY_TILT = 11;
export const REPLAY_FOLLOW_PERSPECTIVE = 2800;
export const REPLAY_FOLLOW_TRANSITION_MS = 240;

export function followScreenY(height, top, bottom) {
  const limit = Math.max(0, (height - 90) / 2);
  return (height + Math.min(top, limit) - Math.min(bottom, limit)) / 2;
}

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Normalized Web Mercator coordinates, shared by the XYZ tiles and route overlays.
export function projectRoutePoint(latitude, longitude) {
  const sin = Math.sin(clamp(latitude, -85.05112878, 85.05112878) * Math.PI / 180);
  return {
    x: (longitude + 180) / 360,
    y: 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI),
  };
}

export function relativeLongitude(x, center) {
  return x - center - Math.round(x - center);
}

export function screenPoint(point, camera, viewport) {
  const scale = TILE_SIZE * 2 ** camera.zoom;
  return {
    x: viewport.width / 2 + relativeLongitude(point.x, camera.x) * scale,
    y: viewport.height / 2 + (point.y - camera.y) * scale,
  };
}

export function closeUpCamera(latitude, longitude, viewport, top = 0, bottom = 0, zoom = REPLAY_CLOSE_UP_ZOOM) {
  const point = projectRoutePoint(latitude, longitude);
  const offset = viewport.height / 2 - followScreenY(viewport.height, top, bottom);
  return { x: point.x, y: clamp(point.y + offset / (TILE_SIZE * 2 ** zoom), 0, 1), zoom };
}

export function followReplayCamera(latitude, longitude, heading, speed, viewport, top, bottom) {
  const camera = closeUpCamera(latitude, longitude, viewport, top, bottom, REPLAY_FOLLOW_ZOOM);
  const margin = Math.min(44, viewport.width * 0.12, Math.max(0, viewport.height - top - bottom) * 0.13);
  const lead = margin * clamp((speed || 0) / 20, 0, 1);
  const bearing = (heading || 0) * Math.PI / 180;
  const scale = TILE_SIZE * 2 ** camera.zoom;
  return {
    ...camera,
    x: camera.x + Math.sin(bearing) * lead / scale,
    y: clamp(camera.y - Math.cos(bearing) * lead / scale, 0, 1),
  };
}

export function easeFollowCamera(previous, target) {
  if (!previous) return target;
  const dx = relativeLongitude(target.x, previous.x);
  const dy = target.y - previous.y;
  // A seek or GPS gap should not animate the camera over miles of unrecorded road.
  if (Math.hypot(dx, dy) * TILE_SIZE * 2 ** target.zoom > 96) return target;
  return { ...target, x: previous.x + dx * 0.65, y: previous.y + dy * 0.65 };
}

export function fitRoute(points, viewport, top, bottom, maxZoom) {
  if (!points.length) return null;
  const anchor = points[0].x;
  let minX = anchor;
  let maxX = anchor;
  let minY = points[0].y;
  let maxY = minY;
  for (const point of points) {
    const x = anchor + relativeLongitude(point.x, anchor);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
  }
  const maxInset = Math.max(0, (viewport.height - 90) / 2);
  const topPad = Math.min(top + 30, maxInset);
  const bottomPad = Math.min(bottom + 30, maxInset);
  const candidates = [
    maxX > minX ? (viewport.width - 60) / (maxX - minX) : Infinity,
    maxY > minY ? (viewport.height - topPad - bottomPad) / (maxY - minY) : Infinity,
  ];
  const zoom = clamp(Math.log2(Math.max(1, Math.min(...candidates)) / TILE_SIZE), 2, maxZoom);
  return {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2 + (bottomPad - topPad) / (2 * TILE_SIZE * 2 ** zoom),
    zoom,
  };
}

export function visibleTiles(camera, viewport, pixelRatio = 1) {
  // Use the closest tile level so fractional fit/pinch zooms don't stretch a low-detail raster.
  const z = Math.round(camera.zoom);
  const count = 2 ** z;
  const size = TILE_SIZE * 2 ** (camera.zoom - z);
  const left = camera.x * count - viewport.width / (2 * size);
  const top = camera.y * count - viewport.height / (2 * size);
  const right = left + viewport.width / size;
  const bottom = Math.min(count, top + viewport.height / size);
  const snap = (value) => Math.round(value * pixelRatio) / pixelRatio;
  const tiles = [];
  for (let y = Math.max(0, Math.floor(top)); y < bottom; y += 1) {
    for (let x = Math.floor(left); x < right; x += 1) {
      const tileLeft = snap((x - left) * size);
      const tileTop = snap((y - top) * size);
      tiles.push({
        key: `${z}/${x}/${y}`, z, x: ((x % count) + count) % count, y,
        left: tileLeft, top: tileTop,
        width: snap((x + 1 - left) * size) - tileLeft,
        height: snap((y + 1 - top) * size) - tileTop,
      });
    }
  }
  return tiles;
}
