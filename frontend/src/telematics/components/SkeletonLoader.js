import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Skeleton } from '../../components/ui/Skeleton';
import { R } from '../theme/redesignTheme';

/**
 * Reusable pulsing skeleton card list for operational queues, logs, drivers,
 * trips, maintenance, khata, documents, and staff directories.
 */
export function CardListSkeleton({
  count = 4,
  showStats = false,
  statCount = 3,
  showSearch = false,
  style,
}) {
  return (
    <View style={[s.wrap, style]}>
      {showStats ? (
        <View style={s.statsRow}>
          {Array.from({ length: statCount }).map((_, i) => (
            <View key={i} style={s.statCard}>
              <Skeleton width="55%" height={11} borderRadius={4} />
              <Skeleton width="72%" height={20} borderRadius={6} />
            </View>
          ))}
        </View>
      ) : null}

      {showSearch ? (
        <View style={s.filterWrap}>
          <Skeleton width="100%" height={44} borderRadius={14} />
          <View style={s.chipRow}>
            <Skeleton width={68} height={32} borderRadius={99} />
            <Skeleton width={84} height={32} borderRadius={99} />
            <Skeleton width={76} height={32} borderRadius={99} />
          </View>
        </View>
      ) : null}

      {Array.from({ length: count }).map((_, idx) => (
        <View key={idx} style={s.card}>
          <View style={s.cardRow}>
            <Skeleton width={44} height={44} borderRadius={13} />
            <View style={s.cardLines}>
              <Skeleton width={idx % 2 === 0 ? '64%' : '54%'} height={15} borderRadius={5} />
              <Skeleton width={idx % 2 === 0 ? '44%' : '52%'} height={12} borderRadius={4} />
            </View>
            <Skeleton width={56} height={24} borderRadius={99} />
          </View>
          <View style={s.cardFooter}>
            <Skeleton width="36%" height={11} borderRadius={4} />
            <Skeleton width="28%" height={11} borderRadius={4} />
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Skeleton layout for Home (Hero KPI summary + enlarged 2x2 tiles + triage list).
 */
export function HomeSkeleton({ style }) {
  return (
    <View style={[s.wrap, style]}>
      <View style={s.heroSkeleton}>
        <Skeleton width="42%" height={12} borderRadius={4} style={s.heroLightBar} />
        <View style={s.heroKpiRow}>
          <View style={s.heroKpiCol}>
            <Skeleton width={54} height={28} borderRadius={6} style={s.heroLightBar} />
            <Skeleton width={62} height={11} borderRadius={4} style={s.heroLightBar} />
          </View>
          <View style={s.heroKpiCol}>
            <Skeleton width={68} height={28} borderRadius={6} style={s.heroLightBar} />
            <Skeleton width={58} height={11} borderRadius={4} style={s.heroLightBar} />
          </View>
          <View style={s.heroKpiCol}>
            <Skeleton width={48} height={28} borderRadius={6} style={s.heroLightBar} />
            <Skeleton width={50} height={11} borderRadius={4} style={s.heroLightBar} />
          </View>
        </View>
      </View>

      <View style={s.gridWrap}>
        {[0, 1].map((row) => (
          <View key={row} style={s.gridRow}>
            {[0, 1].map((col) => (
              <View key={col} style={s.gridTile}>
                <Skeleton width={52} height={52} borderRadius={15} />
                <View style={s.cardLines}>
                  <Skeleton width="76%" height={16} borderRadius={5} />
                  <Skeleton width="58%" height={12} borderRadius={4} />
                </View>
              </View>
            ))}
          </View>
        ))}
      </View>

      <CardListSkeleton count={3} />
    </View>
  );
}

/**
 * Skeleton layout for Live Fleet screen (map canvas + filter pills + truck sheet rows).
 */
export function LiveMapSkeleton({ style }) {
  return (
    <View style={[s.wrap, style]}>
      <Skeleton width="100%" height={240} borderRadius={20} />
      <View style={s.chipRow}>
        <Skeleton width={64} height={32} borderRadius={99} />
        <Skeleton width={82} height={32} borderRadius={99} />
        <Skeleton width={76} height={32} borderRadius={99} />
        <Skeleton width={72} height={32} borderRadius={99} />
      </View>
      <CardListSkeleton count={3} />
    </View>
  );
}

/**
 * Skeleton layout for Owner / Daily Business Report & Trends dashboards.
 */
export function DashboardSkeleton({ cardCount = 4, style }) {
  return (
    <View style={[s.wrap, style]}>
      <View style={s.dateBar}>
        <Skeleton width={32} height={32} borderRadius={10} />
        <Skeleton width={130} height={16} borderRadius={5} />
        <Skeleton width={32} height={32} borderRadius={10} />
      </View>

      <View style={s.card}>
        <Skeleton width="45%" height={13} borderRadius={4} />
        <Skeleton width="78%" height={26} borderRadius={6} />
        <View style={s.gridRow}>
          <Skeleton width="47%" height={56} borderRadius={14} />
          <Skeleton width="47%" height={56} borderRadius={14} />
        </View>
      </View>

      <CardListSkeleton count={cardCount} showStats statCount={2} />
    </View>
  );
}

/**
 * Skeleton layout for detail screens (Vehicle, Driver, Alert, Trip, Action).
 */
export function DetailSkeleton({ style }) {
  return (
    <View style={[s.wrap, style]}>
      <View style={s.card}>
        <Skeleton width="35%" height={12} borderRadius={4} />
        <Skeleton width="68%" height={24} borderRadius={6} />
        <Skeleton width="88%" height={13} borderRadius={4} />
      </View>

      <View style={s.gridRow}>
        <View style={[s.statCard, { minHeight: 78 }]}>
          <Skeleton width="52%" height={12} borderRadius={4} />
          <Skeleton width="74%" height={20} borderRadius={6} />
        </View>
        <View style={[s.statCard, { minHeight: 78 }]}>
          <Skeleton width="48%" height={12} borderRadius={4} />
          <Skeleton width="66%" height={20} borderRadius={6} />
        </View>
      </View>

      <CardListSkeleton count={3} />
    </View>
  );
}

export default function SkeletonLoader({ mode = 'list', ...rest }) {
  if (mode === 'home') return <HomeSkeleton {...rest} />;
  if (mode === 'map') return <LiveMapSkeleton {...rest} />;
  if (mode === 'dashboard') return <DashboardSkeleton {...rest} />;
  if (mode === 'detail') return <DetailSkeleton {...rest} />;
  return <CardListSkeleton {...rest} />;
}

const s = StyleSheet.create({
  wrap: {
    gap: 12,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: R.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: R.border,
    padding: 12,
    gap: 8,
  },
  filterWrap: {
    gap: 10,
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  card: {
    backgroundColor: R.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: R.border,
    padding: 14,
    gap: 12,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cardLines: {
    flex: 1,
    minWidth: 0,
    gap: 8,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  heroSkeleton: {
    backgroundColor: '#DBEAFE',
    borderRadius: 22,
    padding: 18,
    gap: 16,
  },
  heroLightBar: {
    backgroundColor: '#BFDBFE',
  },
  heroKpiRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  heroKpiCol: {
    flex: 1,
    gap: 8,
  },
  gridWrap: {
    gap: 12,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 12,
  },
  gridTile: {
    flex: 1,
    minWidth: 0,
    minHeight: 96,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 20,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
  },
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: R.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: R.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
});
