import { useSafeAreaInsets } from 'react-native-safe-area-context';
import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText, Button, Card } from '../../components/ui';
import {
  displayMetric,
  sectionNames,
  trendPointText,
  trendSections,
} from '../services/ownerReport';
import { friendlyLabel, reportMeta } from '../services/ownerPresentation';

const SIMPLE_SECTION_LABELS = {
  trips: 'Trips & Distance',
  diesel: 'Diesel Fuel',
  adblue: 'AdBlue (DEF)',
  expenses: 'Driver Bills',
  advances: 'Cash Advances',
  tolls: 'Toll Charges',
  register: 'Fuel Register',
  turnaround: 'Plant Waiting Time',
};

const SIMPLE_METRIC_LABELS = {
  'trips.count': 'Completed trips',
  'trips.started': 'Trips started',
  'trips.ladenKm': 'Loaded distance',
  'trips.emptyKm': 'Empty distance',
  'diesel.amount': 'Diesel spend',
  'diesel.litres': 'Diesel filled',
  'adblue.amount': 'AdBlue spend',
  'adblue.litres': 'AdBlue filled',
  'expenses.amount': 'Bills amount',
  'expenses.count': 'Bills count',
  'advances.amount': 'Advances given',
  'advances.count': 'Times given',
  'tolls.knownSubtotal': 'Toll charges',
  'tolls.crossings': 'Toll crossings',
  'register.litres': 'Register litres',
  'register.amount': 'Register spend',
  'turnaround.averageMinutes': 'Average wait',
  'turnaround.completedVisits': 'Truck visits',
};

const WORK_SECTIONS = new Set(['trips', 'turnaround']);
const COST_METRICS = new Set([
  'diesel.amount',
  'diesel.litres',
  'adblue.amount',
  'adblue.litres',
  'expenses.amount',
  'advances.amount',
  'tolls.knownSubtotal',
  'register.amount',
  'turnaround.averageMinutes',
]);

function weekdayName(iso) {
  if (!iso) return 'last week';
  try {
    const dt = new Date(`${iso}T00:00:00+05:30`);
    return `last ${dt.toLocaleDateString('en-IN', { weekday: 'short' })}`;
  } catch {
    return 'last week';
  }
}

function shortDayLabel(iso) {
  if (!iso) return '';
  try {
    const dt = new Date(`${iso}T00:00:00+05:30`);
    return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch {
    return iso.slice(5);
  }
}

function tinyDayTick(iso) {
  if (!iso) return '';
  try {
    const dt = new Date(`${iso}T00:00:00+05:30`);
    return dt.toLocaleDateString('en-IN', { weekday: 'narrow' });
  } catch {
    return iso.slice(8);
  }
}

function formatComparison(todayVal, avgVal, unit, isCost) {
  const t = Number(todayVal);
  const a = Number(avgVal);
  if (!Number.isFinite(t) || !Number.isFinite(a) || a <= 0) {
    return {
      text: 'Building 7-day normal',
      bg: '#F1F5F9',
      fg: '#475569',
      icon: 'remove-outline',
    };
  }
  const diff = t - a;
  const pct = Math.round((diff / a) * 100);
  if (Math.abs(pct) < 4) {
    return {
      text: 'Normal — close to usual',
      bg: '#F1F5F9',
      fg: '#334155',
      icon: 'checkmark-circle-outline',
    };
  }
  const up = pct > 0;
  const diffDisplay = displayMetric({ value: Math.abs(diff), unit });
  // For costs, spending less is good (green) and spending more is amber; for work/trips, more is green.
  const good = isCost ? !up : up;
  return {
    text: `${up ? '▲' : '▼'} ${Math.abs(pct)}% ${up ? 'more' : 'less'} than usual (${diffDisplay})`,
    bg: good ? '#ECFDF5' : '#FEF3C7',
    fg: good ? '#047857' : '#B45309',
    icon: up ? 'trending-up-outline' : 'trending-down-outline',
  };
}

function metricLabelFor(secKey, metricKey) {
  return (
    SIMPLE_METRIC_LABELS[`${secKey}.${metricKey}`] ||
    friendlyLabel(metricKey)
  );
}

export default function SimpleTrendsView({ data, date }) {
  const insets = useSafeAreaInsets();
  const [group, setGroup] = useState('all'); // 'all' | 'work' | 'money'
  const [detailSheet, setDetailSheet] = useState(null); // { secKey, section, selectedMetricKey }

  const cards = useMemo(() => {
    if (!data?.sections) return [];
    const result = [];
    trendSections.forEach((secKey) => {
      const sec = data.sections[secKey];
      if (!sec || sec.availability === 'unavailable') return;
      const metricsEntries = Object.entries(sec.metrics || {});
      if (!metricsEntries.length) return;

      const preferredKey = reportMeta[secKey]?.[2];
      const primaryEntry =
        metricsEntries.find(([k]) => k === preferredKey) || metricsEntries[0];
      const [primaryKey, primaryTrend] = primaryEntry;
      const series = Array.isArray(primaryTrend?.series)
        ? primaryTrend.series
        : [];
      const todayPoint = series.at(-1) || {};
      const lastWeekPoint = series.at(-8) || {};
      const avgVal = primaryTrend?.comparison?.previousSevenDays?.dailyAverage;
      const isCost = COST_METRICS.has(`${secKey}.${primaryKey}`);
      const delta = formatComparison(
        todayPoint?.value,
        avgVal,
        primaryTrend?.unit,
        isCost,
      );

      result.push({
        secKey,
        title:
          SIMPLE_SECTION_LABELS[secKey] ||
          reportMeta[secKey]?.[0] ||
          sectionNames[secKey] ||
          secKey,
        icon: reportMeta[secKey]?.[1] || 'stats-chart-outline',
        category: WORK_SECTIONS.has(secKey) ? 'work' : 'money',
        section: sec,
        primaryKey,
        primaryLabel: metricLabelFor(secKey, primaryKey),
        primaryTrend,
        series,
        todayPoint,
        lastWeekPoint,
        avgVal,
        delta,
        secondaryEntries: metricsEntries.filter(([k]) => k !== primaryKey),
      });
    });
    return result;
  }, [data]);

  const visibleCards = useMemo(() => {
    if (group === 'all') return cards;
    return cards.filter((c) => c.category === group);
  }, [cards, group]);

  const dayPartial = useMemo(
    () =>
      cards.some((c) =>
        c.primaryTrend?.comparison?.reasons?.includes('SELECTED_PARTIAL_DAY'),
      ),
    [cards],
  );

  if (!data?.sections) {
    return (
      <Card style={s.emptyCard}>
        <Ionicons name="analytics-outline" size={32} color="#64748B" />
        <AppText variant="bodyStrong" weight="bold">
          No trend data yet
        </AppText>
        <AppText variant="small" color="#64748B" center>
          Check back once trips and fuel entries are recorded for a few days.
        </AppText>
      </Card>
    );
  }

  return (
    <View style={s.container}>
      {/* Plain intro banner */}
      <Card style={s.introCard}>
        <View style={s.introRow}>
          <View style={s.introIcon}>
            <Ionicons name="swap-vertical-outline" size={20} color="#213EA7" />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="bodyStrong" weight="extrabold" color="#0F172A">
              {shortDayLabel(date)} vs your usual day
            </AppText>
            <AppText variant="caption" color="#475569">
              Green means good. Yellow means check once. Tap any card for 14-day history.
            </AppText>
          </View>
        </View>
        {dayPartial ? (
          <View style={s.partialPill}>
            <Ionicons name="time-outline" size={14} color="#1D4ED8" />
            <AppText variant="caption" weight="semibold" color="#1E40AF" style={{ flex: 1 }}>
              Today's day is still running — numbers will keep updating till night.
            </AppText>
          </View>
        ) : null}
      </Card>

      {/* Simple 3-way filter */}
      <View style={s.filterRow}>
        {[
          { id: 'all', label: `All (${cards.length})` },
          { id: 'work', label: 'Trips & Km' },
          { id: 'money', label: 'Diesel & Spend' },
        ].map((tab) => {
          const active = group === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setGroup(tab.id)}
              style={[s.filterTab, active && s.filterTabActive]}
            >
              <AppText
                variant="small"
                weight="bold"
                color={active ? '#FFFFFF' : '#475569'}
                center
              >
                {tab.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {visibleCards.length === 0 ? (
        <Card style={s.emptyCard}>
          <Ionicons name="calendar-outline" size={28} color="#94A3B8" />
          <AppText variant="bodyStrong" weight="bold">
            Nothing in this category yet
          </AppText>
          <AppText variant="small" color="#64748B" center>
            Try another filter or come back once more entries are recorded.
          </AppText>
        </Card>
      ) : (
        visibleCards.map((item) => {
          const recentSeven = item.series.slice(-7);
          const maxRecent = Math.max(
            ...recentSeven.map((p) => Number(p?.value || 0)),
            1,
          );
          return (
            <Pressable
              key={item.secKey}
              onPress={() =>
                setDetailSheet({
                  secKey: item.secKey,
                  title: item.title,
                  section: item.section,
                  selectedMetricKey: item.primaryKey,
                })
              }
              style={({ pressed }) => [s.metricCard, pressed && { opacity: 0.94 }]}
            >
              {/* Header */}
              <View style={s.cardTopRow}>
                <View style={s.cardIconCircle}>
                  <Ionicons name={item.icon} size={18} color="#213EA7" />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="bodyStrong" weight="extrabold" color="#0F172A">
                    {item.title}
                  </AppText>
                  <AppText variant="caption" color="#64748B">
                    {item.primaryLabel}
                  </AppText>
                </View>
                <View style={s.historyChip}>
                  <AppText variant="caption" weight="bold" color="#213EA7">
                    14 days
                  </AppText>
                  <Ionicons name="chevron-forward" size={13} color="#213EA7" />
                </View>
              </View>

              {/* Two big side-by-side numbers: This day vs Usual day */}
              <View style={s.compareBoxes}>
                <View style={s.todayBox}>
                  <AppText variant="caption" weight="bold" color="#213EA7">
                    {shortDayLabel(date).toUpperCase()}
                  </AppText>
                  <AppText variant="h2" weight="extrabold" color="#0F172A">
                    {trendPointText(item.todayPoint, item.primaryTrend.unit)}
                  </AppText>
                </View>
                <View style={s.usualBox}>
                  <AppText variant="caption" weight="bold" color="#64748B">
                    USUAL DAY (AVG)
                  </AppText>
                  <AppText variant="h3" weight="bold" color="#334155">
                    {item.avgVal != null
                      ? displayMetric({
                          value: item.avgVal,
                          unit: item.primaryTrend.unit,
                        })
                      : 'Need 7 days'}
                  </AppText>
                  <AppText variant="caption" color="#64748B" numberOfLines={1}>
                    {weekdayName(item.primaryTrend?.comparison?.sameWeekday?.date)}:{' '}
                    {trendPointText(item.lastWeekPoint, item.primaryTrend.unit)}
                  </AppText>
                </View>
              </View>

              {/* Simple Status Verdict */}
              <View style={[s.verdictBar, { backgroundColor: item.delta.bg }]}>
                <Ionicons name={item.delta.icon} size={15} color={item.delta.fg} />
                <AppText
                  variant="small"
                  weight="bold"
                  color={item.delta.fg}
                  style={{ flex: 1 }}
                >
                  {item.delta.text}
                </AppText>
              </View>

              {/* Clean 7-day bar strip */}
              {recentSeven.length > 0 ? (
                <View style={s.sevenBarRow}>
                  {recentSeven.map((pt, i) => {
                    const isLatest = i === recentSeven.length - 1;
                    const val = Number(pt?.value || 0);
                    const pct = pt?.value == null ? 0.14 : Math.max(0.18, val / maxRecent);
                    return (
                      <View key={pt.date || i} style={s.sevenBarCol}>
                        <View style={s.sevenBarTrack}>
                          <View
                            style={[
                              s.sevenBarFill,
                              {
                                height: `${Math.round(pct * 100)}%`,
                                backgroundColor: isLatest ? '#213EA7' : '#CBD5E1',
                              },
                            ]}
                          />
                        </View>
                        <AppText
                          variant="caption"
                          weight={isLatest ? 'extrabold' : 'medium'}
                          color={isLatest ? '#213EA7' : '#64748B'}
                        >
                          {isLatest ? 'Day' : tinyDayTick(pt.date)}
                        </AppText>
                      </View>
                    );
                  })}
                </View>
              ) : null}

              {/* Extra sub-metric inline summary if present */}
              {item.secondaryEntries.length > 0 ? (
                <View style={s.secondaryStrip}>
                  {item.secondaryEntries.slice(0, 2).map(([subKey, subTrend]) => {
                    const latestSub = (subTrend?.series || []).at(-1) || {};
                    return (
                      <View key={subKey} style={s.secondaryChip}>
                        <AppText variant="caption" color="#64748B">
                          {metricLabelFor(item.secKey, subKey)}:{' '}
                        </AppText>
                        <AppText variant="caption" weight="bold" color="#0F172A">
                          {trendPointText(latestSub, subTrend.unit)}
                        </AppText>
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </Pressable>
          );
        })
      )}

      {/* 14-day Breakdown Modal */}
      <Modal
        visible={!!detailSheet}
        animationType="slide"
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setDetailSheet(null)}
      >
        <View style={s.modalBackdrop}>
          <View style={[s.modalCard, { paddingBottom: insets.bottom + 18 }]}>
            <View style={s.modalHeader}>
              <View style={{ flex: 1 }}>
                <AppText variant="h3" weight="extrabold" color="#0F172A">
                  {detailSheet?.title}
                </AppText>
                <AppText variant="caption" color="#64748B">
                  Day-by-day record for the last 14 days
                </AppText>
              </View>
              <TouchableOpacity
                onPress={() => setDetailSheet(null)}
                style={s.modalCloseBtn}
                hitSlop={10}
              >
                <Ionicons name="close" size={20} color="#475569" />
              </TouchableOpacity>
            </View>

            {detailSheet ? (() => {
              const entries = Object.entries(detailSheet.section?.metrics || {});
              const selectedEntry =
                entries.find(([k]) => k === detailSheet.selectedMetricKey) || entries[0];
              if (!selectedEntry) return null;
              const [mKey, mTrend] = selectedEntry;
              const fullSeries = Array.isArray(mTrend?.series) ? mTrend.series : [];
              const avgVal = mTrend?.comparison?.previousSevenDays?.dailyAverage;
              const reversed = [...fullSeries].reverse();
              const maxVal = Math.max(
                ...fullSeries.map((p) => Number(p?.value || 0)),
                1,
              );
              return (
                <>
                  {entries.length > 1 ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ gap: 8, paddingBottom: 10 }}
                    >
                      {entries.map(([k]) => {
                        const active = k === mKey;
                        return (
                          <TouchableOpacity
                            key={k}
                            onPress={() =>
                              setDetailSheet((prev) => ({ ...prev, selectedMetricKey: k }))
                            }
                            style={[s.modalMetricTab, active && s.modalMetricTabActive]}
                          >
                            <AppText
                              variant="caption"
                              weight="bold"
                              color={active ? '#FFFFFF' : '#475569'}
                            >
                              {metricLabelFor(detailSheet.secKey, k)}
                            </AppText>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  ) : null}

                  <View style={s.modalAvgRow}>
                    <View>
                      <AppText variant="caption" color="#64748B">
                        Usual daily average
                      </AppText>
                      <AppText variant="bodyStrong" weight="extrabold" color="#0F172A">
                        {avgVal != null
                          ? displayMetric({ value: avgVal, unit: mTrend.unit })
                          : 'Not enough days'}
                      </AppText>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <AppText variant="caption" color="#64748B">
                        {shortDayLabel(date)}
                      </AppText>
                      <AppText variant="bodyStrong" weight="extrabold" color="#213EA7">
                        {trendPointText(fullSeries.at(-1) || {}, mTrend.unit)}
                      </AppText>
                    </View>
                  </View>

                  <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
                    <View style={{ gap: 6, paddingBottom: 16 }}>
                      {reversed.map((pt, idx) => {
                        const isSelected = idx === 0;
                        const widthPct =
                          pt?.value == null
                            ? 0
                            : Math.max(4, Math.round((Number(pt.value) / maxVal) * 100));
                        return (
                          <View
                            key={pt.date || idx}
                            style={[s.dayRow, isSelected && s.dayRowSelected]}
                          >
                            <View style={s.dayRowTop}>
                              <AppText
                                variant="small"
                                weight={isSelected ? 'extrabold' : 'semibold'}
                                color={isSelected ? '#213EA7' : '#0F172A'}
                              >
                                {shortDayLabel(pt.date)}
                                {isSelected ? ' (Selected)' : ''}
                              </AppText>
                              <AppText variant="small" weight="bold" color="#0F172A">
                                {trendPointText(pt, mTrend.unit)}
                              </AppText>
                            </View>
                            <View style={s.dayProgressTrack}>
                              <View
                                style={[
                                  s.dayProgressFill,
                                  {
                                    width: `${widthPct}%`,
                                    backgroundColor: isSelected ? '#213EA7' : '#94A3B8',
                                  },
                                ]}
                              />
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  </ScrollView>
                </>
              );
            })() : null}

            <Button
              label="Done"
              onPress={() => setDetailSheet(null)}
              fullWidth
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  container: { gap: 12 },
  introCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 10,
  },
  introRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  introIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#EAEEFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  partialPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterTab: {
    flex: 1,
    minHeight: 40,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterTabActive: {
    backgroundColor: '#213EA7',
    borderColor: '#213EA7',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  metricCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 12,
  },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#EAEEFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#EAEEFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  compareBoxes: { flexDirection: 'row', gap: 10 },
  todayBox: {
    flex: 1,
    backgroundColor: '#F4F7FF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    borderRadius: 14,
    padding: 12,
    gap: 4,
    justifyContent: 'center',
  },
  usualBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 12,
    gap: 3,
    justifyContent: 'center',
  },
  verdictBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  sevenBarRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 6,
    paddingTop: 4,
  },
  sevenBarCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  sevenBarTrack: {
    width: '100%',
    height: 34,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  sevenBarFill: {
    width: '100%',
    borderRadius: 6,
  },
  secondaryStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  secondaryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    gap: 12,
    maxHeight: '86%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalMetricTab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 99,
    backgroundColor: '#F1F5F9',
  },
  modalMetricTabActive: {
    backgroundColor: '#213EA7',
  },
  modalAvgRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dayRow: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    gap: 6,
  },
  dayRowSelected: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  dayRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dayProgressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  dayProgressFill: {
    height: '100%',
    borderRadius: 3,
  },
});
