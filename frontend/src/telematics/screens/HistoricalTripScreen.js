import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Button } from '../../components/ui';
import { useManagerData } from '../context/ManagerDataContext';
import { RequestState } from '../components/FormControls';
import TrackReplayMap from '../components/TrackReplayMap';
import { buildTrack, formatDuration, formatIstDateTime, STOP_STYLES } from '../components/trackModel';
import { FlatHeader, TonePill } from '../components/RedesignPrimitives';
import useOwnerRequest from '../hooks/useOwnerRequest';
import {
  loadedDistance, minutesBetween, recordedNumber, tripCosts, tripDrops, tripReplayData, tripTime, tripTimeline,
} from '../services/tripDetails';
import { formatInr, R } from '../theme/redesignTheme';

const DAY_MS = 86400000;
const STATUSES = {
  OPEN: ['On the road', 'blue'], COMPLETE: ['Reached drop', 'ok'],
  CONFIRMED: ['Confirmed', 'ok'], NEEDS_REVIEW: ['Needs answer', 'warn'],
  DISMISSED: ['Dismissed', 'neutral'], PLANNED: ['Planned', 'blue'],
  SUPERSEDED: ['Replaced', 'neutral'],
};
const LEG_COLORS = [R.subtle, R.blueLive, R.green, R.amber];
const TRIP_SCOPES = [
  { value: 'DELIVERY', label: 'Trip only' },
  { value: 'JOURNEY', label: 'Include return' },
];
const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const km = (value) => recordedNumber(value) == null ? null : `${number.format(value)} km`;
const duration = (value) => recordedNumber(value) == null ? null : formatDuration(Number(value));
const money = (value) => recordedNumber(value) == null ? null : formatInr(value);
const when = (value) => Number.isFinite(tripTime(value)) ? formatIstDateTime(tripTime(value)) : null;
const named = (value) => value ? String(value).replace(/_/g, ' ').toLowerCase().replace(/^./, (letter) => letter.toUpperCase()) : null;
const labelForStop = (row) => row.kind === 'TOLL' ? 'Toll plaza' : STOP_STYLES[row.kind]?.label || named(row.kind) || 'Stop';

function Section({ icon, title, children }) {
  return (
    <View style={s.section}>
      <View style={s.sectionHeading}>
        <Ionicons name={icon} size={19} color={R.blue} />
        <AppText variant="h3" weight="bold" color={R.ink} style={s.copy}>{title}</AppText>
      </View>
      {children}
    </View>
  );
}

function Facts({ items, wide = false }) {
  return (
    <View style={[s.facts, wide && s.factsWide]}>
      {items.map(([label, value, note]) => (
        <View key={label} style={[s.fact, wide && s.factWide]}>
          <AppText variant="caption" weight="semibold" color={R.muted}>{label}</AppText>
          <AppText variant="body" weight="bold" color={R.ink}>{value ?? 'Not recorded'}</AppText>
          {note ? <AppText variant="caption" color={R.muted}>{note}</AppText> : null}
        </View>
      ))}
    </View>
  );
}

function DetailRows({ items }) {
  return items.filter(([, value]) => value != null && value !== '').map(([label, value]) => (
    <View key={label} style={s.detailRow}>
      <AppText variant="small" color={R.muted} style={s.detailLabel}>{label}</AppText>
      <AppText variant="small" weight="semibold" color={R.ink} style={s.detailValue}>{value}</AppText>
    </View>
  ));
}

function TimelineItem({ row, replay }) {
  const icon = STOP_STYLES[row.kind] || STOP_STYLES.UNEXPLAINED;
  const time = [when(row.startAt), when(row.endAt)].filter(Boolean).join(' ? ');
  return (
    <View style={s.timelineRow}>
      <View style={s.timelineIcon}>
        <Ionicons name={row.kind === 'TOLL' ? 'receipt-outline' : icon.icon} size={18} color={row.kind === 'TOLL' ? R.blue : icon.color} />
      </View>
      <View style={s.copy}>
        <AppText variant="caption" weight="bold" color={R.blue}>
          {row.stage === 'plant' ? `At plant ? ${labelForStop(row)}` : labelForStop(row)}
        </AppText>
        <AppText variant="body" weight="bold" color={R.ink}>{row.place}</AppText>
        {time ? <AppText variant="small" color={R.muted}>{time}</AppText> : null}
        {row.note ? <AppText variant="small" color={R.muted}>{row.note}</AppText> : null}
        {row.fareBasis === 'ENTRY' ? <AppText variant="small" color={R.muted}>Fare charged at exit</AppText>
          : row.fareInr != null ? <AppText variant="small" color={R.muted}>{money(row.fareInr)} estimated toll</AppText> : null}
      </View>
      <View style={s.timelineEnd}>
        {row.durationMin != null ? (
          <TonePill tone="neutral" label={duration(row.durationMin)} />
        ) : null}
        {replay && (
          <Pressable accessibilityRole="button" accessibilityLabel={`Replay from ${row.place}`} onPress={replay} style={s.timelinePlay}>
            <Ionicons name="play" size={15} color={R.blue} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

export default function HistoricalTripScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { service, branchId, data } = useManagerData();
  const branch = branchId === 'all' ? undefined : branchId;
  const tripId = route.params?.id;
  const key = `${branchId}:${tripId || ''}`;
  const [scope, setScope] = useState('DELIVERY');
  const [fitRequest, setFitRequest] = useState(0);
  const tripRequest = useOwnerRequest(key, () => tripId ? service.getTrip(tripId, branch) : Promise.resolve(null));
  const routeRequest = useOwnerRequest(`${key}:${scope}`, () =>
    tripId ? service.getTripTrack(tripId, branch, { scope }) : Promise.resolve(null));
  const tolls = useOwnerRequest(`${key}:tolls`, () => tripId ? service.getTripTolls(tripId, branch).catch(() => null) : Promise.resolve(null)).data;
  const sapResult = useOwnerRequest(`${key}:sap`, () => tripId ? service.getTripSap(tripId, branch).catch(() => null) : Promise.resolve(null)).data;
  const trip = tripRequest.data;
  const rawTrack = routeRequest.data;
  const departed = trip?.pickup?.departedAt || trip?.startedAt;
  const drops = useMemo(() => tripDrops(trip), [trip]);
  const lastDrop = drops.at(-1);
  const arrived = lastDrop?.arrivedAt || trip?.endedAt;
  const departureMs = tripTime(trip?.pickup?.arrivedAt || departed);
  const arrivalMs = tripTime(arrived);
  const deviations = useOwnerRequest(`${key}:deviations:${departureMs}:${arrivalMs}`, () => {
    if (!tripId || !Number.isFinite(departureMs)) return Promise.resolve(null);
    const from = departureMs - 20 * DAY_MS;
    const end = Math.max(departureMs, Number.isFinite(arrivalMs) ? arrivalMs : Date.now());
    const to = Math.min(end + DAY_MS, from + 90 * DAY_MS);
    return service.getTripDeviations(tripId, branch, {
      from: new Date(from).toISOString(), to: new Date(to).toISOString(),
    }).catch(() => null);
  }).data?.records || [];
  const track = useMemo(() => rawTrack ? buildTrack(tripReplayData(rawTrack, trip, scope, tolls)) : null, [rawTrack, trip, scope, tolls]);
  const timeline = useMemo(() => tripTimeline(trip, { scope, from: rawTrack?.from, to: rawTrack?.to, tolls }), [trip, scope, rawTrack?.from, rawTrack?.to, tolls]);
  const hasGaps = track?.gaps.some(Boolean);
  const canReplay = (track?.points.length || 0) > 1;
  const canReplayAt = (at) => canReplay && tripTime(at) >= track.startMs && tripTime(at) < track.endMs;
  const vehicle = data?.vehicles?.find((row) => String(row.id ?? row._id) === String(trip?.vehicleId));
  const fallbackDriver = data?.drivers?.find((row) => trip?.driverId && String(row.id ?? row._id) === String(trip.driverId));
  const plate = trip?.registrationNumber || trip?.vehicleRegistration || vehicle?.plate;
  const driver = trip?.driver?.name || [trip?.driver?.firstName, trip?.driver?.lastName].filter(Boolean).join(' ') ||
    trip?.driverName || (trip?.driverResolution?.status !== 'UNAVAILABLE' ? fallbackDriver?.name : null);
  const status = STATUSES[String(trip?.status).toUpperCase()] || [named(trip?.status) || 'Trip', 'neutral'];
  const wide = width >= 720;
  const mapHeight = Math.round(Math.max(285, Math.min(wide ? 490 : 400, height * 0.49)));

  function play(startAt) {
    navigation.push('Route replay', { tripId, vehicleId: trip?.vehicleId, plate, scope, startAt, autoPlay: true, mode: 'replay' });
  }

  const origin = trip?.pickup?.name || trip?.from || 'Pickup unavailable';
  const destination = lastDrop?.name || lastDrop?.areaName || (status[0] === 'On the road' ? 'Drop not reached' : trip?.to) || 'Drop unavailable';
  const movingDuration = minutesBetween(departed, arrived) ?? trip?.durationMinutes;
  const plantDuration = trip?.durations?.plantMin ?? trip?.pickup?.dwellMin;
  const costs = trip ? tripCosts(trip) : null;
  const legs = [
    ['Before loading', recordedNumber(trip?.km?.approachOdo ?? trip?.km?.approach)],
    [trip?.leg === 'REPOSITION' ? 'Plant to plant' : 'Loaded run', loadedDistance(trip)],
    ['Return to plant', recordedNumber(trip?.km?.returnOdo ?? trip?.km?.return)],
    ['Unassigned distance', recordedNumber(trip?.km?.unattributed)],
  ];
  const legTotal = legs.reduce((total, [, value]) => total + Math.max(0, value || 0), 0);
  const sap = sapResult?.sap ?? trip?.sap;
  const erpReference = typeof trip?.erpTripId === 'object' ? trip?.erpTripId?.tripNumber || trip?.erpTripId?._id : trip?.erpTripId;
  const tollFares = tolls?.total?.inr;
  const tollLedger = tolls?.ledger?.totalInr ?? trip?.tollCostInr;
  const runningLabel = costs?.partial ? 'Running cost ? partly measured' : 'Estimated running cost';

  return (
    <View style={s.screen}>
      <FlatHeader title="Trip details" subtitle={plate} onBack={() => navigation.goBack()} backgroundColor={R.card} borderBottom />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[s.body, { paddingBottom: Math.max(insets.bottom + 24, 32) }]}
      >
        <RequestState request={{ ...tripRequest, loading: tripRequest.loading && !trip }} />
        {!tripId && <AppText muted>This trip could not be identified.</AppText>}
        {trip && <>
          <View style={s.hero}>
            <View style={s.heroTop}>
              <View style={s.copy}>
                <AppText variant="caption" weight="bold" color="#D8E1FF">{plate || 'Fleet trip'}</AppText>
                <AppText variant="h2" weight="extrabold" color="#FFFFFF">{origin} ? {destination}</AppText>
              </View>
              <TonePill label={status[0]} tone={status[1]} />
            </View>
            {driver ? <AppText variant="small" color="#D8E1FF">{driver}</AppText> : null}
          </View>

          <View style={s.mapCard}>
            <View style={s.mapHeader}>
              <View style={s.copy}>
                <AppText variant="h3" weight="bold" color={R.ink}>GPS route</AppText>
                <AppText variant="caption" color={R.muted}>
                  {scope === 'JOURNEY' ? 'Trip and recorded return' : 'Plant departure to last recorded drop'}
                </AppText>
              </View>
              {canReplay && (
                <Button label="Replay trip" variant="primary" size="sm" icon="play-circle-outline" fullWidth={false} onPress={() => play()} />
              )}
            </View>
            <View style={s.scopeRow}>
              {TRIP_SCOPES.map(({ value, label }) => {
                const active = value === scope;
                return (
                  <Pressable
                    key={value} accessibilityRole="button" accessibilityState={{ selected: active }}
                    onPress={() => setScope(value)} style={[s.scopeButton, active && s.scopeActive]}
                  >
                    <AppText variant="small" weight="bold" color={active ? R.blue : R.muted}>{label}</AppText>
                  </Pressable>
                );
              })}
            </View>
            <View style={[s.map, { height: mapHeight }]}>
              {track?.points.length ? (
                <>
                  <TrackReplayMap key={scope} track={track} mode="trail" fitRequest={fitRequest} roadPreview />
                  <Pressable style={s.fit} accessibilityRole="button" accessibilityLabel="Fit trip route on map" onPress={() => setFitRequest((value) => value + 1)}>
                    <Ionicons name="scan-outline" size={21} color={R.blue} />
                  </Pressable>
                </>
              ) : (
                <View style={s.mapState}>
                  {routeRequest.loading ? <ActivityIndicator color={R.blue} /> : (
                    <Ionicons name="map-outline" size={28} color={R.muted} />
                  )}
                  <AppText variant="small" muted center>
                    {routeRequest.loading ? 'Loading GPS route?' : routeRequest.error || 'No GPS points recorded for this trip.'}
                  </AppText>
                  {routeRequest.error && (
                    <Button label="Retry route" size="sm" variant="secondary" fullWidth={false} onPress={routeRequest.reload} />
                  )}
                </View>
              )}
            </View>
            {rawTrack?.sampled || hasGaps || (scope === 'JOURNEY' && rawTrack && !rawTrack.returnTo) ? (
              <AppText variant="caption" color={R.muted} style={s.mapNote}>
                {[
                  rawTrack?.sampled && 'Showing sampled GPS points',
                  hasGaps && 'Dashed lines mark GPS gaps',
                  scope === 'JOURNEY' && rawTrack && !rawTrack.returnTo && 'No return recorded',
                ].filter(Boolean).join(' ? ')}
              </AppText>
            ) : null}
          </View>

          <Section title="Trip at a glance" icon="speedometer-outline">
            <Facts wide={wide} items={[
              ['Left plant', when(departed), duration(plantDuration) && `${duration(plantDuration)} at the plant`],
              [drops.length > 1 ? 'Last drop' : 'Arrived at drop', when(arrived), drops.length > 1 ? `${drops.length} drops` : null],
              ['Loaded distance', km(loadedDistance(trip)), [trip.km?.ladenOdo != null ? 'Odometer' : loadedDistance(trip) != null ? 'GPS path' : null, trip.kmPartial && 'Partly measured'].filter(Boolean).join(' ? ')],
              ['Elapsed time', duration(movingDuration), arrived ? 'Departure to last drop' : null],
              ['Driver', driver, trip.driver?.mobileNumber || trip.driver?.phone],
              [runningLabel, money(costs?.running), costs?.running != null ? 'Fuel and wear estimate' : null],
            ]} />
          </Section>

          <Section title="Stops & dwell times" icon="time-outline">
            {timeline.length ? timeline.map((row) => (
              <TimelineItem key={row.id} row={row} replay={row.canReplay && canReplayAt(row.playAt || row.startAt) ? () => play(row.playAt || row.startAt) : undefined} />
            )) : <AppText variant="small" muted>No stops recorded for this trip.</AppText>}
          </Section>

          <Section title="Route & load" icon="git-branch-outline">
            <DetailRows items={[
              ['Loaded at', origin], ['Unloaded at', destination],
              ['Material', trip.material], ['Tonnage', recordedNumber(trip.tonnage ?? trip.weightTonnes) == null ? null : `${number.format(trip.tonnage ?? trip.weightTonnes)} t`],
              ['ERP reference', erpReference],
              ['Usual distance on this route', km(trip.routeLeg?.km?.p50)],
            ]} />
          </Section>

          {legs.some(([, value]) => value != null) && (
            <Section title="Distance by leg" icon="navigate-outline">
              {legTotal > 0 && <View style={s.legBar} accessibilityLabel="Share of measured distance by leg">
                {legs.map(([label, value], index) => value > 0 ? (
                  <View key={label} style={{ flex: value / legTotal, backgroundColor: LEG_COLORS[index] }} />
                ) : null)}
              </View>}
              {legs.map(([label, value], index) => value != null ? (
                <View key={label} style={s.detailRow}>
                  <View style={[s.legDot, { backgroundColor: LEG_COLORS[index] }]} />
                  <AppText variant="small" color={R.muted} style={s.copy}>{label}</AppText>
                  <AppText variant="small" weight="bold" color={R.ink}>{km(value)}</AppText>
                </View>
              ) : null)}
              <DetailRows items={[
                ['Extra distance for fuel', km(trip.km?.fuelDetour)],
                ['Time before loading', duration(trip.durations?.approachMin)],
                ['Time to first drop', drops.length > 1 ? duration(trip.durations?.transitMin) : null],
              ]} />
            </Section>
          )}

          {(costs?.running != null || tollFares != null || tollLedger != null || tolls?.passes?.length || trip.freightInr != null || trip.revenueInr != null) ? (
            <Section title="Trip costs" icon="receipt-outline">
              <DetailRows items={[
                [runningLabel, money(costs?.running)],
                ['Fuel cost', money(costs?.fuel)],
                ['Estimated wear', money(costs?.wear)],
                ['Detected toll plazas', tolls?.passes?.length ? String(tolls.passes.length) : null],
                ['Estimated toll fares', money(tollFares)],
                ['Tolls from bills', money(tollLedger)],
                ['Freight', money(trip.freightInr ?? trip.revenueInr)],
              ]} />
              {tolls?.total?.complete === false || tolls?.basis === 'ROAD_PARTIAL' ? (
                <AppText variant="caption" color={R.muted}>Toll coverage is partial.</AppText>
              ) : null}
            </Section>
          ) : null}

          {sap?.sapKm != null && (
            <Section title="Agreed distance (SAP)" icon="clipboard-outline">
              <DetailRows items={[
                ['Agreed distance', km(sap.sapKm)],
                ['Actual distance on the same basis', km(sap.comparison?.actualKm)],
                ['Difference', km(sap.comparison?.deltaKm)],
                ['Distance basis', named(sap.basis)],
              ]} />
            </Section>
          )}

          {deviations.length > 0 && (
            <Section title="Route deviations" icon="warning-outline">
              {deviations.map((deviation) => (
                <View key={deviation._id || deviation.id} style={s.detailRow}>
                  <View style={s.copy}>
                    <AppText variant="small" weight="bold">{when(deviation.startedAt) || 'Deviation recorded'}</AppText>
                    <AppText variant="caption" color={R.muted}>
                      {[named(deviation.trip?.leg), km(deviation.maxOffKm) && `Up to ${km(deviation.maxOffKm)} off route`].filter(Boolean).join(' ? ')}
                    </AppText>
                  </View>
                  {canReplayAt(deviation.startedAt) && (
                    <Pressable accessibilityRole="button" accessibilityLabel="Replay from this deviation" onPress={() => play(deviation.startedAt)} style={s.timelinePlay}>
                      <Ionicons name="play" size={15} color={R.blue} />
                    </Pressable>
                  )}
                </View>
              ))}
            </Section>
          )}
        </>}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: R.canvas },
  body: { padding: 14, gap: 14, maxWidth: 980, width: '100%', alignSelf: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  hero: { padding: 16, gap: 8, borderRadius: 19, backgroundColor: R.blueDark },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' },
  mapCard: { borderRadius: 19, borderWidth: 1, borderColor: R.border, backgroundColor: R.card, overflow: 'hidden' },
  mapHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: 13 },
  scopeRow: { flexDirection: 'row', padding: 4, marginHorizontal: 13, marginBottom: 10, borderRadius: 10, backgroundColor: R.canvas, gap: 4 },
  scopeButton: { flex: 1, minHeight: 42, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 6, borderRadius: 8 },
  scopeActive: { backgroundColor: R.blueTint },
  map: { backgroundColor: R.mapCanvas, position: 'relative' },
  mapState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, gap: 10 },
  fit: { position: 'absolute', top: 10, right: 10, width: 46, height: 46, borderRadius: 14, backgroundColor: R.card, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: R.border },
  mapNote: { paddingHorizontal: 13, paddingVertical: 9 },
  section: { backgroundColor: R.card, borderColor: R.border, borderWidth: 1, borderRadius: 17, padding: 13, gap: 10 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  factsWide: { columnGap: '1%' },
  fact: { width: '49%', minHeight: 66, backgroundColor: '#F6F8FC', padding: 9, borderRadius: 10, gap: 3 },
  factWide: { width: '32.6%' },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 30, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: R.border, paddingBottom: 6 },
  detailLabel: { flex: 1 },
  detailValue: { flex: 1, textAlign: 'right' },
  legBar: { height: 9, flexDirection: 'row', gap: 2, overflow: 'hidden', borderRadius: 8 },
  legDot: { width: 8, height: 8, borderRadius: 4 },
  timelineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 9, borderRadius: 10, backgroundColor: '#F6F8FC' },
  timelineIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: R.blueTint, justifyContent: 'center', alignItems: 'center' },
  timelineEnd: { alignItems: 'flex-end', gap: 4 },
  timelinePlay: { width: 44, height: 44, borderRadius: 11, backgroundColor: R.blueTint, justifyContent: 'center', alignItems: 'center' },
});
