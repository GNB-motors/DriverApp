import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { FLEET_WEB_TILES, OSM_ROAD_MAX_ZOOM } from "./osmRoadTiles";

export function attachOsmBasemap(map, setTilesUnavailable) {
  let loaded = false;
  setTilesUnavailable(false);
  const layer = L.tileLayer(FLEET_WEB_TILES, { maxZoom: OSM_ROAD_MAX_ZOOM, referrerPolicy: "strict-origin-when-cross-origin" });
  layer
    .on("loading", () => { loaded = false; })
    .on("tileload", () => { loaded = true; setTilesUnavailable(false); })
    .on("load", () => setTilesUnavailable(!loaded))
    .addTo(map);
  return () => { layer.off(); layer.remove(); };
}
