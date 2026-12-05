export function recordedNumber(value) {
  return value != null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
}

export const tripTime = (value) => value == null ? NaN : new Date(value).getTime();

export function tripDrops(trip) {
  return [trip?.drop, ...(trip?.extraDrops || [])]
    .filter((drop) => Number.isFinite(tripTime(drop?.arrivedAt)))
    .sort((a, b) => tripTime(a.arrivedAt) - tripTime(b.arrivedAt));
}

export function loadedDistance(trip) {
  return recordedNumber(trip?.km?.ladenOdo ?? trip?.km?.laden ?? trip?.distanceKm);
}

function sumKnown(values) {
  const measured = values.map(recordedNumber).filter((value) => value != null);
  return measured.length ? measured.reduce((sum, value) => sum + value, 0) : null;
}

export function tripCosts(trip) {
  const legs = Object.values(trip?.roleEconomics || {}).filter(Boolean);
  const fuel = sumKnown(legs.map((leg) => leg.fuelBasis === 'UNKNOWN' ? null : leg.fuelInr))
    ?? recordedNumber(trip.dieselCostInr);
  const wear = sumKnown(legs.map((leg) => leg.wearInr));
  const fuelMissing = legs.some((leg) => leg.fuelBasis === 'UNKNOWN');
  const full = fuelMissing ? null : recordedNumber(trip.totalCostInr);
  const running = full ?? sumKnown([fuel, wear]);
  return {
    running, fuel, wear,
    partial: running != null && (full == null || trip.fuelPartial === true ||
      legs.some((leg) => ['UNKNOWN', 'PARTIAL'].includes(leg.fuelBasis))),
  };
}

function stopReason(stop) {
  const inferred = stop.purpose?.unexplained ? null : stop.purpose?.top;
  const reason = String(stop.humanReason?.purpose || stop.reason || inferred || '').toUpperCase();
  if (reason && reason !== 'UNEXPLAINED' && reason !== 'UNKNOWN') return reason;
  return stop.place?.siteType === 'TOLL' ? 'TOLL' : 'UNEXPLAINED';
}

function dwellMinutes(record) {
  return recordedNumber(record.durationMin ?? record.dwellMinutes ?? record.dwellMin)
    ?? minutesBetween(record.startAt ?? record.arrivedAt, record.endAt ?? record.departedAt);
}

export function minutesBetween(from, to) {
  const difference = tripTime(to) - tripTime(from);
  return Number.isFinite(difference) && difference >= 0 ? difference / 60000 : null;
}

export function tripTimeline(trip, { scope = 'DELIVERY', from, to, tolls } = {}) {
  if (!trip) return [];
  const pickup = trip.pickup;
  const drops = tripDrops(trip);
  const lastDrop = drops.at(-1)?.arrivedAt;
  const cutoff = tripTime(scope === 'DELIVERY' ? lastDrop || to : to);
  const departures = tripTime(pickup?.departedAt || from || trip.startedAt);
  const seen = new Set();
  const rows = [];

  if (pickup?.arrivedAt || pickup?.departedAt) {
    rows.push({
      id: 'pickup', kind: 'LOADING', place: pickup.name || 'Pickup plant',
      startAt: pickup.arrivedAt || pickup.departedAt, endAt: pickup.departedAt,
      playAt: pickup.departedAt, durationMin: trip.durations?.plantMin ?? dwellMinutes(pickup),
      lat: pickup.lat, lng: pickup.lng,
    });
  }
  drops.forEach((drop, index) => {
    rows.push({
      id: `drop-${index}`, kind: 'UNLOADING', place: drop.name || drop.areaName || 'Drop point',
      startAt: drop.arrivedAt, endAt: drop.departedAt,
      durationMin: dwellMinutes(drop), lat: drop.lat, lng: drop.lng,
    });
  });

  const stopLists = [['plant', trip.stops || []], ['route', trip.routeStops || []]];
  for (const [stage, stops] of stopLists) {
    for (const stop of stops) {
      const start = tripTime(stop.startAt);
      if (!Number.isFinite(start)) continue;
      if (stage === 'route' && Number.isFinite(cutoff) && start > cutoff) continue;
      const key = `${start}:${tripTime(stop.endAt)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({
        id: stop._id || key, kind: stopReason(stop), stage,
        place: stop.place?.name || 'Unnamed stop', startAt: stop.startAt, endAt: stop.endAt,
        durationMin: dwellMinutes(stop), note: stop.humanReason?.note || stop.reasonWhy,
        lat: stop.lat, lng: stop.lng,
      });
    }
  }
  for (const pass of tolls?.passes || []) {
    const at = tripTime(pass.at);
    if (!Number.isFinite(at) || (scope === 'DELIVERY' && pass.leg === 'RETURN')) continue;
    if (Number.isFinite(cutoff) && at > cutoff) continue;
    rows.push({
      id: `toll-${pass.placeId || pass.name || ''}-${at}`, kind: 'TOLL', place: pass.name || 'Toll plaza',
      startAt: pass.at, fareInr: pass.fareInr, fareBasis: pass.fareBasis, lat: pass.lat, lng: pass.lng,
    });
  }

  return rows
    .map((row) => ({
      ...row,
      canReplay: Number.isFinite(departures) && tripTime(row.playAt || row.startAt) >= departures,
    }))
    .sort((a, b) => tripTime(a.startAt) - tripTime(b.startAt));
}

export function tripReplayData(track, trip, scope, tolls) {
  const trackPoints = track?.points || [];
  const points = trackPoints.map((point) => ({
    t: point.t ?? point.eventDateTime ?? point.timestamp,
    lat: point.lat ?? point.latitude, lng: point.lng ?? point.longitude,
    speedKmh: point.speedKmh ?? point.speed,
    ign: point.ign ?? point.ignition,
    gap: Boolean(point.break || point.gap),
  })).filter((point) => recordedNumber(point.lat) != null && recordedNumber(point.lng) != null);
  const primaryKind = trip?.leg === 'REPOSITION' ? 'REPOSITION' : 'LADEN';
  const stops = trip ? tripTimeline(trip, { scope, from: track?.from, to: track?.to, tolls })
    .filter((row) => row.canReplay && row.stage !== 'plant')
    .map((row) => ({ ...row, reason: row.kind, reasonWhy: row.note, place: { name: row.place } })) : undefined;
  const segments = [
    { kind: primaryKind, fromT: track?.from, toT: track?.deliveryTo || track?.to },
    { kind: 'EMPTY', fromT: track?.deliveryTo, toT: track?.returnTo },
  ];
  return { points, stops, segments, downsampled: track?.sampled, rawCount: track?.totalCount };
}
