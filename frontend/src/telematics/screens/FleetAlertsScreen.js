import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Button, colors } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { AppTopBar, BranchPickerSheet } from '../components/RedesignPrimitives';
import { CardListSkeleton } from '../components/SkeletonLoader';
import { useManagerData } from '../context/ManagerDataContext';
import useOwnerRequest from '../hooks/useOwnerRequest';
import { ALERT_TITLES, alertSeverity } from '../services/alertMetadata';
import { istDay, shiftDay } from '../services/ownerReport';
import { R, TONE_STYLES, floatingTabBarHeight } from '../theme/redesignTheme';

const FILTERS = [
  { key: 'all', label: 'All', icon: 'notifications-outline' },
  { key: 'speed', label: 'Speed', icon: 'speedometer-outline' },
  { key: 'fuel', label: 'Fuel', icon: 'water-outline' },
  { key: 'idle', label: 'Idle', icon: 'time-outline' },
  { key: 'papers', label: 'Papers', icon: 'document-text-outline' },
];
const LEGACY_CATEGORIES = { OVERSPEED: 'speed', FUEL_DROP: 'fuel', LONG_IDLE: 'idle', DOCUMENT_EXPIRY: 'papers' };
const PAPER_LIMIT = 30;
const PAPER_LABELS = {
  RC: 'Registration certificate',
  FITNESS: 'Fitness certificate',
  INSURANCE: 'Insurance',
  POLLUTION: 'Pollution certificate',
  PUCC: 'Pollution certificate',
  PUC: 'Pollution certificate',
  PERMIT: 'Permit',
  NATIONAL_PERMIT: 'National permit',
  STATE_PERMIT: 'State permit',
  ROAD_TAX: 'Road tax',
};
const ALERT_TONES = {
  critical: { label: 'Critical', style: TONE_STYLES.red },
  caution: { label: 'Warning', style: TONE_STYLES.amber },
  info: { label: 'Info', style: TONE_STYLES.blue },
};
const dateFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric',
});
const timeFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit',
});
const numberFormat = new Intl.NumberFormat('en-IN');

function groupByDay(records = []) {
  const groups = [];
  for (const record of records) {
    const timestamp = record.at ?? record.createdAt ?? record.timestamp;
    const at = timestamp ? new Date(timestamp) : null;
    const date = at && Number.isFinite(at.getTime()) ? at : null;
    const day = date ? istDay(date) : null;
    let group = groups.at(-1);
    if (!group || group.day !== day) {
      group = { day, date, items: [] };
      groups.push(group);
    }
    group.items.push({ record, date });
  }
  return groups;
}

function paperAlertPage(rows, vehicle, page) {
  const plateKey = (plate) => String(plate || '').replace(/[^a-z0-9]/gi, '').toUpperCase();
  const vehicleKey = plateKey(vehicle);
  const matching = rows
    .filter((row) => !vehicleKey || plateKey(row.vehicleReg) === vehicleKey)
    .sort((a, b) => a.daysRemaining - b.daysRemaining || a.id.localeCompare(b.id));
  const first = (page - 1) * PAPER_LIMIT;
  return {
    total: matching.length,
    totalPages: Math.ceil(matching.length / PAPER_LIMIT),
    limit: PAPER_LIMIT,
    unacknowledgedCount: matching.every((row) => typeof row.acknowledged === 'boolean')
      ? matching.filter((row) => !row.acknowledged).length
      : null,
    records: matching.slice(first, first + PAPER_LIMIT).map((row) => {
      const expiry = new Date(row.expiresAt || row.fingerprint);
      const expired = row.daysRemaining < 0;
      const name = PAPER_LABELS[row.docType] || String(row.docType || 'Document').replace(/_/g, ' ');
      const expiryLabel = Number.isFinite(expiry.getTime())
        ? `${expired ? 'Expired' : 'Expires'} ${dateFormat.format(expiry)}`
        : null;
      const days = Math.abs(row.daysRemaining);
      const period = `${days} ${days === 1 ? 'day' : 'days'}`;
      return {
        ...row,
        title: `${name} ${expired ? 'expired' : 'expiring'}`,
        description: expired ? `Overdue by ${period}` : days === 0 ? 'Due today' : `Due in ${period}`,
        expiryLabel,
        vehicleNumber: row.vehicleReg,
        severity: alertSeverity(row.type, row.severity),
      };
    }),
  };
}

function groupPapers(records = []) {
  const items = (expired) => records
    .filter((row) => (row.daysRemaining < 0) === expired)
    .map((record) => ({ record }));
  return [
    { day: 'expired', label: 'Expired', items: items(true) },
    { day: 'expiring', label: 'Expiring soon', items: items(false) },
  ].filter((group) => group.items.length);
}

function alertIcon(type) {
  if (type === 'DOCUMENT_EXPIRY') return 'document-text-outline';
  if (type?.includes('OVERSPEED')) return 'speedometer-outline';
  if (type?.includes('IDLING')) return 'time-outline';
  if (/(FUEL|THEFT)/.test(type || '')) return 'water-outline';
  return 'notifications-outline';
}

function FeedCard({ alert, date, onOpen, onSeen, ackBusyId }) {
  const tone = ALERT_TONES[alert.severity] || ALERT_TONES.info;
  const title = alert.title || ALERT_TITLES[alert.type] || 'Fleet alert';
  const description = alert.description || alert.message;
  const time = alert.expiryLabel || (date ? timeFormat.format(date) : null);
  const CardMain = onOpen ? Pressable : View;
  const openProps = onOpen ? {
    onPress: onOpen,
    accessibilityRole: 'button',
    accessibilityLabel: `Open ${title}${alert.vehicleNumber ? ` for ${alert.vehicleNumber}` : ''}`,
    style: ({ pressed }) => [s.cardMain, pressed && s.pressed],
  } : { style: s.cardMain };

  return (
    <View style={[s.card, !alert.acknowledged && s.unseenCard]}>
      <CardMain {...openProps}>
        <View style={[s.alertIcon, { backgroundColor: tone.style.bg }]}>
          <Ionicons name={alertIcon(alert.type)} size={20} color={tone.style.fg} />
        </View>
        <View style={s.cardCopy}>
          <AppText variant="body" weight="bold" color={R.ink}>{title}</AppText>
          {description && description !== title ? (
            <AppText variant="small" color={R.muted} numberOfLines={2}>{description}</AppText>
          ) : null}
          <View style={s.cardMeta}>
            {alert.vehicleNumber ? (
              <AppText variant="caption" mono weight="bold" color={R.ink}>{alert.vehicleNumber}</AppText>
            ) : null}
            {time && <AppText variant="caption" color={R.muted}>{time}</AppText>}
          </View>
        </View>
        {onOpen && <Ionicons name="chevron-forward" size={17} color={R.muted} />}
      </CardMain>
      <View style={s.cardFooter}>
        <View style={s.toneRow}>
          <View style={[s.toneDot, { backgroundColor: tone.style.dot }]} />
          <AppText variant="caption" weight="bold" color={tone.style.fg}>{tone.label}</AppText>
        </View>
        {alert.acknowledged ? (
          <View style={s.toneRow}>
            <Ionicons name="checkmark" size={15} color={R.muted} />
            <AppText variant="caption" color={R.muted}>Seen</AppText>
          </View>
        ) : onSeen ? (
          <Pressable
            onPress={onSeen}
            accessibilityRole="button"
            accessibilityLabel={`Mark ${title} as seen`}
            accessibilityState={{ disabled: Boolean(ackBusyId), busy: ackBusyId === alert.id }}
            disabled={Boolean(ackBusyId)}
            style={({ pressed }) => [s.seenAction, pressed && s.pressed]}
          >
            {ackBusyId === alert.id ? <ActivityIndicator size="small" color="#FFFFFF" /> : (
              <>
                <Ionicons name="checkmark-outline" size={17} color="#FFFFFF" />
                <AppText variant="small" weight="bold" color="#FFFFFF">Mark as seen</AppText>
              </>
            )}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function PagerButton({ previous = false, disabled, onPress }) {
  const color = disabled ? R.muted : R.blue;
  const arrow = <Ionicons name={previous ? 'chevron-back' : 'chevron-forward'} size={15} color={color} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.pagerButton, disabled && s.pagerButtonDisabled, pressed && s.pressed]}
    >
      {previous && arrow}
      <AppText variant="caption" weight="bold" color={color}>{previous ? 'Previous' : 'Next'}</AppText>
      {!previous && arrow}
    </Pressable>
  );
}

export default function FleetAlertsScreen({ navigation, route = {} }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { service, branchId, setBranchId, branches, canSwitchBranch, mutate } = useManagerData();
  const feedRef = useRef(null);
  const [windowEnd, setWindowEnd] = useState(() => new Date().toISOString());
  const [selection, setSelection] = useState(null);
  const [pagination, setPagination] = useState(null);
  const [ackBusyId, setAckBusyId] = useState(null);
  const [branchSheetOpen, setBranchSheetOpen] = useState(false);

  const entryType = String(route.params?.type || '').trim().toUpperCase();
  const vehicle = String(route.params?.search || route.params?.plate || '').trim().toUpperCase();
  const entryScope = JSON.stringify([entryType, vehicle]);
  const selectedCategory = selection?.scope === entryScope ? selection.category : null;
  const legacyCategory = LEGACY_CATEGORIES[entryType];
  const category = selectedCategory || legacyCategory || 'all';
  const isPapers = category === 'papers';
  const type = !selectedCategory && !legacyCategory ? entryType || undefined : undefined;
  const orgId = typeof user?.orgId === 'object' ? user.orgId?._id : user?.orgId;
  const filterScope = JSON.stringify([orgId, user?._id, branchId, vehicle, category, type, windowEnd]);
  const page = pagination?.scope === filterScope ? pagination.page : 1;
  const requestKey = isPapers ? filterScope : `${filterScope}:${page}`;
  const activeRequest = useRef(requestKey);
  activeRequest.current = requestKey;
  const branch = branchId === 'all' ? undefined : branchId;
  const request = useOwnerRequest(requestKey, () => isPapers ? service.listPaperAlerts(branch, windowEnd) : service.listOwnerAlerts({
    branchId: branch,
    page,
    category: category === 'all' ? undefined : category,
    type,
    severity: 'all',
    vehicle: vehicle || undefined,
    to: windowEnd,
  }));
  const source = request.data;
  const result = useMemo(
    () => isPapers && source ? paperAlertPage(source, vehicle, page) : source,
    [isPapers, page, source, vehicle],
  );
  const groups = useMemo(
    () => isPapers ? groupPapers(result?.records) : groupByDay(result?.records),
    [isPapers, result?.records],
  );
  const totalPages = result?.totalPages ?? Math.ceil((result?.total || 0) / (result?.limit || 30));
  const today = istDay();
  const yesterday = shiftDay(today, -1);
  const branchName = branches.find((branch) => String(branch.id) === String(branchId))?.name
    || (branchId === 'all' ? 'All branches' : 'Selected branch');
  const dockPager = totalPages > 1;
  const pagerBottom = floatingTabBarHeight(insets.bottom);

  useEffect(() => {
    const lastPage = Math.max(1, totalPages);
    if (result && page > lastPage) setPagination({ scope: filterScope, page: lastPage });
  }, [filterScope, page, result, totalPages]);

  function changePage(nextPage) {
    if (request.loading || nextPage < 1 || nextPage > totalPages) return;
    setPagination({ scope: filterScope, page: nextPage });
    feedRef.current?.scrollTo({ y: 0, animated: false });
  }

  function changeFilter(key) {
    setSelection({ scope: entryScope, category: key });
    setPagination(null);
  }

  function refreshLatest() {
    setPagination(null);
    const next = new Date().toISOString();
    if (next === windowEnd && page === 1) request.reload();
    else setWindowEnd(next);
    feedRef.current?.scrollTo({ y: 0, animated: false });
  }

  async function markSeen(alert) {
    setAckBusyId(alert.id);
    try {
      await mutate((svc, selectedBranch) => isPapers
        ? svc.acknowledgePaperAlert(alert.vehicleId, alert.documentId, selectedBranch)
        : svc.acknowledgeAlert(alert.id, { branchId: selectedBranch }));
      if (activeRequest.current === requestKey) request.reload();
    } catch (failure) {
      Alert.alert('Could not mark alert as seen', failure.message);
    } finally {
      setAckBusyId(null);
    }
  }

  const firstRow = result?.records.length ? (page - 1) * (result.limit || 30) + 1 : 0;
  const lastRow = firstRow ? firstRow + result.records.length - 1 : 0;

  return (
    <View style={s.screen}>
      <AppTopBar branchName={branchName} canSwitchBranch={canSwitchBranch} onPressBranch={() => setBranchSheetOpen(true)} />
      <ScrollView
        ref={feedRef}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={request.loading && Boolean(result)} onRefresh={refreshLatest} />}
        contentContainerStyle={[s.body, { paddingBottom: pagerBottom + (dockPager ? 86 : 16) }]}
      >
        <View style={s.hero}>
          <View style={s.heroCopy}>
            <AppText variant="h1" weight="extrabold" color="#FFFFFF">Alerts</AppText>
            <AppText variant="small" color={colors.white}>
              {isPapers ? 'Expired or due in the next 30 days' : 'Last 30 days · Newest first'}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh latest alerts"
            onPress={refreshLatest}
            style={({ pressed }) => [s.heroAction, pressed && s.pressed]}
          >
            <Ionicons name="refresh-outline" size={21} color="#FFFFFF" />
          </Pressable>
        </View>

        <View style={s.filters}>
          {FILTERS.map(({ key, label, icon }) => {
            const active = key === category && !type;
            const color = active ? R.blue : R.muted;
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityLabel={`${label} alerts`}
                accessibilityState={{ selected: active }}
                onPress={() => changeFilter(key)}
                style={({ pressed }) => [s.filter, active && s.filterActive, pressed && s.pressed]}
              >
                <Ionicons name={icon} size={21} color={color} />
                <AppText variant="caption" weight="bold" color={color} style={s.filterLabel}>{label}</AppText>
              </Pressable>
            );
          })}
        </View>

        {(vehicle || type || result) && (
          <View style={s.feedMeta}>
            <AppText variant="small" weight="bold" color={R.ink} style={s.cardCopy}>
              {[vehicle, type && (ALERT_TITLES[type] || type), result && `${numberFormat.format(result.total)} ${result.total === 1 ? 'alert' : 'alerts'}`].filter(Boolean).join(' · ')}
            </AppText>
            {Number.isFinite(result?.unacknowledgedCount) && (
              <AppText variant="caption" color={R.muted}>{numberFormat.format(result.unacknowledgedCount)} unseen</AppText>
            )}
          </View>
        )}

        {request.error ? (
          <View style={s.error} accessibilityRole="alert">
            <AppText variant="small" weight="bold" color={R.redInk}>Could not load alerts</AppText>
            <AppText variant="small" color={R.muted}>{request.error}</AppText>
            <Button label="Retry" variant="secondary" size="sm" fullWidth={false} onPress={request.reload} />
          </View>
        ) : null}
        {request.loading && !result && <CardListSkeleton count={4} />}
        {result && !groups.length && !request.error && (
          <View style={s.empty}>
            <View style={s.alertIcon}><Ionicons name="notifications-off-outline" size={22} color={R.blue} /></View>
            <AppText variant="h3" color={R.ink}>No matching alerts</AppText>
            <AppText variant="small" color={R.muted} center>
              {isPapers ? 'No matching papers have expired or are due in the next 30 days.' : 'Nothing matches this view in the last 30 days.'}
            </AppText>
          </View>
        )}
        {groups.map((group, index) => {
          const date = group.date ? dateFormat.format(group.date) : 'Date unavailable';
          const dayLabel = group.day === today ? 'Today' : group.day === yesterday ? 'Yesterday' : null;
          return (
            <View key={`${group.day}:${index}`} style={s.dayGroup}>
              <View style={s.dayHeading}>
                <AppText variant="small" weight="bold" color={R.ink}>{group.label || dayLabel || date}</AppText>
                {dayLabel ? <AppText variant="caption" color={R.muted}>{date}</AppText> : null}
                <View style={s.divider} />
              </View>
              {group.items.map(({ record, date: alertDate }) => (
                <FeedCard
                  key={record.id}
                  alert={record}
                  date={alertDate}
                  ackBusyId={ackBusyId}
                  onSeen={!isPapers || (record.documentId && record.vehicleId) ? () => markSeen(record) : undefined}
                  onOpen={isPapers ? undefined : () => navigation.navigate('Manager alert', { id: record.id, alert: record, branchId })}
                />
              ))}
            </View>
          );
        })}
      </ScrollView>

      {dockPager && (
        <View style={[s.pagerDock, { bottom: pagerBottom }]} pointerEvents="box-none">
          <View style={s.pager}>
            <PagerButton previous disabled={page <= 1 || request.loading} onPress={() => changePage(page - 1)} />
            <View style={s.pagerInfo} accessibilityLiveRegion="polite">
              <AppText variant="caption" weight="bold" color={R.ink} center>Page {page} of {totalPages}</AppText>
              <AppText variant="caption" color={R.muted} center>{firstRow}–{lastRow} shown</AppText>
            </View>
            <PagerButton disabled={page >= totalPages || request.loading} onPress={() => changePage(page + 1)} />
          </View>
        </View>
      )}

      <BranchPickerSheet
        visible={canSwitchBranch && branchSheetOpen}
        branches={branches}
        selectedBranchId={branchId}
        onSelect={(id) => {
          setPagination(null);
          setBranchId(id);
          feedRef.current?.scrollTo({ y: 0, animated: false });
        }}
        onClose={() => setBranchSheetOpen(false)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: R.canvas },
  body: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: 16, gap: 14 },
  hero: {
    flexDirection: 'row', alignItems: 'center', gap: 12, justifyContent: 'space-between',
    padding: 18, borderRadius: 22, backgroundColor: colors.primary,
  },
  heroCopy: { flex: 1, gap: 4 },
  heroAction: {
    width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center', justifyContent: 'center',
  },
  filters: {
    flexDirection: 'row', gap: 4, padding: 5, borderRadius: 17, borderWidth: 1,
    borderColor: R.border, backgroundColor: R.card,
  },
  filter: {
    flex: 1, minWidth: 0, minHeight: 58, gap: 4, paddingVertical: 7, paddingHorizontal: 1,
    alignItems: 'center', justifyContent: 'center', borderRadius: 11,
  },
  filterActive: { backgroundColor: R.blueTint },
  filterLabel: { textAlign: 'center' },
  feedMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 2 },
  dayGroup: { gap: 8 },
  dayHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 2 },
  divider: { flex: 1, height: 1, backgroundColor: R.borderStrong },
  card: { borderRadius: 16, borderWidth: 1, borderColor: R.border, backgroundColor: R.card },
  unseenCard: { borderColor: R.blueSoft },
  cardMain: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12 },
  alertIcon: {
    width: 40, height: 40, borderRadius: 12, backgroundColor: R.blueTint,
    alignItems: 'center', justifyContent: 'center',
  },
  cardCopy: { flex: 1, minWidth: 0, gap: 3 },
  cardMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 2, marginTop: 2 },
  cardFooter: {
    minHeight: 43, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: 8, paddingHorizontal: 12, paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: R.border,
  },
  toneRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  toneDot: { width: 6, height: 6, borderRadius: 3 },
  seenAction: {
    minHeight: 46, minWidth: 132, paddingHorizontal: 12, borderRadius: 11, backgroundColor: colors.primary,
    flexDirection: 'row', gap: 6, justifyContent: 'center', alignItems: 'center',
  },
  pressed: { opacity: 0.7 },
  error: { alignItems: 'flex-start', borderRadius: 16, backgroundColor: R.redTint, padding: 14, gap: 6 },
  empty: {
    alignItems: 'center', padding: 22, gap: 6, borderRadius: 16,
    borderWidth: 1, borderColor: R.border, backgroundColor: R.card,
  },
  pagerDock: {
    position: 'absolute', left: 0, right: 0, alignItems: 'center',
    backgroundColor: R.card, borderTopWidth: 1, borderTopColor: R.border,
  },
  pager: {
    width: '100%', maxWidth: 688, flexDirection: 'row', alignItems: 'center', gap: 4,
    minHeight: 74, paddingHorizontal: 14, paddingTop: 6,
  },
  pagerButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2,
    minWidth: 81, minHeight: 44, paddingHorizontal: 5, borderRadius: 10, backgroundColor: R.blueTint,
  },
  pagerButtonDisabled: { backgroundColor: R.neutralTint, opacity: 0.65 },
  pagerInfo: { flex: 1, minWidth: 0, alignItems: 'center', alignSelf: 'flex-start' },
});
