import { useLayoutEffect, useMemo, useState } from "react";
import { easeFollowCamera, followReplayCamera } from "./replayTileGeometry";

export default function useReplayFollowCamera(active, playhead, viewport, topInset, bottomInset) {
  const { latitude, longitude, heading, speedKmh } = playhead || {};
  const target = useMemo(() => active && viewport.width > 0 && viewport.height > 0
    ? followReplayCamera(latitude, longitude, heading, speedKmh, viewport, topInset, bottomInset) : null,
  [active, latitude, longitude, heading, speedKmh, viewport, topInset, bottomInset]);
  const [camera, setCamera] = useState(null);
  useLayoutEffect(() => {
    setCamera((previous) => target ? easeFollowCamera(previous, target) : null);
  }, [target]);
  return target ? camera || target : null;
}
