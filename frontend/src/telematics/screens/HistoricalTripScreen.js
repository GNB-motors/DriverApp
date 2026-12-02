import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../components/ui';
import { useManagerData } from '../context/ManagerDataContext';
import { useRequest, RequestState } from '../components/FormControls';
import FleetMap from '../components/FleetMap';
import { validCoordinate } from '../components/mapGeometry';
import { R, formatInr, formatShortDuration } from '../theme/redesignTheme';
import {
  FlatHeader,
  SectionLabel,
  TonePill,
  VerticalTimeline,
} from '../components/RedesignPrimitives';

function formatTripTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
}

function formatTripDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return '';
  }
}

/**
 * R20: Trip detail screen (route preview -> Route replay, 3 KPI tiles, vertical stops timeline, cost ledger)
 */
export default function HistoricalTripScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { service, branchId, data } = useManagerData();
  const branch = branchId === 'all' ? undefined : branchId;
  const request = useRequest(async () => {
    const [trip, track] = await Promise.all([
      service.getTrip(route.params.id, branch),
      service.getTripTrack(route.params.id, branch),
    ]);
    return { trip, track };
  }, [service, route.params.id, branch]);

  const trip = request.data?.trip;
  const points = request.data?.track?.points?.filter(validCoordinate) || [];
  const markers = points.length
    ? [
        { id: 'start', plate: 'Trip start', coordinates: points[0] },
        { id: 'end', plate: 'Last recorded point', coordinates: points.at(-1) },
      ]
    : [];
  const stops = [
    ...new Map(
      [...(trip?.stops || []), ...(trip?.routeStops || [])].map((stop) => [stop._id, stop]),
    ).values(),
  ];

  const vehicleObj = (data?.vehicles || []).find(
    (v) => String(v.id || v._id) === String(trip?.vehicleId),
  );
  const driverObj = (data?.drivers || []).find(
    (d) => String(d.id || d._id) === String(trip?.driverId),
  );
  const statusStr = String(trip?.status || '').toLowerCase();
  const isDone = statusStr.includes('complete') || statusStr.includes('deliver') || statusStr === 'closed';

  const durationMins =
    trip?.durationMinutes ??
    (trip?.startedAt && trip?.endedAt
      ? Math.max(1, Math.round((new Date(trip.endedAt).getTime() - new Date(trip.startedAt).getTime()) / 60000))
      : null);

  const stopTimeline = stops.map((stop, idx) => ({
    id: stop._id || `stop-${idx}`,
    time: formatTripTime(stop.startAt),
    label: `${stop.place?.name || 'Recorded stop'}${stop.dwellMinutes != null ? ` · ${stop.dwellMinutes} min` : ''}`,
    meta: stop.humanReason?.note || stop.humanReason?.purpose || undefined,
    dotColor: idx === 0 ? R.blue : idx === stops.length - 1 ? R.green : R.muted,
  }));

  const freight = trip?.freightInr ?? trip?.revenueInr ?? null;
  const dieselCost = trip?.dieselCostInr ?? null;
  const tollCost = trip?.tollCostInr ?? null;
  const netMargin =
    freight != null
      ? Number(freight) - (Number(dieselCost || 0) + Number(tollCost || 0))
      : null;

  return (
    <View style={s.screen}>
      <FlatHeader
        title="Trip"
        onBack={() => navigation.goBack()}
        backgroundColor={R.card}
        borderBottom
        right={
          trip ? (
            <TonePill
              tone={isDone ? 'ok' : 'blue'}
              label={isDone ? 'Delivered' : trip.status || 'On road'}
            />
          ) : null
        }
      />

      <ScrollView
        contentContainerStyle={[
          s.body,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <RequestState request={request} />
        {trip ? (
          <>
            {/* Mini Map Card -> Open Route Replay (R20) */}
            <Pressable
              onPress={() =>
                navigation.navigate('Route replay', {
                  vehicleId: trip.vehicleId,
                  plate: vehicleObj?.plate || trip.vehicleRegistration,
                  vehicle: vehicleObj,
                  mode: 'replay',
                })
              }
              accessibilityRole="button"
              style={s.mapCard}
            >
              {points.length > 0 ? (
                <FleetMap
                  vehicles={markers}
                  trailPoints={request.data.track.points}
                  style={{ height: 112 }}
                />
              ) : (
                <View style={s.mapPlaceholder}>
                  <View style={s.mapDot} />
                </View>
              )}
              <View style={s.mapActionChip}>
                <AppText variant="caption" weight="bold" color={R.ink}>
                  See the route ›
                </AppText>
              </View>
            </Pressable>

            {/* Title & Meta */}
            <View style={{ gap: 4 }}>
              <AppText variant="h2" weight="extrabold" color={R.ink} style={{ fontSize: 21, lineHeight: 26 }}>
                {trip.from || 'Origin'} → {trip.to || 'Destination'}
              </AppText>
              <AppText variant="small" color={R.muted}>
                {[
                  vehicleObj?.plate || trip.vehicleRegistration,
                  driverObj?.name || trip.driverName,
                  formatTripDate(trip.startedAt || trip.createdAt),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </AppText>
            </View>

            {/* 3 KPI Cards (R20) */}
            <View style={s.kpiRow}>
              <View style={s.kpiCard}>
                <AppText variant="h3" weight="extrabold" color={R.ink}>
                  {trip.distanceKm != null ? `${Math.round(trip.distanceKm)} km` : '—'}
                </AppText>
                <AppText variant="caption" color={R.muted}>
                  loaded
                </AppText>
              </View>
              <View style={s.kpiCard}>
                <AppText variant="h3" weight="extrabold" color={R.ink}>
                  {durationMins != null ? formatShortDuration(durationMins) : '—'}
                </AppText>
                <AppText variant="caption" color={R.muted}>
                  door to door
                </AppText>
              </View>
              <View style={s.kpiCard}>
                <AppText variant="h3" weight="extrabold" color={R.ink} numberOfLines={1}>
                  {trip.weightTonnes != null ? `${trip.weightTonnes} t` : trip.material || 'Trip'}
                </AppText>
                <AppText variant="caption" color={R.muted} numberOfLines={1}>
                  {trip.weightTonnes != null ? (trip.material || 'load') : 'record'}
                </AppText>
              </View>
            </View>

            {/* Stops Timeline */}
            {stopTimeline.length > 0 ? (
              <View style={s.whiteCard}>
                <SectionLabel title="STOPS" style={{ paddingHorizontal: 0, marginBottom: 8 }} />
                <VerticalTimeline items={stopTimeline} />
              </View>
            ) : null}

            {/* Money On This Trip (if cost fields returned by server) */}
            {freight != null || dieselCost != null || tollCost != null ? (
              <View style={s.moneyCard}>
                <SectionLabel title="MONEY ON THIS TRIP" style={{ paddingHorizontal: 16, paddingTop: 12 }} />
                {freight != null ? (
                  <View style={s.moneyRow}>
                    <AppText variant="body" color={R.ink} style={{ flex: 1 }}>Freight</AppText>
                    <AppText variant="body" weight="bold" color={R.ink}>{formatInr(freight)}</AppText>
                  </View>
                ) : null}
                {dieselCost != null ? (
                  <View style={s.moneyRow}>
                    <AppText variant="body" color={R.ink} style={{ flex: 1 }}>Diesel</AppText>
                    <AppText variant="body" weight="bold" color={R.ink}>− {formatInr(dieselCost)}</AppText>
                  </View>
                ) : null}
                {tollCost != null ? (
                  <View style={s.moneyRow}>
                    <AppText variant="body" color={R.ink} style={{ flex: 1 }}>Toll</AppText>
                    <AppText variant="body" weight="bold" color={R.ink}>− {formatInr(tollCost)}</AppText>
                  </View>
                ) : null}
                {netMargin != null ? (
                  <View style={[s.moneyRow, s.moneyTotalRow]}>
                    <AppText variant="body" weight="bold" color={R.ink} style={{ flex: 1 }}>Left after costs</AppText>
                    <AppText variant="body" weight="extrabold" color={R.greenInk}>{formatInr(netMargin)}</AppText>
                  </View>
                ) : null}
              </View>
            ) : null}

            {trip.erpTripId ? (
              <AppText variant="caption" color={R.muted}>
                ERP trip: {typeof trip.erpTripId === 'object' ? trip.erpTripId.tripNumber || trip.erpTripId._id : trip.erpTripId}
              </AppText>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: R.canvas },
  body: { padding: 16, gap: 12, maxWidth: 680, width: '100%', alignSelf: 'center' },
  mapCard: {
    height: 112,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: R.border,
    overflow: 'hidden',
    backgroundColor: R.mapCanvas,
    position: 'relative',
  },
  mapPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  mapDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: R.green,
    borderWidth: 4,
    borderColor: '#FFFFFF',
  },
  mapActionChip: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiCard: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 18,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
    alignItems: 'center',
    gap: 2,
  },
  whiteCard: {
    borderRadius: 18,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  moneyCard: {
    borderRadius: 18,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
    overflow: 'hidden',
  },
  moneyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  moneyTotalRow: {
    borderTopWidth: 1,
    borderTopColor: R.border,
  },
});
