import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { AppText } from '../../components/ui';
import { CardListSkeleton, DetailSkeleton, HomeSkeleton } from '../components/SkeletonLoader';
import { OnboardingEmptyCard, QuickEmptyActions } from '../components/OnboardingEmptyCard';
import { useAuth } from '../../context/AuthContext';
import { useManagerData } from '../context/ManagerDataContext';
import useOwnerRequest from '../hooks/useOwnerRequest';
import { managerCardsFromResponse } from '../services/liveData';
import { DriverDetail, ManagerLive } from '../screens/ManagerScreens';
import FleetMap from '../components/FleetMap';
import { UnavailableScreen, useExperienceCopy } from './ExperienceUI';
import ApprovalsScreen from '../screens/ApprovalsScreen';
import { istDay, hisabTiles } from '../services/ownerReport';
import {
  R,
  TAB_BAR_CLEARANCE,
  firstName,
  formatInr,
  getInitials,
} from '../theme/redesignTheme';
import {
  AppTopBar,
  BranchPickerSheet,
  DrivingSafetySheet,
  FlatHeader,
  RemindMeLaterSheet,
  SectionLabel,
  TonePill,
  VerticalTimeline,
} from '../components/RedesignPrimitives';

function useCards() {
  const { service, branchId, lastPush } = useManagerData();
  const focused = useIsFocused();
  const branch = branchId === 'all' ? undefined : branchId;
  const request = useOwnerRequest(
    `manager-cards:${branchId}`,
    async () => managerCardsFromResponse(await service.managerCards(branch)),
    30000,
  );
  const reload = request.reload;
  useEffect(() => {
    if (focused && lastPush?.event === 'card') reload();
  }, [focused, lastPush, reload]);
  return request;
}

function formatRelativeTime(isoString) {
  if (!isoString) return '';
  try {
    const diffMs = Date.now() - new Date(isoString).getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins} min ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} h ago`;
    return `${Math.floor(diffHours / 24)} d ago`;
  } catch {
    return '';
  }
}

function formatShortTime(isoString) {
  if (!isoString) return '';
  try {
    return new Date(isoString).toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
}

function isUrgentCard(card) {
  return (card?.score?.severity || 1) >= 2 || (card?.priority || 0) > 50;
}

function cardPrimaryAction(card, c) {
  const type = String(card?.type || '').toUpperCase();
  if (type.includes('FUEL') || type.includes('DIESEL') || type.includes('DEF')) {
    return { kind: 'fuel', label: c('checkAction') || 'Check' };
  }
  if (type.includes('BILL') || type.includes('APPROV') || type.includes('REVIEW') || type.includes('ADVANCE')) {
    return { kind: 'approvals', label: c('reviewAction') || 'Review' };
  }
  if (type.includes('PAPER') || type.includes('DOC')) {
    return { kind: 'papers', label: c('checkAction') || 'Check' };
  }
  const hasPhone =
    card?.driverSide?.crew?.[0]?.phone ||
    card?.subject?.phone ||
    card?.driverSide?.phone;
  if (hasPhone) return { kind: 'call', label: c('callShort') || 'Call' };
  return { kind: 'detail', label: c('openShort') || 'Open' };
}

function extractDigestSummary(dailyData, fleetData, c) {
  const sections = Array.isArray(dailyData?.sections)
    ? Object.fromEntries(dailyData.sections.map((s) => [s.id, s]))
    : dailyData?.sections || {};
  const work = sections.yesterdaysWork?.numbers || {};
  const money = sections.moneyOut?.numbers || {};
  const tiles = hisabTiles(dailyData, { today: true });

  const tripsCount = tiles.find((t) => t.key === 'trips')?.value;
  const loadedKm = tiles.find((t) => t.key === 'km')?.value;
  const dieselInr = tiles.find((t) => t.key === 'diesel')?.value;

  const dieselLitres =
    money.dieselLitres ??
    work.dieselLitres ??
    sections.diesel?.metrics?.litres?.value ??
    null;
  const refuelFills =
    money.dieselCount ??
    sections.diesel?.metrics?.count?.value ??
    null;

  const fuelLogs = Array.isArray(fleetData?.fuel) ? fleetData.fuel : [];
  const flaggedFuel = fuelLogs.filter(
    (f) => String(f.status || '').toUpperCase().includes('FLAG') || Number(f.varianceLitres || 0) < -5,
  );
  const lossLitres =
    money.fuelLossLitres ??
    sections.diesel?.metrics?.lossLitres?.value ??
    (flaggedFuel.length
      ? flaggedFuel.reduce((sum, f) => sum + Math.abs(Number(f.varianceLitres || 0)), 0)
      : null);
  const lossInr =
    money.fuelLossInr ??
    sections.diesel?.metrics?.lossAmount?.value ??
    null;

  const idlingVehicles = (fleetData?.vehicles || []).filter((v) => v.status === 'idling');
  const idlingInr =
    money.idlingInr ??
    sections.idling?.metrics?.amount?.value ??
    null;
  const idlingMinutes =
    sections.idling?.metrics?.minutes?.value ??
    work.idlingMinutes ??
    null;

  return {
    tripsCount,
    loadedKm,
    dieselInr,
    dieselLitres,
    refuelFills,
    lossInr,
    lossLitres,
    flaggedFuelCount: flaggedFuel.length,
    idlingInr,
    idlingMinutes,
    idlingTrucksCount: idlingVehicles.length,
    labels: {
      trips: c('tripsCountLabel') || 'trips',
      loaded: c('loadedLabel') || 'loaded',
      moving: c('trucksMovingLabel') || 'trucks moving',
    },
  };
}

/**
 * R01: Unified Manager & Owner Home
 * - TopBar (Highway Sahayak + locked branch for Manager / interactive switcher for Owner + Messages badge)
 * - Hero Blue Today Summary Card -> Today's report (Owner report)
 * - Needs you now action cards -> Card detail (R06) / Quick action + Driving call safety check (R16)
 * - 2x2 Operational Toolkit Grid (Approvals, Trips, Fuel, Papers)
 */
export function ManagerActionHome({ navigation }) {
  const c = useExperienceCopy();
  const insets = useSafeAreaInsets();
  const {
    service,
    branchId,
    setBranchId,
    selectBranch,
    branches,
    canSwitchBranch,
    data,
    loading: fleetLoading,
    refresh,
  } = useManagerData();

  const request = useCards();
  const reportDate = istDay();
  const branch = branchId === 'all' ? undefined : branchId;
  const currentBranchName =
    branches.find((b) => String(b.id) === String(branchId))?.name ||
    (branchId === 'all' ? c('allBranches') : 'Selected branch');

  const dailyRequest = useOwnerRequest(
    `manager-daily-digest:${branchId}:${reportDate}`,
    () => service.dailyDigest(reportDate, branch),
    60000,
  );

  const approvalsReq = useOwnerRequest(
    `home-approvals-count:${branchId}`,
    async () => {
      try {
        const [waCounts, faCounts] = await Promise.allSettled([
          service.whatsappDraftCounts(branch),
          service.fieldAgentApprovalCounts(branch),
        ]);
        const wa = waCounts.status === 'fulfilled' ? Number(waCounts.value?.READY || 0) : 0;
        const fa = faCounts.status === 'fulfilled' ? Number(faCounts.value?.PENDING || 0) : 0;
        return wa + fa;
      } catch {
        return null;
      }
    },
    60000,
  );

  const [refreshing, setRefreshing] = useState(false);
  const [branchSheetOpen, setBranchSheetOpen] = useState(false);
  const [showAllCards, setShowAllCards] = useState(false);
  const [safetyCallCard, setSafetyCallCard] = useState(null);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.allSettled([
      request.reload(),
      refresh(),
      dailyRequest.reload(),
      approvalsReq.reload(),
    ]);
    setRefreshing(false);
  }, [request, refresh, dailyRequest, approvalsReq]);

  const vehicles = data?.vehicles || [];
  const movingCount = vehicles.filter((v) => v.status === 'moving').length;
  const activeTripsCount = useMemo(() => {
    const trips = data?.trips || [];
    return trips.filter((t) => {
      const st = String(t.status || '').toLowerCase();
      return st.includes('transit') || st === 'active' || st === 'open' || st === 'started';
    }).length;
  }, [data?.trips]);

  const complianceIssuesCount = useMemo(
    () => vehicles.filter((v) => Array.isArray(v.missingDocTypes) && v.missingDocTypes.length > 0).length,
    [vehicles],
  );

  const digestSummary = useMemo(
    () => extractDigestSummary(dailyRequest.data, data, c),
    [dailyRequest.data, data, c],
  );

  const cards = request.data || [];
  const visibleCards = showAllCards ? cards : cards.slice(0, 3);
  const approvalsPending = approvalsReq.data ?? data?.summary?.pendingReviews ?? 0;
  const fuelToCheckCount = digestSummary.flaggedFuelCount;

  const formattedDate = useMemo(() => {
    try {
      return new Date().toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      });
    } catch {
      return reportDate;
    }
  }, [reportDate]);

  const executeCall = (card) => {
    setSafetyCallCard(null);
    const phone =
      card?.driverSide?.crew?.[0]?.phone ||
      card?.subject?.phone ||
      card?.driverSide?.phone ||
      '';
    if (phone) {
      Linking.openURL(`tel:${phone}`).catch(() => {
        Alert.alert('Error', c('dialerFailed'));
      });
    } else {
      Alert.alert('Driver Call', 'No verified phone number linked to this driver.');
    }
  };

  const handleCardQuickAction = (card) => {
    const act = cardPrimaryAction(card, c);
    if (act.kind === 'approvals') {
      navigation.navigate('Manager approvals');
      return;
    }
    if (act.kind === 'fuel') {
      navigation.navigate('Fuel logs', {
        plate: card.subject?.plate,
        statusFilter: 'FLAGGED',
      });
      return;
    }
    if (act.kind === 'papers') {
      navigation.navigate('Fleet documents', {
        vehicleId: card.subject?.vehicleId,
        plate: card.subject?.plate,
      });
      return;
    }
    if (act.kind === 'call') {
      const isMoving = card.driverSide?.moving;
      const speed = card.driverSide?.speedKmph;
      if (isMoving && speed && speed > 10) {
        setSafetyCallCard(card);
      } else {
        executeCall(card);
      }
      return;
    }
    navigation.navigate('Manager action detail', { actionId: card.id });
  };

  return (
    <View style={s.screen}>
      <AppTopBar
        branchName={currentBranchName}
        canSwitchBranch={canSwitchBranch}
        onPressBranch={() => setBranchSheetOpen(true)}
      />

      <ScrollView
        contentContainerStyle={[
          s.scrollBody,
          { paddingBottom: TAB_BAR_CLEARANCE + insets.bottom },
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[R.blue]} />
        }
        showsVerticalScrollIndicator={false}
      >
        {fleetLoading && !data ? (
          <HomeSkeleton />
        ) : (
          <>
        {/* Solid Royal Blue Hero Summary Card -> Today's Report (R01) */}
        <Pressable
          onPress={() => navigation.navigate('Owner report', { date: reportDate })}
          accessibilityRole="button"
          accessibilityLabel="Today so far, open today's report"
          style={({ pressed }) => [s.heroCard, pressed && { opacity: 0.94 }]}
        >
          <View style={s.heroTopRow}>
            <AppText variant="small" weight="bold" color={R.blueOnLight}>
              {c('todaySoFar') || 'Today so far'} · {formattedDate}
            </AppText>
            <Ionicons name="chevron-forward" size={16} color={R.blueOnLight} />
          </View>

          <View style={s.heroKpiGrid}>
            <View style={s.heroKpiCell}>
              <AppText variant="h1" weight="extrabold" color="#FFFFFF" style={s.heroBigNum} numberOfLines={1}>
                {digestSummary.tripsCount ?? '—'}
              </AppText>
              <AppText variant="small" color={R.blueSoft}>
                {digestSummary.labels.trips}
              </AppText>
            </View>

            <View style={[s.heroKpiCell, s.heroKpiDivided]}>
              <AppText variant="h1" weight="extrabold" color="#FFFFFF" style={s.heroBigNum} numberOfLines={1}>
                {digestSummary.loadedKm ?? '—'}
                {digestSummary.loadedKm != null ? (
                  <AppText variant="body" weight="extrabold" color="#FFFFFF"> km</AppText>
                ) : null}
              </AppText>
              <AppText variant="small" color={R.blueSoft}>
                {digestSummary.labels.loaded}
              </AppText>
            </View>

            <View style={[s.heroKpiCell, s.heroKpiDivided]}>
              <AppText variant="h1" weight="extrabold" color="#FFFFFF" style={s.heroBigNum} numberOfLines={1}>
                {movingCount}
                <AppText variant="body" weight="extrabold" color={R.blueSoft}>
                  {` / ${vehicles.length}`}
                </AppText>
              </AppText>
              <AppText variant="small" color={R.blueSoft} numberOfLines={1}>
                {digestSummary.labels.moving}
              </AppText>
            </View>
          </View>

          <View style={s.heroSubGrid}>
            <View style={s.heroSubCell}>
              <AppText variant="caption" weight="semibold" color={R.blueOnLight}>
                Refuels
              </AppText>
              <AppText variant="body" weight="extrabold" color="#FFFFFF" style={s.heroSubVal} numberOfLines={1}>
                {formatInr(digestSummary.dieselInr)}
              </AppText>
              <AppText variant="caption" color={R.blueSoft} numberOfLines={1}>
                {digestSummary.refuelFills != null || digestSummary.dieselLitres != null
                  ? `${digestSummary.refuelFills ?? '—'} fills · ${digestSummary.dieselLitres ?? '—'} L`
                  : 'Diesel billed today'}
              </AppText>
            </View>

            <View style={[s.heroSubCell, s.heroKpiDivided]}>
              <View style={s.heroLossHead}>
                <View style={s.heroRedDot} />
                <AppText variant="caption" weight="semibold" color={R.blueOnLight}>
                  Fuel loss
                </AppText>
              </View>
              <AppText variant="body" weight="extrabold" color="#FFFFFF" style={s.heroSubVal} numberOfLines={1}>
                {digestSummary.lossInr != null
                  ? formatInr(digestSummary.lossInr)
                  : digestSummary.flaggedFuelCount > 0
                    ? `${digestSummary.flaggedFuelCount} flagged`
                    : '₹0'}
              </AppText>
              <AppText variant="caption" color={R.blueSoft} numberOfLines={1}>
                {digestSummary.lossLitres != null
                  ? `${Math.round(digestSummary.lossLitres)} L · ${digestSummary.flaggedFuelCount || 1} truck`
                  : `${digestSummary.flaggedFuelCount} to check`}
              </AppText>
            </View>

            <View style={[s.heroSubCell, s.heroKpiDivided]}>
              <AppText variant="caption" weight="semibold" color={R.blueOnLight}>
                Idling
              </AppText>
              <AppText variant="body" weight="extrabold" color="#FFFFFF" style={s.heroSubVal} numberOfLines={1}>
                {digestSummary.idlingInr != null
                  ? formatInr(digestSummary.idlingInr)
                  : `${digestSummary.idlingTrucksCount} trucks`}
              </AppText>
              <AppText variant="caption" color={R.blueSoft} numberOfLines={1}>
                {digestSummary.idlingMinutes != null
                  ? `${Math.floor(digestSummary.idlingMinutes / 60)} h ${Math.round(digestSummary.idlingMinutes % 60)} m`
                  : 'Tap for report'}
              </AppText>
            </View>
          </View>
        </Pressable>

        {/* Needs You Now Section (R01) */}
        <View style={s.needsSection}>
          <View style={s.needsHeader}>
            <AppText variant="h2" weight="extrabold" color={R.ink} style={s.needsHeading}>
              {c('needsYouNow') || 'Needs you now'}
            </AppText>
            {cards.length > 0 ? (
              <Pressable
                onPress={() => {
                  if (cards.length > 3) {
                    setShowAllCards((v) => !v);
                  } else {
                    navigation.navigate('Alerts');
                  }
                }}
                accessibilityRole="button"
                style={s.allLinkBtn}
              >
                <AppText variant="small" weight="bold" color={R.blue}>
                  {cards.length > 3 && showAllCards ? c('showLess') : `All ${cards.length}`}
                </AppText>
              </Pressable>
            ) : null}
          </View>

          {(request.loading && !request.data) || (fleetLoading && !data) ? (
            <CardListSkeleton count={3} />
          ) : request.error ? (
            <View style={s.errorBox}>
              <Ionicons name="alert-circle-outline" size={24} color={R.red} />
              <AppText variant="small" weight="semibold" color={R.redInk} style={{ flex: 1 }}>
                {request.error}
              </AppText>
              <Pressable onPress={() => request.reload()} style={s.retryBtn}>
                <AppText variant="caption" weight="bold" color={R.blue}>
                  Retry
                </AppText>
              </Pressable>
            </View>
          ) : cards.length === 0 ? (
            !fleetLoading && data && (vehicles.length === 0 || (data?.drivers || []).length === 0) ? (
              <OnboardingEmptyCard
                navigation={navigation}
                missingTrucks={vehicles.length === 0}
                missingDrivers={(data?.drivers || []).length === 0}
                showQuickFuel
                showSupport={false}
              />
            ) : (
              <View style={{ gap: 10 }}>
                <View style={s.clearCard}>
                  <View style={s.clearIcon}>
                    <Ionicons name="checkmark-circle" size={26} color={R.green} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppText variant="body" weight="extrabold" color={R.ink}>
                      {c('allClear')}
                    </AppText>
                    <AppText variant="small" color={R.muted}>
                      {c('allClearDesc')}
                    </AppText>
                  </View>
                </View>
                <QuickEmptyActions navigation={navigation} showSupport={false} />
              </View>
            )
          ) : (
            <View style={s.cardsStack}>
              {visibleCards.map((card, index) => {
                const urgent = isUrgentCard(card);
                const act = cardPrimaryAction(card, c);
                return (
                  <View key={card.id || index} style={s.actionCard}>
                    <View
                      style={[
                        s.statusDot,
                        { backgroundColor: urgent ? R.red : R.amber },
                      ]}
                    />
                    <Pressable
                      onPress={() => navigation.navigate('Manager action detail', { actionId: card.id })}
                      style={s.actionCardBody}
                    >
                      <AppText variant="body" weight="bold" color={R.ink} numberOfLines={2} style={s.actionTitle}>
                        {card.fact || c('unknown')}
                      </AppText>
                      <AppText variant="small" color={R.muted} numberOfLines={1}>
                        {[
                          card.subject?.plate || card.subject?.label,
                          card.subject?.driverName,
                        ]
                          .filter(Boolean)
                          .join(' · ') || formatRelativeTime(card.openedAt)}
                      </AppText>
                    </Pressable>
                    <Pressable
                      onPress={() => handleCardQuickAction(card)}
                      accessibilityRole="button"
                      style={({ pressed }) => [s.cardCtaBtn, pressed && { opacity: 0.88 }]}
                    >
                      <AppText variant="small" weight="bold" color="#FFFFFF">
                        {act.label}
                      </AppText>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* 2x2 Quick Operational Grid: Approvals / Trips / Fuel / Papers (R01) */}
        <View style={s.toolkitGrid}>
          <View style={s.toolkitRow}>
            <Pressable
              onPress={() => navigation.navigate('Manager approvals')}
              accessibilityRole="button"
              style={({ pressed }) => [s.toolkitTile, pressed && { opacity: 0.88 }]}
            >
              <View style={s.toolkitIconBox}>
                <Svg width={28} height={28} viewBox="0 0 24 24" fill="none" stroke={R.blue} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M7 3h7l5 5v13H7z" />
                  <Path d="M14 3v5h5" />
                  <Path d="M10 14l2 2 4-4" />
                </Svg>
              </View>
              <View style={s.toolkitText}>
                <AppText variant="h3" weight="bold" color={R.ink} numberOfLines={1}>
                  Approvals
                </AppText>
                <AppText
                  variant="body"
                  weight="semibold"
                  color={approvalsPending > 0 ? R.amberInk : R.muted}
                  numberOfLines={1}
                >
                  {approvalsPending} waiting
                </AppText>
              </View>
            </Pressable>

            <Pressable
              onPress={() => navigation.navigate('Fleet trips')}
              accessibilityRole="button"
              style={({ pressed }) => [s.toolkitTile, pressed && { opacity: 0.88 }]}
            >
              <View style={s.toolkitIconBox}>
                <Ionicons name="git-branch-outline" size={28} color={R.blue} />
              </View>
              <View style={s.toolkitText}>
                <AppText variant="h3" weight="bold" color={R.ink} numberOfLines={1}>
                  Trips
                </AppText>
                <AppText variant="body" weight="semibold" color={R.muted} numberOfLines={1}>
                  {activeTripsCount} on the road
                </AppText>
              </View>
            </Pressable>
          </View>

          <View style={s.toolkitRow}>
            <Pressable
              onPress={() => navigation.navigate('Fuel logs')}
              accessibilityRole="button"
              style={({ pressed }) => [s.toolkitTile, pressed && { opacity: 0.88 }]}
            >
              <View style={s.toolkitIconBox}>
                <Ionicons name="speedometer-outline" size={28} color={R.blue} />
              </View>
              <View style={s.toolkitText}>
                <AppText variant="h3" weight="bold" color={R.ink} numberOfLines={1}>
                  Fuel
                </AppText>
                <AppText
                  variant="body"
                  weight="semibold"
                  color={fuelToCheckCount > 0 ? R.redInk : R.muted}
                  numberOfLines={1}
                >
                  {fuelToCheckCount > 0 ? `${fuelToCheckCount} to check` : 'All checked'}
                </AppText>
              </View>
            </Pressable>

            <Pressable
              onPress={() => navigation.navigate('Fleet documents', { kind: 'documents' })}
              accessibilityRole="button"
              style={({ pressed }) => [s.toolkitTile, pressed && { opacity: 0.88 }]}
            >
              <View style={s.toolkitIconBox}>
                <Ionicons name="document-text-outline" size={28} color={R.blue} />
              </View>
              <View style={s.toolkitText}>
                <AppText variant="h3" weight="bold" color={R.ink} numberOfLines={1}>
                  Papers
                </AppText>
                <AppText
                  variant="body"
                  weight="semibold"
                  color={complianceIssuesCount > 0 ? R.redInk : R.greenInk}
                  numberOfLines={1}
                >
                  {complianceIssuesCount > 0 ? `${complianceIssuesCount} to fix` : 'All OK'}
                </AppText>
              </View>
            </Pressable>
          </View>
        </View>
          </>
        )}
      </ScrollView>

      <BranchPickerSheet
        visible={canSwitchBranch && branchSheetOpen}
        branches={branches}
        selectedBranchId={branchId}
        onSelect={(id) => (setBranchId || selectBranch)?.(id)}
        onClose={() => setBranchSheetOpen(false)}
        title={c('branchFilter')}
        allLabel={c('allBranches')}
      />

      <DrivingSafetySheet
        visible={!!safetyCallCard}
        driverName={safetyCallCard?.subject?.driverName || 'Driver'}
        speedKmph={safetyCallCard?.driverSide?.speedKmph}
        onCallAnyway={() => executeCall(safetyCallCard)}
        onClose={() => setSafetyCallCard(null)}
      />
    </View>
  );
}

/**
 * R06: Card detail screen + R17 Remind me later sheet + R16 DrivingSafetySheet
 */
export function ActionDetail({ navigation, route }) {
  const c = useExperienceCopy();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const isOwner = String(user?.role || '').toUpperCase() === 'OWNER';
  const request = useCards();
  const { service, branchId, data } = useManagerData();
  const branch = branchId === 'all' ? undefined : branchId;

  const card = request.data?.find((item) => item.id === route.params?.actionId);
  const isMoving = card?.driverSide?.moving;
  const speed = card?.driverSide?.speedKmph;

  const [snoozeModalOpen, setSnoozeModalOpen] = useState(false);
  const [safetyCallOpen, setSafetyCallOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(null);

  const vehicle = (data?.vehicles || []).find(
    (v) => v.id === card?.subject?.vehicleId || v.plate === card?.subject?.plate,
  );

  const driverName = card?.subject?.driverName || card?.driverSide?.crew?.[0]?.name || 'Driver';
  const driverFirst = firstName(driverName);
  const urgent = isUrgentCard(card);

  const handleCall = () => {
    if (isMoving && speed && speed > 10) {
      setSafetyCallOpen(true);
    } else {
      executeCall();
    }
  };

  const executeCall = () => {
    setSafetyCallOpen(false);
    const phone =
      card?.driverSide?.crew?.[0]?.phone ||
      card?.subject?.phone ||
      card?.driverSide?.phone ||
      '';
    if (phone) {
      Linking.openURL(`tel:${phone}`).catch(() => Alert.alert('Error', c('dialerFailed')));
    } else {
      Alert.alert('Call Driver', 'No verified phone number linked to this driver.');
    }
  };

  const handleMarkHandled = async () => {
    setActionLoading('handled');
    try {
      await service.managerCardOutcome(card.id, { outcome: 'HANDLED', note: 'Resolved on detail screen' }, branch);
      await request.reload();
      navigation.goBack();
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not mark handled.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleSnooze = async (minutes) => {
    setSnoozeModalOpen(false);
    setActionLoading('snooze');
    try {
      const until = new Date(Date.now() + minutes * 60 * 1000).toISOString();
      await service.snoozeManagerCard(card.id, { until }, branch);
      await request.reload();
      navigation.goBack();
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not snooze card.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleEscalate = async () => {
    setActionLoading('escalate');
    try {
      await service.managerCardOutcome(card.id, { outcome: 'ESCALATED', note: 'Escalated to owner from detail screen' }, branch);
      await request.reload();
      navigation.goBack();
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not escalate card.');
    } finally {
      setActionLoading(null);
    }
  };

  const timelineEvents = useMemo(() => {
    if (!card) return [];
    const events = [];

    if (card.driverSide?.positionAt || card.driverSide?.atWheel?.at) {
      events.push({
        id: 'telemetry',
        time: formatShortTime(card.driverSide?.positionAt || card.driverSide?.atWheel?.at),
        label: isMoving
          ? `Moving at ${speed || 0} km/h`
          : `Stopped${card.subject?.siteName ? ` at ${card.subject.siteName}` : ''}`,
        dotColor: isMoving ? R.green : R.amber,
      });
    }

    if (card.openedAt) {
      events.push({
        id: 'opened',
        time: formatShortTime(card.openedAt),
        label: card.fact || 'Action triggered',
        meta: card.threshold
          ? `Limit: ${card.threshold.name || ''} ${card.threshold.value ?? ''} ${card.threshold.unit || ''}`.trim()
          : undefined,
        dotColor: urgent ? R.red : R.amber,
        bold: true,
      });
    }

    (card.actionHistory || []).forEach((act, idx) => {
      events.push({
        id: `hist-${idx}`,
        time: formatShortTime(act.at),
        label: act.action === 'CALL'
          ? 'Called driver'
          : act.action === 'SNOOZE'
            ? 'Remind me set'
            : act.action === 'MARK_HANDLED'
              ? 'Marked handled'
              : act.action,
        meta: typeof act.detail === 'string' ? act.detail : undefined,
        dotColor: R.blue,
      });
    });

    (card.outcomes || []).forEach((out, idx) => {
      events.push({
        id: `out-${idx}`,
        time: formatShortTime(out.at),
        label: `Outcome: ${out.outcome}`,
        meta: out.note || undefined,
        dotColor: R.muted,
      });
    });

    return events;
  }, [card, isMoving, speed, urgent]);

  const headerTitle = useMemo(() => {
    if (!card?.type) return c('managerCards');
    const clean = String(card.type).replace(/_/g, ' ').toLowerCase();
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }, [card?.type, c]);

  return (
    <View style={s.screen}>
      <FlatHeader
        title={headerTitle}
        onBack={() => navigation.goBack()}
        backgroundColor={R.card}
        borderBottom
        right={
          card ? (
            <TonePill
              tone={card.state === 'HANDLED' ? 'ok' : urgent ? 'bad' : 'warn'}
              label={card.state === 'HANDLED' ? 'Handled' : urgent ? 'Urgent' : 'Needs check'}
            />
          ) : null
        }
      />

      <ScrollView
        contentContainerStyle={[
          s.detailScroll,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {request.loading && !card ? (
          <DetailSkeleton />
        ) : request.error && !card ? (
          <View style={s.errorBox}>
            <AppText color={R.redInk}>{request.error}</AppText>
            <Pressable onPress={() => request.reload()} style={s.retryBtn}>
              <AppText variant="small" weight="bold" color={R.blue}>Retry</AppText>
            </Pressable>
          </View>
        ) : card ? (
          <>
            {/* Hero Location + Stat Card (R06) */}
            <View style={[s.detailHeroCard, { borderColor: urgent ? R.redStroke : R.border }]}>
              {vehicle?.coordinates ? (
                <View style={s.detailMapWrap}>
                  <FleetMap vehicles={[vehicle]} style={{ height: 112 }} />
                  {card.subject?.siteName || vehicle?.location ? (
                    <View style={s.mapLocationChip}>
                      <AppText variant="caption" weight="bold" color={R.ink} numberOfLines={1}>
                        {card.subject?.siteName || vehicle?.location}
                      </AppText>
                    </View>
                  ) : null}
                </View>
              ) : (
                <View style={s.detailMapFallback}>
                  <View style={[s.mapFallbackDot, { backgroundColor: urgent ? R.red : R.amber }]} />
                  <View style={s.mapLocationChip}>
                    <AppText variant="caption" weight="bold" color={R.ink} numberOfLines={1}>
                      {card.subject?.siteName || vehicle?.location || card.subject?.plate || 'Location recorded'}
                    </AppText>
                  </View>
                </View>
              )}

              <View style={s.detailHeroStats}>
                <View style={{ flex: 1 }}>
                  <AppText
                    variant="h2"
                    weight="extrabold"
                    color={urgent ? R.redInk : R.amberInk}
                    style={s.detailHeroMain}
                  >
                    {card.threshold?.value != null
                      ? `${card.threshold.value} ${card.threshold.unit || ''}`.trim()
                      : card.fact}
                  </AppText>
                  <AppText variant="small" weight="semibold" color={R.ink} style={{ marginTop: 4 }}>
                    {card.threshold?.value != null ? card.fact : isMoving ? `Moving · ${speed || 0} km/h` : 'Stationary'}
                  </AppText>
                </View>
                {card.threshold?.baseline != null ? (
                  <View style={{ alignItems: 'flex-end' }}>
                    <AppText variant="caption" color={R.muted}>Normal here</AppText>
                    <AppText variant="small" weight="bold" color={R.ink}>
                      {card.threshold.baseline} {card.threshold.unit || ''}
                    </AppText>
                  </View>
                ) : (
                  <AppText variant="caption" color={R.muted}>
                    {formatRelativeTime(card.openedAt)}
                  </AppText>
                )}
              </View>
            </View>

            {/* Driver / Truck Shortcut Row (R06) */}
            <Pressable
              onPress={() => {
                if (card.subject?.vehicleId || vehicle?.id) {
                  navigation.navigate('Vehicle detail', { id: card.subject?.vehicleId || vehicle?.id });
                } else if (card.subject?.driverId) {
                  navigation.navigate('Driver detail', { id: card.subject.driverId });
                }
              }}
              accessibilityRole="button"
              style={({ pressed }) => [s.entityCard, pressed && { opacity: 0.9 }]}
            >
              <View style={s.avatarCircle}>
                <AppText variant="small" weight="extrabold" color={R.blue}>
                  {getInitials(driverName)}
                </AppText>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="body" weight="bold" color={R.ink} numberOfLines={1}>
                  {driverName}
                </AppText>
                <AppText variant="small" color={R.muted} numberOfLines={1}>
                  {[card.subject?.plate || vehicle?.plate, isMoving ? 'moving' : 'stopped']
                    .filter(Boolean)
                    .join(' · ')}
                </AppText>
              </View>
              <Ionicons name="chevron-forward" size={18} color={R.muted} />
            </Pressable>

            {/* What Happened Timeline (R06) */}
            {timelineEvents.length > 0 ? (
              <View style={s.whiteBlock}>
                <SectionLabel title="WHAT HAPPENED" style={{ paddingHorizontal: 0, marginBottom: 8 }} />
                <VerticalTimeline items={timelineEvents} />
              </View>
            ) : null}

            {/* Driver Statement Note (R06) */}
            {card.driverSide?.explanation ? (
              <View style={s.chatPreviewCard}>
                <View style={s.chatPreviewHead}>
                  <AppText variant="small" color={R.muted}>
                    <AppText variant="small" weight="bold" color={R.ink}>
                      Note from {driverFirst}
                    </AppText>
                    {card.driverSide?.positionAt ? ` · ${formatRelativeTime(card.driverSide.positionAt)}` : ''}
                  </AppText>
                </View>
                <View style={s.chatBubble}>
                  <AppText variant="small" color={R.ink}>
                    {card.driverSide.explanation}
                  </AppText>
                </View>
              </View>
            ) : null}

            {/* Evidence list when present */}
            {Array.isArray(card.evidence) && card.evidence.length > 0 ? (
              <View style={s.whiteBlock}>
                <SectionLabel title="WE CHECKED" style={{ paddingHorizontal: 0, marginBottom: 8 }} />
                {card.evidence.map((item, idx) => (
                  <View key={idx} style={[s.evRow, idx > 0 && s.evDivider]}>
                    <AppText variant="small" weight="bold" color={R.ink}>
                      {item.source || 'Telemetry'}
                    </AppText>
                    {item.detail ? (
                      <AppText variant="caption" color={R.muted}>
                        {item.detail}
                      </AppText>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : null}

            {/* Bottom Actions Suite (R06) */}
            <View style={s.detailActionGroup}>
              <Pressable
                onPress={handleCall}
                accessibilityRole="button"
                style={({ pressed }) => [s.callBigBtn, pressed && { opacity: 0.9 }]}
              >
                <Ionicons name="call-outline" size={20} color="#FFFFFF" />
                <AppText variant="body" weight="bold" color="#FFFFFF" style={{ fontSize: 16 }}>
                  Call {driverFirst}
                </AppText>
              </Pressable>

              <View style={s.threeTileRow}>
                <Pressable
                  onPress={handleMarkHandled}
                  disabled={!!actionLoading}
                  accessibilityRole="button"
                  style={({ pressed }) => [s.outcomeTile, pressed && { opacity: 0.85 }]}
                >
                  {actionLoading === 'handled' ? (
                    <ActivityIndicator size="small" color={R.blue} />
                  ) : (
                    <Ionicons name="checkmark" size={22} color={R.blue} />
                  )}
                  <AppText variant="small" weight="bold" color={R.ink}>
                    Handled
                  </AppText>
                </Pressable>

                <Pressable
                  onPress={() => setSnoozeModalOpen(true)}
                  disabled={!!actionLoading}
                  accessibilityRole="button"
                  style={({ pressed }) => [s.outcomeTile, pressed && { opacity: 0.85 }]}
                >
                  <Ionicons name="time-outline" size={22} color={R.blue} />
                  <AppText variant="small" weight="bold" color={R.ink}>
                    Later
                  </AppText>
                </Pressable>

                {!isOwner ? (
                  <Pressable
                    onPress={handleEscalate}
                    disabled={!!actionLoading}
                    accessibilityRole="button"
                    style={({ pressed }) => [s.outcomeTile, pressed && { opacity: 0.85 }]}
                  >
                    {actionLoading === 'escalate' ? (
                      <ActivityIndicator size="small" color={R.blue} />
                    ) : (
                      <Ionicons name="arrow-up" size={22} color={R.blue} />
                    )}
                    <AppText variant="small" weight="bold" color={R.ink}>
                      To owner
                    </AppText>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </>
        ) : (
          <View style={s.clearCard}>
            <AppText variant="small" color={R.muted}>
              {c('unknown')}
            </AppText>
          </View>
        )}
      </ScrollView>

      <RemindMeLaterSheet
        visible={snoozeModalOpen}
        onConfirm={(mins) => handleSnooze(mins)}
        onClose={() => setSnoozeModalOpen(false)}
      />

      <DrivingSafetySheet
        visible={safetyCallOpen}
        driverName={driverName}
        speedKmph={speed}
        onCallAnyway={executeCall}
        onClose={() => setSafetyCallOpen(false)}
      />
    </View>
  );
}

export const ManagerLiveSurface = ManagerLive;
export const DriverTimeline = UnavailableScreen;
export const DriverHelpfulCards = UnavailableScreen;
export function ManagerReviews({ navigation, route }) {
  return <ApprovalsScreen navigation={navigation} route={route} />;
}
export function ManagerDriverDetail(props) {
  return (
    <DriverDetail
      {...props}
      route={{
        ...props.route,
        params: {
          ...props.route?.params,
          id: props.route?.params?.driverId || props.route?.params?.id,
        },
      }}
    />
  );
}

const s = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: R.canvas,
  },
  scrollBody: {
    padding: 16,
    gap: 14,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },

  heroCard: {
    borderRadius: 20,
    backgroundColor: R.blue,
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 10,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroKpiGrid: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  heroKpiCell: {
    flex: 1,
    minWidth: 0,
  },
  heroKpiDivided: {
    paddingLeft: 12,
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255,255,255,0.22)',
  },
  heroBigNum: {
    fontSize: 27,
    lineHeight: 31,
  },
  heroSubGrid: {
    flexDirection: 'row',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.22)',
  },
  heroSubCell: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  heroSubVal: {
    fontSize: 16,
    lineHeight: 20,
  },
  heroLossHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  heroRedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: R.redHeroDot,
  },

  needsSection: {
    gap: 8,
  },
  needsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  needsHeading: {
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.3,
  },
  allLinkBtn: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  cardsStack: {
    gap: 8,
  },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 18,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    flexShrink: 0,
  },
  actionCardBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  actionTitle: {
    fontSize: 15,
    lineHeight: 20,
  },
  cardCtaBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: R.blue,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },

  toolkitGrid: {
    gap: 12,
  },
  toolkitRow: {
    flexDirection: 'row',
    gap: 12,
  },
  toolkitTile: {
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
  toolkitIconBox: {
    width: 52,
    height: 52,
    borderRadius: 15,
    backgroundColor: R.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  toolkitText: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },

  clearCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 18,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
  },
  clearIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: R.greenTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 16,
    backgroundColor: R.redTint,
    borderWidth: 1,
    borderColor: R.redStroke,
  },
  retryBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: R.card,
  },

  detailScroll: {
    padding: 16,
    gap: 12,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  detailHeroCard: {
    borderRadius: 20,
    backgroundColor: R.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  detailMapWrap: {
    height: 112,
    position: 'relative',
    backgroundColor: R.mapCanvas,
  },
  detailMapFallback: {
    height: 92,
    backgroundColor: R.mapCanvas,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  mapFallbackDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 4,
    borderColor: '#FFFFFF',
  },
  mapLocationChip: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    maxWidth: '85%',
  },
  detailHeroStats: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  detailHeroMain: {
    fontSize: 28,
    lineHeight: 32,
  },
  entityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 18,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: R.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  whiteBlock: {
    borderRadius: 18,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  evRow: {
    paddingVertical: 6,
    gap: 2,
  },
  evDivider: {
    borderTopWidth: 1,
    borderTopColor: R.border,
  },
  chatPreviewCard: {
    borderRadius: 18,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  chatPreviewHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chatBubble: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderBottomLeftRadius: 6,
    backgroundColor: R.canvas,
  },
  detailActionGroup: {
    gap: 8,
    marginTop: 4,
  },
  callBigBtn: {
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: R.blue,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  threeTileRow: {
    flexDirection: 'row',
    gap: 8,
  },
  outcomeTile: {
    flex: 1,
    minHeight: 64,
    borderRadius: 14,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
});
