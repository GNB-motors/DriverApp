import { Directory, File, Paths } from "expo-file-system";
import { fetch } from "expo/fetch";
import { FLEET_WEB_TILES, OSM_APP_USER_AGENT } from "./osmRoadTiles";

const pending = new Map();
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

async function loadTile(z, x, y) {
  const dir = new Directory(Paths.cache, "replay-osm");
  dir.create({ idempotent: true, intermediates: true });
  const key = `${z}-${x}-${y}`;
  const image = new File(dir, `${key}.png`);
  const metadata = new File(dir, `${key}.json`);
  let previous;
  if (image.exists && metadata.exists) {
    try { previous = JSON.parse(await metadata.text()); } catch { /* Re-fetch an incomplete cache entry. */ }
    if (previous?.expires > Date.now()) return image.uri;
  }

  const uri = FLEET_WEB_TILES.replace("{z}", z).replace("{x}", x).replace("{y}", y);
  const headers = { "User-Agent": OSM_APP_USER_AGENT };
  if (previous?.etag) headers["If-None-Match"] = previous.etag;
  const response = await fetch(uri, { headers });
  if (response.status !== 304) {
    if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) {
      throw new Error("OpenStreetMap tile unavailable");
    }
    await image.write(await response.arrayBuffer());
  }
  const cacheControl = response.headers.get("cache-control");
  const maxAge = cacheControl?.match(/(?:^|,\s*)max-age=(\d+)/i);
  const expiresHeader = Date.parse(response.headers.get("expires") || "");
  const expires = maxAge
    ? Date.now() + Math.max(0, Number(maxAge[1]) - Number(response.headers.get("age") || 0)) * 1000
    : Number.isFinite(expiresHeader) ? expiresHeader : Date.now() + SEVEN_DAYS_MS;
  await metadata.write(JSON.stringify({ expires, etag: response.headers.get("etag") || previous?.etag }));
  return image.uri;
}

export function cachedReplayTile(z, x, y) {
  const key = `${z}/${x}/${y}`;
  if (!pending.has(key)) {
    pending.set(key, loadTile(z, x, y).finally(() => pending.delete(key)));
  }
  return pending.get(key);
}
