import { buildTrack } from '../../components/trackModel';
import { loadedDistance, tripCosts, tripDrops, tripReplayData, tripTimeline } from '../tripDetails';

const at = (time) => `2026-11-18T${time}:00.000Z`;
const trip = {
  pickup: { name: 'Plant', departedAt: at('08:00'), dwellMin: 35 },
  drop: { name: 'First drop', arrivedAt: at('10:00') },
  extraDrops: [{ name: 'Last drop', arrivedAt: at('11:00') }],
  km: { laden: 70, ladenOdo: 72, return: 38 },
  routeStops: [
    { _id: 'fuel', startAt: at('09:00'), endAt: at('09:15'), dwellMinutes: 15, humanReason: { purpose: 'FUEL' } },
    { _id: 'rest', startAt: at('12:00'), endAt: at('12:10'), dwellMinutes: 10 },
  ],
};

test('keeps later drops in the loaded run and adds return stops and tolls only to the full journey', () => {
  const tolls = { passes: [{ placeId: 'toll', at: at('11:45'), leg: 'RETURN', name: 'Return toll', fareInr: 65 }] };
  expect(tripDrops(trip).at(-1).name).toBe('Last drop');
  expect(loadedDistance(trip)).toBe(72);
  expect(tripTimeline(trip, { tolls }).map((row) => row.kind)).toEqual(['LOADING', 'FUEL', 'UNLOADING', 'UNLOADING']);
  const full = tripTimeline(trip, { scope: 'JOURNEY', to: at('13:00'), tolls });
  expect(full.at(-2)).toMatchObject({ kind: 'TOLL', fareInr: 65 });
  expect(full.at(-1)).toMatchObject({ id: 'rest', durationMin: 10 });
});

test('replays the trip API GPS shape and preserves recorded gaps and stop durations', () => {
  const raw = {
    from: at('08:00'), to: at('11:00'), deliveryTo: at('11:00'), sampled: true, totalCount: 20,
    points: [
      { eventDateTime: at('08:00'), latitude: 22.1, longitude: 88.1, speed: 10, ignition: true },
      { eventDateTime: at('09:00'), latitude: 22.2, longitude: 88.2, break: true },
      { eventDateTime: at('11:00'), latitude: 22.4, longitude: 88.4 },
    ],
  };
  const track = buildTrack(tripReplayData(raw, trip, 'DELIVERY'));
  expect(track.startMs).toBe(Date.parse(raw.from));
  expect(track.endMs).toBe(Date.parse(raw.to));
  expect(track.points[0]).toMatchObject({ speedKmh: 10, ign: true });
  expect(track.gaps.some(Boolean)).toBe(true);
  expect(track.stops).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'fuel', durationMin: 15 })]));
  expect(track.rawCount).toBe(20);
});

test('keeps unavailable costs unknown and labels a wear-only subtotal partial', () => {
  expect(tripCosts({}).running).toBeNull();
  expect(tripCosts({ totalCostInr: 400, roleEconomics: { laden: { fuelBasis: 'UNKNOWN', wearInr: 120 } } }))
    .toEqual({ running: 120, fuel: null, wear: 120, partial: true });
});
