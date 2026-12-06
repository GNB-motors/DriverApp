import React, { memo, useEffect, useMemo, useState } from "react";
import { Image, PixelRatio, StyleSheet, View } from "react-native";
import { visibleTiles } from "./replayTileGeometry";
import { cachedReplayTile } from "./replayTileCache";

const RoadTile = memo(function RoadTile({ z, x, y, top, left, width, height }) {
  const [localTile, setLocalTile] = useState(null);
  useEffect(() => {
    let mounted = true;
    cachedReplayTile(z, x, y).then((uri) => { if (mounted) setLocalTile(uri); })
      .catch(() => { if (mounted) setLocalTile(null); });
    return () => { mounted = false; };
  }, [z, x, y]);
  if (!localTile) return null;
  return (
    <Image
      source={{ uri: localTile }}
      style={{ position: "absolute", top, left, width, height }}
      resizeMode="stretch"
      resizeMethod="scale"
      fadeDuration={0}
    />
  );
});

export default function OsmBasemap({ camera, viewport, reload = 0 }) {
  const tiles = useMemo(() => viewport.width > 0 && viewport.height > 0
    ? visibleTiles(camera, viewport, PixelRatio.get()) : [], [camera, viewport]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {tiles.map(({ key, ...tile }) => <RoadTile key={`${reload}:${key}`} {...tile} />)}
    </View>
  );
}

