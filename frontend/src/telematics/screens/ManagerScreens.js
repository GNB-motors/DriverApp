import { VehicleCrewCard } from './CrewScreens';
import HistoricalTripScreen from './HistoricalTripScreen';
import Notifications from '../../services/notificationsModule';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { APP_VERSION } from '../services/appIdentity';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  PanResponder,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import {
  AppText,
  Button,
  Card,
  colors,
  radius,
} from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useManagerData } from '../context/ManagerDataContext';
import {
  AlertRow,
  DataState,
  DriverRow,
  DutyCard,
  KpiCard,
  SectionHeading,
  VehicleRow,
} from '../components';
import FleetMap from '../components/FleetMap';
import LiveFleetMap from '../components/LiveFleetMap';
import VehicleLiveActions from '../components/VehicleLiveActions';
import SupportCaricature from '../components/SupportCaricature';
import { SUPPORT_CONTACTS, callSupportContact, messageSupportContact } from '../../services/supportContacts';
import { CardListSkeleton } from '../components/SkeletonLoader';
import { OnboardingEmptyCard } from '../components/OnboardingEmptyCard';
import PartialStarRating from '../components/PartialStarRating';
import EntityDocumentsSection, { TruckPapersBottomSheet } from '../components/EntityDocumentsSection';
import { recentTrips, tripDetail } from '../services/tripSummary';
import { istDay } from '../services/ownerReport';
import { MenuRow } from './DriverScreens';
import {
  R,
  TAB_BAR_CLEARANCE,
  firstName,
  formatInr,
  formatShortDuration,
  getInitials,
} from '../theme/redesignTheme';
import {
  AppTopBar,
  BranchPickerSheet,
  DrivingSafetySheet,
  FlatHeader,
  PillFilterRow,
  SectionLabel,
  TonePill,
  VerticalTimeline,
} from '../components/RedesignPrimitives';

const money = (value) => `₹${Number(value).toLocaleString('en-IN')}`;
const roleText = (t, key, fallback) => t('roleDesign', key) || fallback;
const formatShortDate = (value) =>
  new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });

function formatShortTime(iso) {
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

function Empty({
  title = 'Nothing to show',
  detail = 'No records in this branch.',
}) {
  return (
    <View style={s.emptyCard}>
      <Ionicons name="checkmark-circle-outline" size={28} color={R.blue} />
      <AppText variant="h3" weight="bold" center color={R.ink}>
        {title}
      </AppText>
      <AppText variant="small" color={R.muted} center>
        {detail}
      </AppText>
    </View>
  );
}

function Unavailable() {
  return (
    <Empty
      title="Record unavailable"
      detail="Refresh this view or choose another record in the selected branch."
    />
  );
}

/**
 * Clean flat wrapper replacing the giant blue gradient across Manager & Owner sub-screens (R06-R29).
 */
export function ManagerPage({
  navigation,
  title,
  subtitle,
  action,
  children,
  allowEmpty = false,
  showSourceErrors = true,
}) {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const {
    data,
    loading,
    error,
    refresh,
    branchId,
    branches,
    selectBranch,
    setBranchId,
    canSwitchBranch,
  } = useManagerData();
  const [branchSheetOpen, setBranchSheetOpen] = useState(false);
  const showBack = navigation?.getState?.()?.type === 'stack' && navigation?.canGoBack?.();
  const currentBranchName =
    branches.find((b) => String(b.id) === String(branchId))?.name ||
    (branchId === 'all' ? 'All branches' : 'Branch');

  return (
    <View style={s.screen}>
      {focused ? <StatusBar style="dark" /> : null}
      <FlatHeader
        title={title}
        subtitle={subtitle}
        onBack={showBack ? () => navigation.goBack() : undefined}
        backgroundColor={R.card}
        borderBottom
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {canSwitchBranch && branches.length > 1 ? (
              <Pressable
                onPress={() => setBranchSheetOpen(true)}
                style={s.headerBranchPill}
              >
                <AppText variant="caption" weight="bold" color={R.blue} numberOfLines={1}>
                  {currentBranchName}
                </AppText>
                <Ionicons name="chevron-down" size={13} color={R.blue} />
              </Pressable>
            ) : null}
            {action || null}
          </View>
        }
      />
      <KeyboardAvoidingView
        style={s.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          refreshControl={
            <RefreshControl
              refreshing={loading && !!data}
              onRefresh={refresh}
              tintColor={R.blue}
              colors={[R.blue]}
            />
          }
          contentContainerStyle={[
            s.pageBody,
            { paddingBottom: Math.max(insets.bottom + 24, 32) },
          ]}
        >
          {error && !allowEmpty ? (
            <DataState state="error" onRetry={refresh} />
          ) : !data && !allowEmpty ? (
            <DataState state="loading" />
          ) : (
            <>
              {showSourceErrors &&
                Object.entries(data?.errors || {}).map(([key, message]) => (
                  <Card key={key}>
                    <AppText color={R.redInk}>
                      {key}: {message}
                    </AppText>
                  </Card>
                ))}
              {children}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <BranchPickerSheet
        visible={canSwitchBranch && branchSheetOpen}
        branches={branches}
        selectedBranchId={branchId}
        onSelect={(id) => (setBranchId || selectBranch)?.(id)}
        onClose={() => setBranchSheetOpen(false)}
      />
    </View>
  );
}

export function RecentTrips({ navigation, data }) {
  const trips = recentTrips(data?.trips);
  const plates = Object.fromEntries(
    (data?.vehicles || []).map((v) => [v.id, v.plate]),
  );
  return (
    <>
      <SectionHeading
        title="Recent trips"
        caption="Latest GPS-detected journeys."
      />
      {trips.map((trip) => (
        <MenuRow
          key={trip.id}
          title={`${trip.from} → ${trip.to}`}
          detail={tripDetail(trip, plates[trip.vehicleId])}
          icon="navigate-outline"
          onPress={() => navigation.navigate('Manager trip', { id: trip.id })}
        />
      ))}
      {data && !data.errors?.trips && !trips.length ? (
        <Card>
          <AppText weight="semibold">No trips yet.</AppText>
          <AppText muted>
            Journeys appear here once trucks are detected on the road.
          </AppText>
        </Card>
      ) : null}
      {trips.length > 0 ? (
        <Button
          label="View all trips"
          variant="secondary"
          onPress={() => navigation.navigate('Fleet trips')}
        />
      ) : null}
    </>
  );
}

export function ManagerHome({ navigation }) {
  const { t } = useLanguage();
  const { data, loading } = useManagerData();
  const vehicleCount = data?.errors?.vehicles ? '—' : data?.vehicles.length ?? 0;
  const driverCount = data?.errors?.drivers ? '—' : data?.drivers.length ?? 0;
  const pendingFuel = data?.errors?.fuel
    ? null
    : data?.fuel.filter((item) => item.status === 'Pending review').length ?? 0;

  return (
    <ManagerPage
      navigation={navigation}
      title="Fleet overview"
      subtitle={roleText(t, 'managerHomeSubtitle', 'Live positions, drivers, and recent trips.')}
    >
      <View style={s.metricsRow}>
        <KpiCard
          value={vehicleCount}
          label="Trucks"
          icon="bus-outline"
          caption={`${data?.vehicles?.filter((v) => v.status === 'moving').length || 0} moving`}
        />
        <KpiCard
          value={driverCount}
          label="Drivers"
          icon="people-outline"
          caption="Assigned in branch"
        />
        <KpiCard
          value={pendingFuel == null ? '—' : pendingFuel}
          label="Pending fuel slips"
          icon="water-outline"
          caption="Needs review"
        />
      </View>
      {loading && !data ? (
        <CardListSkeleton count={2} />
      ) : data && (vehicleCount === 0 || driverCount === 0) ? (
        <OnboardingEmptyCard
          navigation={navigation}
          missingTrucks={vehicleCount === 0}
          missingDrivers={driverCount === 0}
          showQuickFuel
        />
      ) : null}
      <RecentTrips navigation={navigation} data={data} />
      <Button
        label="Explore fleet"
        variant="secondary"
        onPress={() => navigation.navigate('Fleet')}
      />
    </ManagerPage>
  );
}

/**
 * R03: Live (centre)
 * - Full-screen interactive LiveFleetMap on canvas
 * - Floating Search pill ("Find a truck or driver") + Branch pill (lock or Owner switcher)
 * - Filter pills ("All N", "Moving N", "Stopped N", "Offline N")
 * - Bottom docked half-sheet listing trucks w/ highlighted active row + Open truck / Message / Call
 */
export function ManagerLive({ navigation }) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const mapRef = useRef(null);
  const carouselRef = useRef(null);
  const carouselScroll = useRef({ offset: 0, timer: null, dragging: false });
  const listScrollOffset = useRef(0);
  const { current: scroll } = carouselScroll;
  const { data, loading, branchId } = useManagerData();
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const searchQuery = search.trim().toLowerCase();
  const [cardId, setCardId] = useState(null);
  const [focusedId, setFocusedId] = useState(null);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [safetyTarget, setSafetyTarget] = useState(null);
  const [mapLayout, setMapLayout] = useState({ width: 0, height: 0 });

  const allVehicles = useMemo(() => data?.vehicles || [], [data?.vehicles]);
  const driversById = useMemo(() => {
    const map = {};
    (data?.drivers || []).forEach((d) => {
      if (d.id) map[String(d.id)] = d;
      if (d._id) map[String(d._id)] = d;
      if (d.vehicleId) map[`veh:${d.vehicleId}`] = d;
    });
    return map;
  }, [data?.drivers]);

  const counts = useMemo(() => {
    const moving = allVehicles.filter((v) => v.status === 'moving').length;
    const idling = allVehicles.filter((v) => v.status === 'idling').length;
    const stopped = allVehicles.filter((v) => v.status === 'stopped').length;
    const offline = allVehicles.filter((v) => v.status === 'offline').length;
    return { all: allVehicles.length, moving, idling, stopped, offline };
  }, [allVehicles]);

  const matchingVehicles = useMemo(() => {
    if (!searchQuery) return allVehicles;
    return allVehicles.filter((v) => {
      const drv = driversById[String(v.driverId)] || driversById[`veh:${v.id}`];
      return `${v.plate || ''} ${v.model || ''} ${drv?.name || ''} ${v.location || ''}`
        .toLowerCase()
        .includes(searchQuery);
    });
  }, [allVehicles, searchQuery, driversById]);
  const vehicles = useMemo(
    () => filter === 'all' ? matchingVehicles : matchingVehicles.filter((v) => v.status === filter),
    [matchingVehicles, filter],
  );

  const mapVehicles = useMemo(
    () => vehicles.filter((v) => {
      const { latitude, longitude } = v.coordinates || {};
      return Number.isFinite(latitude) && Number.isFinite(longitude) &&
        Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 &&
        (Math.abs(latitude) > 0.001 || Math.abs(longitude) > 0.001);
    }),
    [vehicles],
  );

  const resetCard = () => {
    clearTimeout(scroll.timer);
    scroll.dragging = false;
    setCardId(null);
    setFocusedId(null);
  };

  const changeFilter = (status) => {
    if (status === filter) return;
    resetCard();
    setFilter(status);
  };

  const changeSearch = (text) => {
    if (text.trim().toLowerCase() !== searchQuery) resetCard();
    setSearch(text);
  };

  useEffect(() => {
    if (cardId != null && !vehicles.some((v) => v.id === cardId)) setCardId(null);
    if (focusedId != null && !mapVehicles.some((v) => v.id === focusedId)) setFocusedId(null);
  }, [cardId, focusedId, mapVehicles, vehicles]);

  const selectVehicle = useCallback((v) => {
    clearTimeout(scroll.timer);
    setCardId(v.id);
    const located = mapVehicles.find((vehicle) => vehicle.id === v.id);
    setFocusedId(located ? v.id : null);
    if (located) mapRef.current?.focus(located, { closeUp: true });
    else mapRef.current?.showFleet();
  }, [mapVehicles, scroll]);

  const handleCallDriver = (v, drv) => {
    const phone = drv?.mobileNumber || drv?.phone;
    if (!phone) {
      Alert.alert('Call Driver', 'No verified mobile number for this driver.');
      return;
    }
    const isMoving = v.status === 'moving' && (v.speedKmph || v.speed || 0) > 10;
    if (isMoving) {
      setSafetyTarget({ driverName: drv?.name || 'Driver', speed: v.speedKmph || v.speed || 0, phone });
    } else {
      Linking.openURL(`tel:${phone}`).catch(() => Alert.alert('Error', 'Could not open dialer.'));
    }
  };

  const statusMeta = (v) => {
    if (v.status === 'moving') {
      return {
        dot: R.green,
        fg: R.greenInk,
        big: v.speedKmph != null || v.speed != null ? `${Math.round(v.speedKmph ?? v.speed ?? 0)} km/h` : 'Moving',
        state: 'Moving',
      };
    }
    if (v.status === 'idling') {
      return { dot: R.amber, fg: R.amberInk, big: v.silentForMin ? `${v.silentForMin} min` : 'Idling', state: 'Idling' };
    }
    if (v.status === 'stopped') {
      const longStop = (v.silentForMin || 0) >= 30;
      return {
        dot: longStop ? R.red : R.amber,
        fg: longStop ? R.redInk : R.amberInk,
        big: v.silentForMin ? `${v.silentForMin} min` : 'Stopped',
        state: longStop ? 'Long stop' : 'Stopped',
      };
    }
    return { dot: R.subtle, fg: R.muted, big: formatShortTime(v.updatedAt) || 'Offline', state: 'Offline' };
  };

  const carouselWidth = Math.min(windowWidth, 640);
  const carouselCardWidth = carouselWidth - (vehicles.length > 1 ? 44 : 28);
  const carouselSnap = carouselCardWidth + 10;

  const cardIndex = Math.max(0, vehicles.findIndex((v) => v.id === cardId));
  const activeCardId = vehicles[cardIndex]?.id;

  useEffect(() => () => clearTimeout(scroll.timer), [scroll]);
  useEffect(() => {
    if (sheetExpanded || !carouselRef.current) return;
    const offset = cardIndex * carouselSnap;
    if (Math.abs(scroll.offset - offset) > 2) {
      clearTimeout(scroll.timer);
      scroll.offset = offset;
      carouselRef.current.scrollToOffset({ offset, animated: false });
    }
  }, [cardIndex, carouselSnap, filter, scroll, searchQuery, sheetExpanded, vehicles.length]);

  const finishCarouselScroll = (offset = scroll.offset) => {
    clearTimeout(scroll.timer);
    scroll.offset = offset;
    const index = Math.max(0, Math.min(vehicles.length - 1, Math.round(offset / carouselSnap)));
    const target = vehicles[index];
    if (target && target.id !== activeCardId) selectVehicle(target);
  };

  const scheduleCarouselFocus = () => {
    clearTimeout(scroll.timer);
    // Short drags and web scrolling may end without a momentum event.
    scroll.timer = setTimeout(finishCarouselScroll, 160);
  };

  const hasFleetZero = !loading && Boolean(data) && allVehicles.length === 0;
  const compactSheetHeight = hasFleetZero
    ? Math.min(300 + insets.bottom, Math.round(windowHeight * 0.45))
    : Math.min(
        (vehicles.length ? 304 : 256) + insets.bottom,
        Math.round(windowHeight * (vehicles.length ? 0.64 : 0.48)),
      );
  const expandedSheetHeight = Math.max(compactSheetHeight, Math.min(540 + insets.bottom, Math.round(windowHeight * 0.66)));
  const activeSheetHeight = sheetExpanded ? expandedSheetHeight : compactSheetHeight;
  const [animatedSheetHeight] = useState(() => new Animated.Value(compactSheetHeight));
  const controlsBottom = useMemo(() => Animated.add(animatedSheetHeight, 12), [animatedSheetHeight]);

  useEffect(() => {
    animatedSheetHeight.setValue(activeSheetHeight);
    return () => animatedSheetHeight.stopAnimation();
  }, [activeSheetHeight, animatedSheetHeight]);

  const showSheetView = useCallback((expanded) => {
    clearTimeout(scroll.timer);
    scroll.dragging = false;
    Animated.timing(animatedSheetHeight, {
      toValue: expanded ? expandedSheetHeight : compactSheetHeight,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (!finished || sheetExpanded === expanded) return;
      if (expanded) {
        scroll.offset = 0;
        listScrollOffset.current = 0;
      }
      setSheetExpanded(expanded);
    });
  }, [animatedSheetHeight, compactSheetHeight, expandedSheetHeight, scroll, sheetExpanded]);

  const sheetPanResponder = useMemo(
    () => {
      let dragStartHeight = activeSheetHeight;
      let dragStartY = 0;
      const draggedHeight = (dy) => dragStartHeight - (dy - dragStartY);
      return PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, gs) =>
          Math.abs(gs.dy) > Math.max(10, Math.abs(gs.dx)) &&
          (sheetExpanded ? gs.dy > 0 : gs.dy < 0),
        onPanResponderGrant: (_, gs) => {
          dragStartY = gs.dy;
          animatedSheetHeight.stopAnimation((height) => { dragStartHeight = height; });
          clearTimeout(scroll.timer);
        },
        onPanResponderMove: (_, gs) => {
          const height = Math.min(expandedSheetHeight, Math.max(compactSheetHeight, draggedHeight(gs.dy)));
          animatedSheetHeight.setValue(height);
        },
        onPanResponderRelease: (_, gs) => {
          const projectedHeight = draggedHeight(gs.dy) - gs.vy * 110;
          const travel = expandedSheetHeight - compactSheetHeight;
          const snapThreshold = compactSheetHeight + travel * (sheetExpanded ? 0.58 : 0.42);
          showSheetView(projectedHeight >= snapThreshold);
        },
        onPanResponderTerminate: () => showSheetView(sheetExpanded),
      });
    },
    [activeSheetHeight, animatedSheetHeight, compactSheetHeight, expandedSheetHeight, scroll, sheetExpanded, showSheetView],
  );
  const sheetBodyGestures = {
    ...sheetPanResponder.panHandlers,
    onMoveShouldSetResponderCapture: (event) =>
      (!sheetExpanded || listScrollOffset.current <= 1) &&
      sheetPanResponder.panHandlers.onMoveShouldSetResponderCapture(event),
  };

  const mapTopInset = Math.min(insets.top + 104, Math.round(mapLayout.height * 0.28));
  const mapBottomInset = Math.max(0, Math.min(activeSheetHeight + 12, mapLayout.height - mapTopInset - 96));

  const filterChips = [
    { value: 'all', label: `All ${counts.all}` },
    { value: 'moving', label: `Moving ${counts.moving}`, dotColor: '#0C9F41' },
    { value: 'idling', label: `Idling ${counts.idling}`, dotColor: '#F97316' },
    { value: 'stopped', label: `Stopped ${counts.stopped}`, dotColor: '#9333EA' },
    { value: 'offline', label: `Offline ${counts.offline}`, dotColor: '#9CA3AF' },
  ];

  const filterCountTitle =
    filter === 'moving'
      ? `${vehicles.length} moving`
      : filter === 'idling'
        ? `${vehicles.length} idling`
        : filter === 'stopped'
          ? `${vehicles.length} stopped`
          : filter === 'offline'
            ? `${vehicles.length} offline`
            : `${vehicles.length} ${vehicles.length === 1 ? 'truck' : 'trucks'}`;

  const renderTruckRow = (v, isSelected, compact = false) => {
    const drv = driversById[String(v.driverId)] || driversById[`veh:${v.id}`];
    const meta = statusMeta(v);
    return (
      <View
        key={v.id}
        style={[
          s.liveTruckCard,
          isSelected && s.liveTruckCardSelected,
        ]}
      >
        <Pressable
          onPress={() => selectVehicle(v)}
          accessibilityRole="button"
          accessibilityLabel={`Show ${v.plate} on map`}
          style={s.liveTruckMainRow}
        >
          <View style={[s.truckCircle, { backgroundColor: meta.dot }]}>
            <Ionicons name="bus" size={18} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="body" weight="extrabold" color={R.ink} numberOfLines={1}>
              {v.plate}
            </AppText>
            <AppText variant="small" color={R.muted} numberOfLines={1}>
              {[drv?.name || 'No driver', v.location || v.model || 'Location updating'].join(' · ')}
            </AppText>
          </View>
          <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
            <AppText variant="body" weight="extrabold" color={meta.fg}>
              {meta.big}
            </AppText>
            <AppText variant="caption" weight="bold" color={meta.fg}>
              {meta.state}
            </AppText>
          </View>
          {compact ? (
            <Pressable
              onPress={() => navigation.navigate('Vehicle detail', { id: v.id })}
              accessibilityRole="button"
              accessibilityLabel="Open truck details"
              style={s.compactOpenPill}
            >
              <AppText variant="caption" weight="bold" color="#FFFFFF">
                Open
              </AppText>
            </Pressable>
          ) : null}
        </Pressable>

        {(compact || isSelected) && (
          <View style={s.liveTruckRouteActions}>
            <VehicleLiveActions key={`${branchId}:${v.id}`} vehicle={v} navigation={navigation} />
          </View>
        )}
        {isSelected && !compact ? (
          <View style={s.liveTruckActions}>
            <Pressable
              onPress={() => navigation.navigate('Vehicle detail', { id: v.id })}
              style={({ pressed }) => [s.openTruckBtn, pressed && { opacity: 0.9 }]}
            >
              <AppText variant="small" weight="bold" color="#FFFFFF">
                {meta.state === 'Long stop' ? 'See truck details' : 'Open truck'}
              </AppText>
            </Pressable>
            {drv ? (
              <Pressable
                onPress={() => handleCallDriver(v, drv)}
                accessibilityLabel="Call driver"
                style={s.squareIconBtn}
              >
                <Ionicons name="call-outline" size={18} color={R.blue} />
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={s.liveScreen}>
      <StatusBar style="dark" />
      <View
        style={s.liveMapLayer}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width > 0 && height > 0) {
            setMapLayout((prev) =>
              prev.width === width && prev.height === height ? prev : { width, height },
            );
          }
        }}
      >
        {mapLayout.width > 0 && mapLayout.height > 0 ? (
          <LiveFleetMap
            ref={mapRef}
            vehicles={mapVehicles}
            selectedId={focusedId}
            overviewKey={`${branchId}:${filter}:${searchQuery}:${sheetExpanded}`}
            onSelectVehicle={selectVehicle}
            onClearSelection={() => setFocusedId(null)}
            topInset={mapTopInset}
            bottomInset={mapBottomInset}
          />
        ) : null}
      </View>

      {/* Top Floating Search & Filters (R03) */}
      <View
        pointerEvents="box-none"
        style={[
          s.liveTopOverlay,
          {
            top: insets.top + 10,
            left: 12 + insets.left,
            right: 12 + insets.right,
          },
        ]}
      >
        <View style={s.liveSearchRow}>
          <View style={s.liveSearchPill}>
            <Ionicons name="search-outline" size={18} color={R.muted} />
            <TextInput
              value={search}
              onChangeText={changeSearch}
              placeholder="Find a truck or driver"
              placeholderTextColor={R.subtle}
              style={s.liveSearchInput}
            />
            {search ? (
              <Pressable onPress={() => changeSearch('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={R.subtle} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <PillFilterRow
          options={filterChips}
          value={filter}
          onChange={changeFilter}
        />

        {loading && !data ? (
          <View style={s.liveStatusNotice}>
            <Ionicons name="radio-outline" size={14} color={R.blue} />
            <AppText variant="caption" weight="bold" color={R.ink}>
              Finding trucks on map...
            </AppText>
          </View>
        ) : vehicles.length > 0 && mapVehicles.length === 0 ? (
          <View style={s.liveStatusNotice}>
            <Ionicons name="radio-outline" size={14} color={R.amberInk} />
            <AppText variant="caption" weight="bold" color={R.amberInk} style={{ flex: 1 }}>
              GPS not updating yet for {vehicles.length} {vehicles.length === 1 ? 'truck' : 'trucks'}
            </AppText>
          </View>
        ) : null}
      </View>

      {/* Map controls floating right above the sheet */}
      <Animated.View
        pointerEvents="box-none"
        style={[s.liveMapControls, { bottom: controlsBottom }]}
      >
        {mapVehicles.length > 0 ? (
          <Pressable
            onPress={() => {
              clearTimeout(scroll.timer);
              setFocusedId(null);
              mapRef.current?.showFleet();
            }}
            accessibilityRole="button"
            accessibilityLabel="Fit matching trucks on map"
            style={s.fitFleetBtn}
          >
            <Ionicons name="locate-outline" size={16} color={R.blue} />
            <AppText variant="caption" weight="bold" color={R.blue}>
              Fit all
            </AppText>
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => navigation.navigate('Fleet map', { filter })}
          accessibilityRole="button"
          accessibilityLabel="Expand live map"
          style={s.expandMapBtn}
        >
          <Ionicons name="expand-outline" size={18} color={R.ink} />
        </Pressable>
      </Animated.View>

      {/* Collapsible & Swipable Bottom Sheet (map-first by default, horizontal swipe cards) */}
      <Animated.View
        style={[
          s.liveSheet,
          {
            height: animatedSheetHeight,
            paddingBottom: TAB_BAR_CLEARANCE + insets.bottom,
          },
        ]}
      >
        <View {...sheetPanResponder.panHandlers}>
          <Pressable
            onPress={() => showSheetView(!sheetExpanded)}
            accessibilityRole="button"
            accessibilityLabel={sheetExpanded ? 'Collapse truck list' : 'Expand truck list'}
            accessibilityState={{ expanded: sheetExpanded }}
            style={s.sheetHandle}
          >
            <Ionicons name={sheetExpanded ? 'chevron-down' : 'chevron-up'} size={20} color={R.muted} />
          </Pressable>
          <View style={s.liveSheetHeader}>
            <View style={s.liveSheetTitle}>
              <AppText variant="h3" weight="extrabold" color={R.ink}>{filterCountTitle}</AppText>
              {!sheetExpanded && vehicles.length > 1 ? (
                <AppText variant="caption" color={R.muted}>
                  {cardIndex + 1} of {vehicles.length}
                  {!focusedId && mapVehicles.some((v) => v.id === activeCardId) ? ' · Tap to focus' : ''}
                </AppText>
              ) : null}
            </View>
            <View style={s.sheetViewSwitch}>
              {[
                { label: 'Cards', icon: 'albums-outline', expanded: false },
                { label: 'List', icon: 'list-outline', expanded: true },
              ].map(({ label, icon, expanded }) => {
                const active = sheetExpanded === expanded;
                const color = active ? R.blue : R.muted;
                return (
                  <Pressable
                    key={label}
                    accessibilityRole="button"
                    accessibilityLabel={`Show truck ${label.toLowerCase()}`}
                    accessibilityState={{ selected: active }}
                    onPress={() => showSheetView(expanded)}
                    style={[s.sheetViewOption, active && s.sheetViewOptionActive]}
                  >
                    <Ionicons name={icon} size={16} color={color} />
                    <AppText variant="caption" weight="bold" color={color}>{label}</AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        <View {...sheetBodyGestures} style={s.liveSheetBody}>
          {sheetExpanded ? (
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={s.liveSheetList}
              showsVerticalScrollIndicator={false}
              onScroll={(event) => { listScrollOffset.current = event.nativeEvent.contentOffset.y; }}
              scrollEventThrottle={16}
              bounces={false}
            >
              {loading && !data ? (
                <CardListSkeleton count={3} />
              ) : vehicles.length === 0 ? (
                <View style={s.emptyCard}>
                  <AppText variant="body" weight="bold" color={R.ink}>
                    {filter === 'moving' && allVehicles.length > 0
                      ? 'No moving trucks right now'
                      : 'No trucks match'}
                  </AppText>
                  <AppText variant="small" color={R.muted} center>
                    {filter === 'moving' && allVehicles.length > 0
                      ? 'Switch to Idling, Stopped, or view all trucks.'
                      : 'Change filter or search query to see trucks.'}
                  </AppText>
                  {filter !== 'all' && allVehicles.length > 0 ? (
                    <Pressable onPress={() => changeFilter('all')} style={s.showAllFallbackBtn}>
                      <AppText variant="small" weight="bold" color={R.blue}>
                        Show all ({allVehicles.length})
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>
              ) : (
                vehicles.map((v) => renderTruckRow(v, v.id === activeCardId))
              )}
            </ScrollView>
          ) : (
            <View style={[s.liveCarouselWrap, { width: carouselWidth }]}>
              {loading && !data ? (
                <View style={{ paddingHorizontal: 14 }}>
                  <CardListSkeleton count={1} />
                </View>
              ) : hasFleetZero ? (
                <View style={{ paddingHorizontal: 12 }}>
                  <OnboardingEmptyCard
                    compact
                    navigation={navigation}
                    missingTrucks
                    missingDrivers={(data?.drivers || []).length === 0}
                  />
                </View>
              ) : vehicles.length === 0 ? (
                <View style={{ paddingHorizontal: 14 }}>
                  <View style={s.liveCompactEmptyRow}>
                    <AppText variant="small" weight="semibold" color={R.muted} style={{ flex: 1 }}>
                      {filter === 'moving'
                        ? 'No moving trucks right now'
                        : `No ${filter === 'all' ? '' : `${filter} `}trucks match`}
                    </AppText>
                    {filter !== 'all' && allVehicles.length > 0 ? (
                      <Pressable onPress={() => changeFilter('all')} style={s.showAllFallbackBtn}>
                        <AppText variant="caption" weight="bold" color={R.blue}>
                          Show all ({allVehicles.length})
                        </AppText>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ) : (
                <FlatList
                  ref={carouselRef}
                  data={vehicles}
                  extraData={activeCardId}
                  keyExtractor={(item, idx) => String(item.id || item.plate || idx)}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  pagingEnabled={Platform.OS === 'web'}
                  style={Platform.OS === 'web' ? { scrollPaddingLeft: 14 } : undefined}
                  snapToInterval={carouselSnap}
                  snapToAlignment="start"
                  initialScrollIndex={cardIndex > 0 ? cardIndex : undefined}
                  decelerationRate="fast"
                  contentContainerStyle={{ paddingLeft: 14, paddingRight: vehicles.length > 1 ? 30 : 14, gap: 10 }}
                  getItemLayout={(_, index) => ({
                    length: carouselSnap,
                    offset: carouselSnap * index,
                    index,
                  })}
                  scrollEventThrottle={16}
                  onScrollBeginDrag={() => {
                    scroll.dragging = true;
                    clearTimeout(scroll.timer);
                  }}
                  onScroll={(event) => {
                    scroll.offset = event.nativeEvent.contentOffset.x;
                    if (!scroll.dragging) scheduleCarouselFocus();
                  }}
                  onScrollEndDrag={() => {
                    scroll.dragging = false;
                    scheduleCarouselFocus();
                  }}
                  onMomentumScrollEnd={(event) => {
                    scroll.dragging = false;
                    finishCarouselScroll(event.nativeEvent.contentOffset.x);
                  }}
                  renderItem={({ item }) => (
                    <View style={{ width: carouselCardWidth }}>
                      {renderTruckRow(item, item.id === activeCardId, true)}
                    </View>
                  )}
                />
              )}
            </View>
          )}
        </View>
      </Animated.View>

      <DrivingSafetySheet
        visible={!!safetyTarget}
        driverName={safetyTarget?.driverName}
        speedKmph={safetyTarget?.speed}
        onCallAnyway={() => {
          const phone = safetyTarget?.phone;
          setSafetyTarget(null);
          if (phone) Linking.openURL(`tel:${phone}`).catch(() => {});
        }}
        onClose={() => setSafetyTarget(null)}
      />
    </View>
  );
}

export function Fleet({ navigation }) {
  const { data, loading, service, branchId } = useManagerData();
  const { enableNotifications } = useAuth();
  const [search, setSearch] = useState('');
  const [paperData, setPaperData] = useState(null);
  const [parkingData, setParkingData] = useState(null);
  const parkingRevision = useRef(0);
  useFocusEffect(useCallback(() => {
    if (!service) return;
    let active = true;
    const revision = parkingRevision.current;
    service.listParkingAlarms()
      .then((ids) => {
        if (active && revision === parkingRevision.current) setParkingData({ service, ids: new Set(ids) });
      })
      .catch(() => {});
    return () => { active = false; };
  }, [service]));
  const parkingIds = parkingData?.service === service ? parkingData?.ids : null;
  const setParking = async (vehicleId, enabled) => {
    if (enabled && Platform.OS !== 'web' && !(await enableNotifications?.())) {
      throw new Error('Enable notifications on this phone to receive parking alerts.');
    }
    parkingRevision.current += 1;
    const armed = await service.setParkingAlarm(vehicleId, enabled);
    setParkingData((current) => {
      if (current?.service !== service) return current;
      const ids = new Set(current.ids);
      if (armed) ids.add(vehicleId);
      else ids.delete(vehicleId);
      return { service, ids };
    });
  };
  useFocusEffect(useCallback(() => {
    if (!service) return;
    let active = true;
    service.listFleetPaperDigests(branchId)
      .then((digests) => {
        if (active) setPaperData({ service, branchId, digests });
      })
      .catch(() => {
        if (active) setPaperData({ service, branchId, digests: null });
      });
    return () => { active = false; };
  }, [service, branchId]));
  const currentPaperData = paperData && paperData.service === service && paperData.branchId === branchId ? paperData : null;
  const vehicles =
    data?.vehicles.filter((v) =>
      `${v.plate} ${v.model}`.toLowerCase().includes(search.trim().toLowerCase()),
    ) || [];
  return (
    <ManagerPage
      navigation={navigation}
      title="Your fleet"
      subtitle="Every truck, one clear view."
    >
      <View style={s.searchBoxRow}>
        <Ionicons name="search-outline" size={18} color={R.muted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Plate or model"
          placeholderTextColor={R.subtle}
          style={s.searchBoxInput}
        />
      </View>
      {vehicles.map((v) => (
        <VehicleRow
          key={v.id}
          vehicle={v}
          paperDigest={currentPaperData?.digests?.get(v.id)}
          paperPending={Boolean(service && !currentPaperData)}
          parkingAlarm={parkingIds?.has(v.id) ?? false}
          onParkingAlarmChange={parkingIds && /^[a-f0-9]{24}$/i.test(v.id) ? (enabled) => setParking(v.id, enabled) : undefined}
          onPress={() => navigation.navigate('Vehicle detail', { id: v.id })}
        />
      ))}
      {loading && !data ? (
        <CardListSkeleton count={4} />
      ) : !vehicles.length && !data?.errors?.positions && !data?.errors?.vehicles ? (
        !loading && data && !(data?.vehicles || []).length ? (
          <OnboardingEmptyCard
            navigation={navigation}
            missingTrucks
            missingDrivers={!(data?.drivers || []).length}
          />
        ) : (
          <Empty />
        )
      ) : null}
    </ManagerPage>
  );
}

/**
 * R07: Truck (VehicleDetail)
 */
export function VehicleDetail({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { token } = useAuth();
  const { data, service, branchId, refresh } = useManagerData();
  const paramId = route.params?.id || route.params?.vehicleId;
  const rawPlate = route.params?.plate || route.params?.registrationNumber || '';
  const paramPlate = String(rawPlate).replace(/^position:/i, '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const cleanId = typeof paramId === 'string' ? paramId.replace(/^position:/i, '') : paramId;

  const vehicle =
    (data?.vehicles || []).find(
      (v) =>
        (paramId && (v.id === paramId || v._id === paramId || v.plate === paramId)) ||
        (cleanId && (v.id === cleanId || v._id === cleanId || v.plate === cleanId)) ||
        (paramPlate &&
          (String(v.plate || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase() === paramPlate ||
            String(v.registrationNumber || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase() === paramPlate ||
            String(v.telemetryRegistration || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase() === paramPlate)),
    ) ||
    route.params?.vehicle ||
    null;

  const driver = (data?.drivers || []).find(
    (d) => String(d.id) === String(vehicle?.driverId) || String(d.vehicleId) === String(vehicle?.id),
  );

  const activeTrip = (data?.trips || []).find(
    (t) =>
      (t.vehicleId === vehicle?.id ||
        (vehicle?.plate && (t.vehicleRegistration === vehicle.plate || t.vehiclePlate === vehicle.plate))) &&
      ['in_transit', 'active', 'started'].includes(String(t.status || '').toLowerCase()),
  );

  const [activeCards, setActiveCards] = useState([]);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [papersOpen, setPapersOpen] = useState(false);

  useEffect(() => {
    let active = true;
    if (vehicle?.id || vehicle?.plate) {
      service
        .managerCards(branchId === 'all' ? undefined : branchId)
        .then((res) => {
          if (!active) return;
          const list = Array.isArray(res) ? res : res?.cards || res?.data?.cards || [];
          setActiveCards(
            list.filter(
              (c) =>
                (c.subject?.vehicleId === vehicle?.id || c.subject?.plate === vehicle?.plate) &&
                c.state !== 'HANDLED' &&
                c.state !== 'DISMISSED',
            ),
          );
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [service, branchId, vehicle?.id, vehicle?.plate]);

  const speedVal = Math.round(vehicle?.speedKmph ?? vehicle?.speed ?? 0);
  const isMoving = vehicle?.status === 'moving' || speedVal > 5;

  const callDriverNow = () => {
    const phone = driver?.mobileNumber || driver?.phone;
    if (!phone) {
      Alert.alert('Call Driver', 'No verified phone number linked to this driver.');
      return;
    }
    if (isMoving && speedVal > 10) {
      setSafetyOpen(true);
    } else {
      Linking.openURL(`tel:${phone}`).catch(() => Alert.alert('Error', 'Could not launch dialer.'));
    }
  };

  const todayTimeline = useMemo(() => {
    if (!vehicle) return [];
    const list = [];
    const truckTrips = (data?.trips || []).filter(
      (t) =>
        t.vehicleId === vehicle.id ||
        (vehicle.plate && (t.vehicleRegistration === vehicle.plate || t.vehiclePlate === vehicle.plate)),
    );
    truckTrips.slice(0, 3).forEach((t, idx) => {
      list.push({
        id: `trip-${t.id || idx}`,
        time: formatShortTime(t.startedAt || t.createdAt) || 'Today',
        label: `${t.from || 'Origin'} → ${t.to || 'Destination'} (${t.status || 'Active'})`,
        dotColor: R.green,
      });
    });
    activeCards.slice(0, 2).forEach((c, idx) => {
      list.push({
        id: `card-${c.id || idx}`,
        time: formatShortTime(c.openedAt) || 'Open',
        label: c.fact || 'Attention needed',
        dotColor: R.redInk,
        bold: true,
      });
    });
    return list;
  }, [vehicle, data?.trips, activeCards]);

  return (
    <View style={s.screen}>
      <FlatHeader
        title={vehicle?.plate || 'Vehicle details'}
        onBack={() => navigation.goBack()}
        backgroundColor={R.card}
        borderBottom
      />

      <ScrollView
        contentContainerStyle={[
          s.pageBody,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {!vehicle ? (
          <Unavailable />
        ) : (
          <>
            {/* Open Urgent Card Alert if active */}
            {activeCards.length > 0 ? (
              <Pressable
                onPress={() =>
                  navigation.navigate('Manager action detail', {
                    actionId: activeCards[0].id || activeCards[0]._id,
                  })
                }
                style={s.truckAlertCard}
              >
                <View style={s.truckAlertHead}>
                  <TonePill tone="bad" label="Needs attention" />
                  <AppText variant="small" weight="bold" color={R.blue}>
                    View card →
                  </AppText>
                </View>
                <AppText variant="body" weight="bold" color={R.ink}>
                  {activeCards[0].fact}
                </AppText>
              </Pressable>
            ) : null}

            {/* R07 Expanded Map + Truck Summary Hero Card */}
            <View style={s.truckHeroCard}>
              {vehicle.coordinates ? (
                <View style={s.truckMapBox}>
                  <FleetMap
                    vehicles={[vehicle]}
                    caption={false}
                    style={{ borderRadius: 0 }}
                    mapStyle={{ width: '100%', height: 230 }}
                  />
                  {vehicle.location ? (
                    <View style={s.mapLocationPill}>
                      <Ionicons name="location" size={13} color={R.blue} />
                      <AppText variant="caption" weight="bold" color={R.ink} numberOfLines={1} style={{ flexShrink: 1 }}>
                        {vehicle.location}
                      </AppText>
                    </View>
                  ) : null}
                </View>
              ) : (
                <View style={s.truckMapFallback}>
                  <View
                    style={[
                      s.truckFallbackDot,
                      {
                        backgroundColor: isMoving
                          ? R.green
                          : vehicle.status === 'idling'
                            ? R.amber
                            : vehicle.status === 'stopped'
                              ? '#8B5CF6'
                              : R.subtle,
                      },
                    ]}
                  />
                  <AppText variant="small" weight="semibold" color={R.muted} style={{ marginTop: 8 }}>
                    GPS location unavailable
                  </AppText>
                  {vehicle.location ? (
                    <View style={s.mapLocationPill}>
                      <Ionicons name="location" size={13} color={R.blue} />
                      <AppText variant="caption" weight="bold" color={R.ink} numberOfLines={1} style={{ flexShrink: 1 }}>
                        {vehicle.location}
                      </AppText>
                    </View>
                  ) : null}
                </View>
              )}

              <View style={s.truckHeroBody}>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={s.statusChipRow}>
                    <View
                      style={[
                        s.statusDot8,
                        {
                          backgroundColor: isMoving
                            ? R.green
                            : vehicle.status === 'idling'
                              ? R.amber
                              : vehicle.status === 'stopped'
                                ? '#8B5CF6'
                                : R.subtle,
                        },
                      ]}
                    />
                    <AppText variant="caption" weight="bold" color={R.muted}>
                      {isMoving
                        ? 'Moving'
                        : vehicle.status === 'offline'
                          ? 'Offline'
                          : vehicle.status === 'idling'
                            ? 'Idling'
                            : 'Stopped'}
                    </AppText>
                  </View>
                  <AppText variant="h1" weight="extrabold" color={R.ink} style={s.truckSpeedBig}>
                    {isMoving ? `${speedVal} km/h` : vehicle.status === 'offline' ? 'Offline' : vehicle.status === 'idling' ? 'Idling' : 'Stopped'}
                  </AppText>
                  <AppText variant="small" weight="medium" color={R.muted} numberOfLines={1}>
                    {vehicle.model || vehicle.make || 'Commercial Vehicle'}
                  </AppText>
                </View>

                <View style={s.todayMetricPill}>
                  <AppText variant="caption" weight="semibold" color={R.muted}>
                    Today
                  </AppText>
                  <AppText variant="h3" weight="extrabold" color={R.blueDark}>
                    {vehicle.todayKm != null ? `${Math.round(vehicle.todayKm)} km` : '—'}
                  </AppText>
                </View>
              </View>
            </View>

            {/* On A Trip Progress Card (R07) */}
            {activeTrip ? (
              <Pressable
                onPress={() => navigation.navigate('Manager trip', { id: activeTrip.id })}
                style={s.whiteSectionCard}
              >
                <AppText variant="caption" color={R.muted}>
                  On a trip
                </AppText>
                <AppText variant="body" weight="bold" color={R.ink} style={{ fontSize: 16 }}>
                  {activeTrip.from || 'Origin'} → {activeTrip.to || 'Destination'}
                </AppText>
                <View style={s.progressTrack}>
                  <View style={[s.progressFill, { width: '60%' }]} />
                </View>
                <AppText variant="small" color={R.muted}>
                  {activeTrip.distanceKm != null ? `${activeTrip.distanceKm} km route` : 'Trip active'} · Tap for details
                </AppText>
              </Pressable>
            ) : null}

            {/* Assigned Driver Row (R07) */}
            {driver ? (
              <View style={s.driverLinkCard}>
                <Pressable
                  onPress={() => navigation.navigate('Driver detail', { id: driver.id })}
                  style={s.driverLinkLeft}
                >
                  <View style={s.avatarSmall}>
                    <AppText variant="small" weight="extrabold" color={R.blue}>
                      {getInitials(driver.name)}
                    </AppText>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText variant="body" weight="bold" color={R.ink} numberOfLines={1}>
                      {driver.name}
                    </AppText>
                    <AppText variant="small" color={R.muted} numberOfLines={1}>
                      {isMoving ? `Driving · ${speedVal} km/h` : 'Stopped / Resting'}
                    </AppText>
                  </View>
                </Pressable>
                <Pressable
                  onPress={callDriverNow}
                  accessibilityRole="button"
                  accessibilityLabel={`Call ${driver.name}`}
                  style={s.callCircleBtn}
                >
                  <Ionicons name="call-outline" size={18} color={R.blue} />
                </Pressable>
              </View>
            ) : (
              <Pressable
                onPress={() => navigation.navigate('Truck handover', { vehicleId: vehicle.id })}
                style={s.driverLinkCard}
              >
                <View style={s.driverLinkLeft}>
                  <View style={[s.avatarSmall, { backgroundColor: R.neutralTint }]}>
                    <Ionicons name="person-add-outline" size={18} color={R.muted} />
                  </View>
                  <View>
                    <AppText variant="body" weight="bold" color={R.ink}>
                      No driver assigned
                    </AppText>
                    <AppText variant="small" color={R.muted}>
                      Tap to assign a driver to this truck
                    </AppText>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color={R.muted} />
              </Pressable>
            )}

            <VehicleCrewCard
              navigation={navigation}
              vehicleId={vehicle.id || vehicle._id}
              registrationNumber={vehicle.plate || vehicle.registrationNumber}
            />

            {/* TODAY Timeline Card (R07) */}
            {todayTimeline.length > 0 ? (
              <View style={s.whiteSectionCard}>
                <SectionLabel title="TODAY" style={{ paddingHorizontal: 0, marginBottom: 6 }} />
                <VerticalTimeline items={todayTimeline} />
              </View>
            ) : null}

            {/* 3 Quick Action Tiles: Replay | Fuel | Papers (R07) */}
            <View style={s.quickThreeRow}>
              <Pressable
                onPress={() =>
                  navigation.navigate('Route replay', {
                    vehicleId: vehicle.id,
                    plate: vehicle.plate,
                    vehicle,
                    mode: 'replay',
                    autoPlay: true,
                  })
                }
                style={s.quickThreeTile}
              >
                <Ionicons name="play-circle-outline" size={22} color={R.blue} />
                <AppText variant="small" weight="bold" color={R.ink}>
                  Replay
                </AppText>
              </Pressable>

              <Pressable
                onPress={() =>
                  navigation.navigate('Fuel logs', {
                    vehicleId: vehicle.id,
                    plate: vehicle.plate,
                  })
                }
                style={s.quickThreeTile}
              >
                <Ionicons name="water-outline" size={22} color={R.blue} />
                <AppText variant="small" weight="bold" color={R.ink}>
                  Fuel
                </AppText>
              </Pressable>

              <Pressable
                onPress={() => setPapersOpen(true)}
                style={s.quickThreeTile}
              >
                <Ionicons name="document-text-outline" size={22} color={R.blue} />
                <AppText variant="small" weight="bold" color={R.ink}>
                  Papers
                </AppText>
              </Pressable>
            </View>

            <Pressable
              onPress={() => navigation.navigate('Truck handover', { vehicleId: vehicle.id })}
              accessibilityRole="button"
              style={({ pressed }) => [
                driver ? s.detailSecondaryBtn : s.detailPrimaryBtn,
                pressed && { opacity: 0.88 },
              ]}
            >
              <Ionicons
                name={driver ? 'swap-horizontal-outline' : 'person-add-outline'}
                size={18}
                color={driver ? R.blue : '#FFFFFF'}
              />
              <AppText
                variant="body"
                weight="bold"
                color={driver ? R.blue : '#FFFFFF'}
              >
                {driver ? 'Change Driver' : 'Assign Driver'}
              </AppText>
            </Pressable>
          </>
        )}
      </ScrollView>

      <TruckPapersBottomSheet
        visible={papersOpen}
        vehicle={vehicle}
        service={service}
        branchId={branchId}
        token={token}
        onClose={() => setPapersOpen(false)}
        onUpdated={() => refresh?.()}
      />

      <DrivingSafetySheet
        visible={safetyOpen}
        driverName={driver?.name || 'Driver'}
        speedKmph={speedVal}
        onCallAnyway={() => {
          setSafetyOpen(false);
          const phone = driver?.mobileNumber || driver?.phone;
          if (phone) Linking.openURL(`tel:${phone}`).catch(() => {});
        }}
        onClose={() => setSafetyOpen(false)}
      />
    </View>
  );
}

export function Drivers({ navigation, route }) {
  const { t } = useLanguage();
  const { data, loading } = useManagerData();
  const duty = route.name === 'Duty board';
  const [filter, setFilter] = useState('All');
  const availableStates = [
    ...new Set((data?.drivers || []).map((driver) => driver.state).filter((state) => state && state !== 'Unavailable')),
  ];
  const filters = ['All', ...availableStates, 'Unlinked'];
  const drivers =
    data?.drivers.filter(
      (d) =>
        filter === 'All' ||
        (filter === 'Unlinked' ? !d.vehicleId : d.state === filter),
    ) || [];

  return (
    <ManagerPage
      navigation={navigation}
      title={duty ? 'Duty board' : 'Your drivers'}
      subtitle={duty ? roleText(t, 'managerDutySubtitle', 'Driver and truck assignments in this branch.') : 'People behind every kilometre.'}
    >
      <PillFilterRow options={filters} value={filter} onChange={setFilter} />
      {drivers.map((driver) => (
        <Pressable
          key={driver.id}
          accessibilityRole="button"
          accessibilityLabel={`Open ${driver.name}`}
          onPress={() => navigation.navigate('Driver detail', { id: driver.id })}
        >
          <DriverRow driver={driver} />
          {duty && Number.isFinite(driver.drivingMinutes) ? (
            <AppText variant="caption" color={R.muted} style={{ marginTop: 4, marginLeft: 12 }}>
              {Math.floor(driver.drivingMinutes / 60)}h {driver.drivingMinutes % 60}m driving
            </AppText>
          ) : null}
        </Pressable>
      ))}
      {loading && !data ? (
        <CardListSkeleton count={4} />
      ) : !drivers.length && !data?.errors?.drivers ? (
        !loading && data && !(data?.drivers || []).length ? (
          <OnboardingEmptyCard
            navigation={navigation}
            missingTrucks={!(data?.vehicles || []).length}
            missingDrivers
          />
        ) : (
          <Empty />
        )
      ) : null}
      <Button
        label="Hand over a truck"
        variant="secondary"
        onPress={() => navigation.navigate('Truck handover')}
      />
    </ManagerPage>
  );
}

/**
 * R08: Driver (DriverDetail)
 */
export function DriverDetail({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { token } = useAuth();
  const { data, service, branchId } = useManagerData();
  const driver = (data?.drivers || []).find(
    (d) => String(d.id) === String(route.params?.id) || String(d._id) === String(route.params?.id),
  );
  const vehicle = (data?.vehicles || []).find((v) => String(v.id) === String(driver?.vehicleId));
  const speedVal = Math.round(vehicle?.speedKmph ?? vehicle?.speed ?? 0);
  const isMoving = vehicle?.status === 'moving' || speedVal > 5;
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [perfData, setPerfData] = useState(null);

  const driverId = driver?.id || driver?._id || route.params?.id;

  useEffect(() => {
    let active = true;
    if (!service?.driverPerformance || !driverId) return () => { active = false; };
    const to = new Date();
    const from = new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
    service
      .driverPerformance(
        driverId,
        { from: from.toISOString(), to: to.toISOString() },
        branchId === 'all' ? undefined : branchId,
      )
      .then((res) => {
        if (active) setPerfData(res);
      })
      .catch(() => {
        if (active) setPerfData(null);
      });
    return () => {
      active = false;
    };
  }, [service, driverId, branchId]);

  const drivingScoreRaw =
    perfData?.dna?.drivingScore?.status === 'insufficient_data'
      ? null
      : perfData?.dna?.drivingScore?.value ??
        perfData?.drivingScore?.value ??
        (typeof perfData?.drivingScore === 'number' ? perfData.drivingScore : null);
  const fallbackRating = typeof driver?.rating === 'number' ? driver.rating : null;
  const ratingValue = drivingScoreRaw != null ? drivingScoreRaw : fallbackRating;
  const ratingMax = drivingScoreRaw != null ? 100 : 5;

  const usedMins = Number.isFinite(driver?.drivingMinutes)
    ? driver.drivingMinutes
    : Number.isFinite(driver?.drivingMinutesToday)
      ? driver.drivingMinutesToday
      : null;
  const limitMins = Number.isFinite(driver?.limitMinutes) ? driver.limitMinutes : 600;
  const remainingMins = usedMins != null ? Math.max(0, limitMins - usedMins) : null;
  const usedPct = usedMins != null && limitMins > 0 ? Math.min(100, Math.round((usedMins / limitMins) * 100)) : 0;

  const activeTrip = (data?.trips || []).find(
    (t) =>
      (String(t.driverId) === String(driver?.id) || (vehicle?.id && String(t.vehicleId) === String(vehicle.id))) &&
      ['in_transit', 'active', 'started'].includes(String(t.status || '').toLowerCase()),
  );

  const driverTripsCount = (data?.trips || []).filter(
    (t) => String(t.driverId) === String(driver?.id) || (vehicle?.id && String(t.vehicleId) === String(vehicle.id)),
  ).length;
  const driverKm = (data?.trips || [])
    .filter((t) => String(t.driverId) === String(driver?.id) || (vehicle?.id && String(t.vehicleId) === String(vehicle.id)))
    .reduce((sum, t) => sum + (Number(t.distanceKm) || 0), 0);

  const callDriver = () => {
    const phone = driver?.mobileNumber || driver?.phone;
    if (!phone) {
      Alert.alert('Call Driver', 'No phone number available for this driver.');
      return;
    }
    if (isMoving && speedVal > 10) {
      setSafetyOpen(true);
    } else {
      Linking.openURL(`tel:${phone}`).catch(() => Alert.alert('Error', 'Could not open dialer.'));
    }
  };

  return (
    <View style={s.screen}>
      <FlatHeader
        title="Driver"
        onBack={() => navigation.goBack()}
        backgroundColor={R.card}
        borderBottom
      />

      <ScrollView
        contentContainerStyle={[
          s.pageBody,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {!driver ? (
          <Unavailable />
        ) : (
          <>
            {/* Identity Header Card with Rating Star */}
            <View style={s.driverHeroCard}>
              <View style={[s.avatarLarge, !vehicle && { backgroundColor: R.neutralTint }]}>
                <AppText variant="h2" weight="extrabold" color={vehicle ? R.blue : R.muted}>
                  {getInitials(driver.name)}
                </AppText>
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                <View style={s.driverNameRatingRow}>
                  <AppText
                    variant="h3"
                    weight="extrabold"
                    color={R.ink}
                    style={{ fontSize: 18, flex: 1 }}
                    numberOfLines={1}
                  >
                    {driver.name}
                  </AppText>
                  <PartialStarRating score={ratingValue} maxScore={ratingMax} size={15} />
                </View>

                <View style={s.driverSubMetaRow}>
                  <TonePill
                    tone={vehicle ? 'blue' : 'neutral'}
                    label={
                      isMoving
                        ? `Driving · ${speedVal} km/h`
                        : vehicle
                          ? `Assigned · ${vehicle.plate}`
                          : 'No truck assigned'
                    }
                  />
                  {driver.mobileNumber || driver.phone ? (
                    <AppText variant="caption" weight="semibold" color={R.muted} numberOfLines={1}>
                      {driver.mobileNumber || driver.phone}
                    </AppText>
                  ) : null}
                </View>
              </View>
            </View>

            {/* Driven Today Progress Card (R08) */}
            <View style={s.whiteSectionCard}>
              <View style={s.spreadRow}>
                <AppText variant="small" color={R.muted}>
                  Driven today
                </AppText>
                <AppText variant="small" weight="bold" color={R.blue}>
                  {remainingMins != null ? `${formatShortDuration(remainingMins)} left` : driver.state || 'Normal hours'}
                </AppText>
              </View>
              <View style={s.hoursRow}>
                <AppText variant="h1" weight="extrabold" color={R.ink} style={{ fontSize: 28 }}>
                  {usedMins != null ? formatShortDuration(usedMins) : '0 m'}
                </AppText>
                <AppText variant="body" color={R.muted}>
                  {` of ${formatShortDuration(limitMins)}`}
                </AppText>
              </View>
              <View style={s.progressTrack}>
                <View style={[s.progressFill, { width: `${usedPct}%` }]} />
              </View>
            </View>

            {/* Grouped Links: Truck & Khata */}
            <View style={s.groupedListCard}>
              <Pressable
                onPress={() =>
                  vehicle
                    ? navigation.navigate('Vehicle detail', { id: vehicle.id })
                    : navigation.navigate('Truck handover', { driverId: driver.id })
                }
                style={s.groupedLinkRow}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="body" weight="extrabold" color={R.ink}>
                    {vehicle ? vehicle.plate : 'No truck assigned'}
                  </AppText>
                  <AppText variant="small" color={R.muted} numberOfLines={1}>
                    {activeTrip
                      ? `${activeTrip.from} → ${activeTrip.to}`
                      : vehicle?.location || 'Tap to assign a truck'}
                  </AppText>
                </View>
                <Ionicons name="chevron-forward" size={18} color={R.muted} />
              </Pressable>

              <Pressable
                onPress={() => navigation.navigate('Khata ledger', { driverId: driver.id })}
                style={[s.groupedLinkRow, s.rowTopBorder]}
              >
                <AppText variant="body" weight="semibold" color={R.ink} style={{ flex: 1 }}>
                  Khata
                </AppText>
                <AppText variant="small" weight="bold" color={R.blue} style={{ marginRight: 4 }}>
                  View balance
                </AppText>
                <Ionicons name="chevron-forward" size={18} color={R.muted} />
              </Pressable>
            </View>

            {/* 3 KPI Stat Cards (R08) */}
            <View style={s.kpiThreeRow}>
              <View style={s.kpiMiniCard}>
                <AppText variant="caption" color={R.muted}>
                  Trips
                </AppText>
                <AppText variant="body" weight="extrabold" color={R.ink}>
                  {driverTripsCount}
                </AppText>
              </View>
              <View style={s.kpiMiniCard}>
                <AppText variant="caption" color={R.muted}>
                  Distance
                </AppText>
                <AppText variant="body" weight="extrabold" color={R.ink}>
                  {Math.round(driverKm).toLocaleString('en-IN')} km
                </AppText>
              </View>
              <View style={s.kpiMiniCard}>
                <AppText variant="caption" color={R.muted}>
                  Licence
                </AppText>
                <AppText variant="body" weight="extrabold" color={R.ink} numberOfLines={1}>
                  {driver.licenseExpiry
                    ? formatShortDate(driver.licenseExpiry)
                    : driver.licenseNumber || 'On file'}
                </AppText>
              </View>
            </View>

            {/* Primary Call + Assign / Change Truck Buttons */}
            <View style={s.driverActionsRow}>
              <Pressable
                onPress={callDriver}
                disabled={!driver.mobileNumber && !driver.phone}
                accessibilityRole="button"
                style={({ pressed }) => [
                  s.detailPrimaryBtn,
                  { flex: 1 },
                  !driver.mobileNumber && !driver.phone && { opacity: 0.45 },
                  pressed && { opacity: 0.88 },
                ]}
              >
                <Ionicons name="call-outline" size={18} color="#FFFFFF" />
                <AppText variant="body" weight="bold" color="#FFFFFF">
                  Call Driver
                </AppText>
              </Pressable>

              <Pressable
                onPress={() => navigation.navigate('Truck handover', { driverId: driver.id })}
                accessibilityRole="button"
                style={({ pressed }) => [
                  s.detailSecondaryBtn,
                  { flex: 1 },
                  pressed && { opacity: 0.88 },
                ]}
              >
                <Ionicons
                  name={vehicle ? 'swap-horizontal-outline' : 'add-circle-outline'}
                  size={18}
                  color={R.blue}
                />
                <AppText variant="body" weight="bold" color={R.blue} numberOfLines={1}>
                  {vehicle ? 'Change Truck' : 'Assign Truck'}
                </AppText>
              </Pressable>
            </View>

            {isMoving ? (
              <AppText variant="small" color={R.muted} center>
                Driver is moving — call only if urgent.
              </AppText>
            ) : null}

            {/* Driver Documents (View + Upload) */}
            <View style={s.whiteSectionCard}>
              <EntityDocumentsSection
                entityType="USER"
                entityId={driver.id || driver._id}
                entityLabel={driver.name}
                service={service}
                branchId={branchId}
                token={token}
                title="Driver Documents"
              />
            </View>
          </>
        )}
      </ScrollView>

      <DrivingSafetySheet
        visible={safetyOpen}
        driverName={driver?.name}
        speedKmph={speedVal}
        onCallAnyway={() => {
          setSafetyOpen(false);
          const phone = driver?.mobileNumber || driver?.phone;
          if (phone) Linking.openURL(`tel:${phone}`).catch(() => {});
        }}
        onClose={() => setSafetyOpen(false)}
      />
    </View>
  );
}

export function Handover({ navigation }) {
  return (
    <ManagerPage navigation={navigation} title="Truck handover">
      <Card>
        <AppText muted>
          Open Truck handover from Drivers to link a driver and truck.
        </AppText>
      </Card>
    </ManagerPage>
  );
}

export { default as Alerts } from './FleetAlertsScreen';

export function AlertDetail({ navigation, route }) {
  const { data, mutate, branchId } = useManagerData();
  const initial =
    route.params?.alert && route.params.branchId === branchId
      ? route.params.alert
      : data?.alerts.find((item) => item.id === route.params?.id);
  const [acknowledged, setAcknowledged] = useState(false);
  const alert = initial ? { ...initial, acknowledged: initial.acknowledged || acknowledged } : null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const vehicle = data?.vehicles.find(
    (item) =>
      item.plate === alert?.vehicleNumber || item.telemetryRegistration === alert?.vehicleNumber,
  );

  async function acknowledge() {
    setBusy(true);
    setError('');
    try {
      await mutate((service, bId) => service.acknowledgeAlert(alert.id, { branchId: bId }));
      setAcknowledged(true);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ManagerPage navigation={navigation} title="Alert details">
      {alert ? (
        <>
          <AlertRow alert={alert} />
          {vehicle ? (
            <MenuRow
              title="Related truck"
              detail={vehicle.plate}
              icon="bus-outline"
              onPress={() => navigation.navigate('Vehicle detail', { id: vehicle.id })}
            />
          ) : null}
          {error ? <AppText color={R.redInk}>{error}</AppText> : null}
          <Button
            label={alert.acknowledged ? 'Seen / Acknowledged' : 'Mark as seen'}
            loading={busy}
            disabled={alert.acknowledged}
            onPress={acknowledge}
            style={!alert.acknowledged && { backgroundColor: R.blue }}
          />
        </>
      ) : (
        <Unavailable />
      )}
    </ManagerPage>
  );
}

export function Reviews({ navigation, route }) {
  const { data } = useManagerData();
  const isFuel = route.name === 'Fuel review';
  const [filter, setFilter] = useState('Pending');
  const resources = isFuel ? ['fuel'] : ['issues', 'bills'];
  return (
    <ManagerPage
      navigation={navigation}
      title={isFuel ? 'Fuel slip review' : 'Maintenance & issues'}
      subtitle="Review evidence. Record a clear decision."
    >
      <PillFilterRow options={['Pending', 'All']} value={filter} onChange={setFilter} />
      {resources.map((resource) => {
        const rows =
          data?.[resource].filter(
            (item) =>
              filter === 'All' ||
              (resource === 'issues' ? item.status !== 'Resolved' : item.status === 'Pending review'),
          ) || [];
        return (
          <View key={resource} style={s.groupGap}>
            {!isFuel ? (
              <SectionHeading title={resource === 'issues' ? 'Vehicle issues' : 'Workshop bills'} />
            ) : null}
            {rows.map((item) => (
              <MenuRow
                key={item.id}
                title={item.title || item.station}
                detail={`${item.amountInr ? `${money(item.amountInr)} · ` : ''}${item.status}`}
                icon={resource === 'fuel' ? 'water-outline' : resource === 'issues' ? 'construct-outline' : 'receipt-outline'}
                onPress={() => navigation.navigate('Review detail', { resource, id: item.id })}
              />
            ))}
            {!rows.length ? (
              <Empty title={isFuel ? 'No fuel slips in this view' : 'No records in this view'} />
            ) : null}
          </View>
        );
      })}
    </ManagerPage>
  );
}

export function ReviewDetail({ navigation }) {
  return (
    <ManagerPage navigation={navigation} title="Review details">
      <Empty title="Review details" detail="Open the Approvals deck to decide on this item." />
    </ManagerPage>
  );
}

export function Documents({ navigation }) {
  const { data } = useManagerData();
  return (
    <ManagerPage navigation={navigation} title="Fleet documents" subtitle="Keep every paper valid.">
      {(data?.documents || []).map((doc) => (
        <MenuRow
          key={doc.id}
          title={doc.title}
          detail={`${doc.status} · ${formatShortDate(doc.expiresAt)}`}
          icon="document-text-outline"
          onPress={() => navigation.navigate('Manager document', { id: doc.id })}
        />
      ))}
      {!data?.documents?.length ? <Empty /> : null}
    </ManagerPage>
  );
}

export function DocumentDetail({ navigation, route }) {
  const { data } = useManagerData();
  const doc = data?.documents.find((item) => item.id === route.params?.id);
  return (
    <ManagerPage navigation={navigation} title="Document details">
      {doc ? (
        <Card style={{ alignItems: 'center', gap: 10 }}>
          <Ionicons name="document-text-outline" size={44} color={R.blue} />
          <AppText variant="h2" center>
            {doc.title}
          </AppText>
          <AppText>
            {doc.status} · Expires {formatShortDate(doc.expiresAt)}
          </AppText>
        </Card>
      ) : (
        <Unavailable />
      )}
    </ManagerPage>
  );
}

export function Trips({ navigation, route }) {
  if (route.name === 'Manager trip') return <HistoricalTripScreen navigation={navigation} route={route} />;
  return <FleetTripList navigation={navigation} />;
}

function FleetTripList({ navigation }) {
  const { data } = useManagerData();
  const trips = data?.trips || [];
  return (
    <ManagerPage navigation={navigation} title="Fleet trips" subtitle="GPS-detected journeys.">
      {trips.map((trip) => (
        <MenuRow
          key={trip.id}
          title={`${trip.from} → ${trip.to}`}
          detail={`${trip.distanceKm ?? 'Unknown'} km · ${trip.status}`}
          icon="navigate-outline"
          onPress={() => navigation.navigate('Manager trip', { id: trip.id })}
        />
      ))}
      {!trips.length && !data?.errors?.trips ? <Unavailable /> : null}
    </ManagerPage>
  );
}

/**
 * R05: More (Shared design for BOTH Manager and Owner!)
 */
export function More({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { language } = useLanguage();
  const {
    data,
    branches,
    branchId,
    setBranchId,
    selectBranch,
    canSwitchBranch,
  } = useManagerData();
  const [branchSheetOpen, setBranchSheetOpen] = useState(false);
  const isOwner = String(user?.role || '').toUpperCase() === 'OWNER';

  const displayName =
    user?.name || [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Fleet Account';
  const branchLabel =
    branches.find((b) => String(b.id) === String(branchId))?.name ||
    (branchId === 'all' ? 'All branches' : 'Main office');
  const roleTitle = isOwner ? 'Owner' : 'Branch manager';
  const currentLangLabel = language === 'hi' ? 'हिन्दी' : language === 'bn' ? 'বাংলা' : 'English';
  const appVersion = APP_VERSION || '2.0.0';

  const activeTrips = (data?.trips || []).filter((t) =>
    ['in_transit', 'active', 'started', 'open'].includes(String(t.status || '').toLowerCase()),
  ).length;
  const pendingApprovals = data?.summary?.pendingReviews || 0;
  const flaggedFuel = (data?.fuel || []).filter((f) =>
    String(f.status || '').toUpperCase().includes('FLAG') || f.status === 'Pending review',
  ).length;
  const papersToFix = (data?.vehicles || []).filter(
    (v) => Array.isArray(v.missingDocTypes) && v.missingDocTypes.length > 0,
  ).length;
  const peopleCount = (data?.drivers || []).length;

  const workRows = [
    {
      label: "Today's report",
      subtitle: 'Daily cash, fuel & trips',
      icon: 'bar-chart-outline',
      meta: '',
      route: 'Owner report',
      params: { date: istDay() },
    },
    {
      label: 'Trips',
      subtitle: 'Running & completed trips',
      icon: 'navigate-outline',
      meta: activeTrips > 0 ? `${activeTrips} on road` : '',
      route: 'Fleet trips',
    },
    {
      label: 'Approvals',
      subtitle: 'Check & pass driver bills',
      icon: 'checkmark-done-outline',
      meta: pendingApprovals > 0 ? `${pendingApprovals} waiting` : '',
      hot: pendingApprovals > 0,
      route: 'Manager approvals',
    },
    {
      label: 'Fuel',
      subtitle: 'Diesel bills & pump entries',
      icon: 'flame-outline',
      meta: flaggedFuel > 0 ? `${flaggedFuel} to check` : '',
      hot: flaggedFuel > 0,
      route: 'Fuel logs',
    },
    {
      label: 'AdBlue / DEF',
      subtitle: 'DEF stock & fills',
      icon: 'water-outline',
      meta: '',
      route: 'AdBlue / DEF',
    },
    {
      label: 'Papers',
      subtitle: 'RC, insurance, PUC & permit',
      icon: 'document-text-outline',
      meta: papersToFix > 0 ? `${papersToFix} to fix` : '',
      hot: papersToFix > 0,
      route: 'Fleet documents',
    },
    {
      label: 'Service & repairs',
      subtitle: 'Servicing & repair bills',
      icon: 'construct-outline',
      meta: '',
      route: 'Maintenance',
    },
    {
      label: 'Khata ledger',
      subtitle: 'Driver advance & settlement',
      icon: 'wallet-outline',
      meta: '',
      route: 'Khata ledger',
    },
    ...(isOwner
      ? [
          {
            label: 'Branch overview',
            subtitle: 'See branch-wise fleet',
            icon: 'business-outline',
            meta: '',
            route: 'Branch overview',
          },
          {
            label: 'Trends & comparison',
            subtitle: 'Today vs usual days',
            icon: 'trending-up-outline',
            meta: '',
            route: 'Owner trends',
          },
        ]
      : []),
  ];

  const peopleRows = [
    {
      label: 'Team',
      subtitle: 'Add & manage drivers or staff',
      icon: 'people-outline',
      meta: peopleCount > 0 ? `${peopleCount} drivers` : '',
      route: 'Team & access',
    },
    {
      label: 'Fleet',
      subtitle: 'View all trucks & status',
      icon: 'bus-outline',
      meta: data?.vehicles?.length ? `${data.vehicles.length} trucks` : '',
      route: 'Fleet',
    },
    {
      label: 'Crew & driving',
      subtitle: 'Driver driving time & co-driver',
      icon: 'swap-horizontal-outline',
      meta: '',
      route: 'Crew & driving',
    },
    {
      label: 'Language & voice',
      subtitle: 'Hindi, Bengali, English & voice',
      icon: 'language-outline',
      meta: currentLangLabel,
      route: 'Experience settings',
    },
  ];

  const renderMoreRow = (row, idx) => (
    <Pressable
      key={row.label}
      onPress={() => navigation.navigate(row.route, row.params)}
      style={({ pressed }) => [
        s.moreRow,
        idx > 0 && s.rowTopBorder,
        pressed && { backgroundColor: '#F8FAFC' },
      ]}
    >
      <View style={s.moreRowIconBox}>
        <Ionicons name={row.icon || 'ellipse-outline'} size={22} color={R.blue} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="body" weight="bold" color={R.ink} numberOfLines={1}>
          {row.label}
        </AppText>
        {row.subtitle ? (
          <AppText variant="caption" color={R.muted} numberOfLines={1}>
            {row.subtitle}
          </AppText>
        ) : null}
      </View>
      {row.meta ? (
        <View style={[s.moreMetaPill, row.hot && s.moreMetaPillHot]}>
          <AppText
            variant="caption"
            weight="bold"
            color={row.hot ? R.amberInk : R.muted}
            numberOfLines={1}
          >
            {row.meta}
          </AppText>
        </View>
      ) : null}
      <Ionicons name="chevron-forward" size={16} color={R.muted} />
    </Pressable>
  );

  return (
    <View style={s.screen}>
      <StatusBar style="dark" />
      <AppTopBar
        branchName={branchLabel}
        canSwitchBranch={canSwitchBranch}
        onPressBranch={() => setBranchSheetOpen(true)}
      />
      <ScrollView
        contentContainerStyle={[
          s.moreBody,
          {
            paddingTop: 12,
            paddingBottom: TAB_BAR_CLEARANCE + insets.bottom + 16,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          onPress={() => navigation.navigate(isOwner ? 'Owner settings' : 'Manager settings')}
          accessibilityRole="button"
          style={({ pressed }) => [s.moreProfileCard, pressed && { opacity: 0.9 }]}
        >
          <View style={s.moreAvatar}>
            <AppText variant="body" weight="extrabold" color={R.blue}>
              {getInitials(displayName)}
            </AppText>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="body" weight="extrabold" color={R.ink} numberOfLines={1} style={{ fontSize: 16 }}>
              {displayName}
            </AppText>
            <AppText variant="small" color={R.muted} numberOfLines={1}>
              {roleTitle} · {branchLabel}
            </AppText>
            <AppText variant="caption" weight="bold" color={R.blue} style={{ marginTop: 2 }}>
              Account, alerts & settings
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={18} color={R.muted} />
        </Pressable>

        <View style={s.groupGap}>
          <SectionLabel title="Daily work" />
          <View style={s.moreGroupCard}>
            {workRows.map(renderMoreRow)}
          </View>
        </View>

        <View style={s.groupGap}>
          <SectionLabel title="People & app" />
          <View style={s.moreGroupCard}>
            {peopleRows.map(renderMoreRow)}
          </View>
        </View>

        {/* Customer Care Support Card — right above Highway Sahayak logo */}
        <View style={s.moreSupportCard}>
          <View style={s.moreSupportTop}>
            <SupportCaricature size={68} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <View style={s.supportTagPill}>
                <AppText variant="caption" weight="extrabold" color={R.blue}>
                  HELP & SUPPORT
                </AppText>
              </View>
              <AppText variant="h3" weight="extrabold" color={R.ink}>
                Need help? Talk to us
              </AppText>
            </View>
          </View>
          <View style={s.moreSupportActions}>
            {SUPPORT_CONTACTS.map((contact) => (
              <Pressable
                key={contact.phone}
                onPress={() => callSupportContact(contact)}
                accessibilityRole="button"
                accessibilityLabel={`Call ${contact.name} at ${contact.displayPhone}`}
                style={({ pressed }) => [s.supportCallPrimaryBtn, pressed && { opacity: 0.9 }]}
              >
                <Ionicons name="call" size={16} color="#FFFFFF" />
                <View style={{ flexShrink: 1 }}>
                  <AppText variant="small" weight="bold" color="#FFFFFF">{contact.name}</AppText>
                  <AppText variant="caption" color="#FFFFFF">{contact.displayPhone}</AppText>
                </View>
              </Pressable>
            ))}
          </View>
          <View style={s.moreSupportActions}>
            {SUPPORT_CONTACTS.map((contact) => (
              <Pressable
                key={contact.phone}
                onPress={() => messageSupportContact(contact)}
                accessibilityRole="button"
                accessibilityLabel={`WhatsApp ${contact.name}`}
                style={({ pressed }) => [s.supportWhatsappBtn, pressed && { opacity: 0.9 }]}
              >
                <Ionicons name="logo-whatsapp" size={17} color="#047857" />
                <View style={{ flexShrink: 1 }}>
                  <AppText variant="small" weight="bold" color="#047857">WhatsApp</AppText>
                  <AppText variant="caption" color="#047857">{contact.name}</AppText>
                </View>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Brand Footer (R05) */}
        <View style={s.moreFooter}>
          <View style={s.footerBrandRow}>
            <View style={s.footerTruckBadge}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M3 16V7h11v9" />
                <Path d="M14 10h4l3 3v3h-7" />
                <Rect x="6" y="16" width="2" height="2" rx="1" />
                <Rect x="16" y="16" width="2" height="2" rx="1" />
              </Svg>
            </View>
            <AppText variant="body" weight="extrabold" color={R.blue} style={{ fontSize: 17 }}>
              Highway Sahayak
            </AppText>
          </View>
          <AppText variant="caption" color={R.muted}>
            Version {appVersion}
          </AppText>
          <View style={s.footerMadeWithRow}>
            <AppText variant="caption" color={R.muted}>
              Made with{' '}
            </AppText>
            <Ionicons name="heart" size={13} color={R.red} />
            <AppText variant="caption" color={R.muted}>
              {' '}by GNB team
            </AppText>
          </View>
        </View>
      </ScrollView>

      <BranchPickerSheet
        visible={canSwitchBranch && branchSheetOpen}
        branches={branches}
        selectedBranchId={branchId}
        onSelect={(id) => (setBranchId || selectBranch)?.(id)}
        onClose={() => setBranchSheetOpen(false)}
      />
    </View>
  );
}

/**
 * R26: Settings
 */
export function Settings({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user, logout, enableNotifications, disableNotifications } = useAuth();
  const { language } = useLanguage();
  const { branchId, branches, canSwitchBranch, setBranchId, selectBranch } = useManagerData();

  const isOwner = String(user?.role || '').toUpperCase() === 'OWNER';
  const currentLangLabel = language === 'hi' ? 'हिन्दी' : language === 'bn' ? 'বাংলা' : 'English';
  const branchName =
    branches.find((b) => String(b.id) === String(branchId))?.name ||
    (branchId === 'all' ? 'All branches' : 'Assigned branch');
  const displayName =
    user?.name || [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Fleet Account';
  const appVersion = APP_VERSION || '2.0.0';

  const [prefs, setPrefs] = useState({ urgent: true, bills: true, report: false });
  const [loggingOut, setLoggingOut] = useState(false);
  const [branchPickerOpen, setBranchPickerOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    AsyncStorage.getItem('hs_settings_notify_prefs')
      .then((val) => {
        if (val) {
          const parsed = JSON.parse(val);
          if (parsed && typeof parsed === 'object') setPrefs((p) => ({ ...p, ...parsed }));
        }
      })
      .catch(() => {});
  }, []);

  const togglePref = async (key) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    AsyncStorage.setItem('hs_settings_notify_prefs', JSON.stringify(next)).catch(() => {});
    if (Platform.OS !== 'web') {
      try {
        if (next.urgent || next.bills || next.report) {
          await enableNotifications?.();
        } else {
          await disableNotifications?.();
        }
      } catch {
        /* permission feedback handled on device */
      }
    }
  };

  const handleLogout = () => {
    Alert.alert('Log out', 'Are you sure you want to log out of your account on this device?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          setLoggingOut(true);
          try {
            await logout();
          } catch (err) {
            setError(err.message || 'Failed to sign out');
          } finally {
            setLoggingOut(false);
          }
        },
      },
    ]);
  };

  return (
    <View style={s.screen}>
      <FlatHeader
        title="Settings"
        onBack={() => navigation.goBack()}
        backgroundColor={R.card}
        borderBottom
      />
      <ScrollView
        contentContainerStyle={[
          s.pageBody,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Header Card */}
        <View style={s.settingsProfileCard}>
          <View style={s.settingsAvatar}>
            <AppText variant="body" weight="extrabold" color="#FFFFFF" style={{ fontSize: 17 }}>
              {getInitials(displayName)}
            </AppText>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="body" weight="bold" color={R.ink} style={{ fontSize: 17 }} numberOfLines={1}>
              {displayName}
            </AppText>
            <AppText variant="small" color={R.muted} numberOfLines={1}>
              {isOwner ? 'Owner' : 'Manager'} · {branchName}
            </AppText>
            <AppText variant="caption" color={R.muted} numberOfLines={1}>
              {user?.email || user?.phone || user?.mobileNumber || 'Active session'}
            </AppText>
          </View>
        </View>

        {/* TELL ME ABOUT Notification Toggles */}
        <View style={s.groupGap}>
          <SectionLabel title="TELL ME ABOUT" />
          <View style={s.groupedListCard}>
            {[
              { key: 'urgent', title: 'Urgent stops and speeding', desc: 'Instant push alerts on this phone' },
              { key: 'bills', title: 'Bills waiting for approval', desc: 'Remind when bills wait over 4 hours' },
              { key: 'report', title: "Today's report summary", desc: 'Evening digest at 8:30 pm' },
            ].map((row, idx) => (
              <View key={row.key} style={[s.switchRow, idx > 0 && s.rowTopBorder]}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <AppText variant="body" weight="semibold" color={R.ink}>
                    {row.title}
                  </AppText>
                  <AppText variant="caption" color={R.muted}>
                    {row.desc}
                  </AppText>
                </View>
                <Switch
                  value={prefs[row.key]}
                  onValueChange={() => togglePref(row.key)}
                  trackColor={{ false: '#C9CFDD', true: R.blue }}
                  thumbColor="#FFFFFF"
                />
              </View>
            ))}
          </View>
        </View>

        {/* Preferences & Support Card */}
        <View style={s.groupedListCard}>
          <Pressable
            onPress={() => navigation.navigate('Experience settings')}
            style={s.moreRow}
          >
            <AppText variant="body" weight="semibold" color={R.ink} style={{ flex: 1 }}>
              Language & voice
            </AppText>
            <AppText variant="small" color={R.muted}>
              {currentLangLabel}
            </AppText>
            <Ionicons name="chevron-forward" size={16} color={R.muted} />
          </Pressable>

          {SUPPORT_CONTACTS.map((contact) => (
            <View key={contact.phone} style={[s.supportInlineRow, s.rowTopBorder]}>
              <View style={{ flex: 1 }}>
                <AppText variant="body" weight="semibold" color={R.ink}>{contact.name}</AppText>
                <AppText variant="caption" color={R.muted}>{contact.displayPhone}</AppText>
              </View>
              <Pressable onPress={() => callSupportContact(contact)} accessibilityRole="button" accessibilityLabel={`Call ${contact.name}`} style={s.supportPillBtn}>
                <AppText variant="small" weight="bold" color={R.blue}>Call</AppText>
              </Pressable>
              <Pressable onPress={() => messageSupportContact(contact)} accessibilityRole="button" accessibilityLabel={`WhatsApp ${contact.name}`} style={s.supportPillBtn}>
                <AppText variant="small" weight="bold" color={R.blue}>WhatsApp</AppText>
              </Pressable>
            </View>
          ))}

          <View style={[s.moreRow, s.rowTopBorder]}>
            <AppText variant="body" weight="semibold" color={R.ink} style={{ flex: 1 }}>
              App version
            </AppText>
            <AppText variant="small" color={R.muted}>
              v{appVersion}
            </AppText>
          </View>
        </View>

        {/* Security & Branch Card */}
        <View style={s.groupedListCard}>
          <Pressable
            onPress={() =>
              Alert.alert(
                'Change password',
                isOwner
                  ? 'Manage user credentials directly in Team & access.'
                  : 'Ask your owner to reset your password from their Team screen.',
              )
            }
            style={s.moreRow}
          >
            <AppText variant="body" weight="semibold" color={R.ink} style={{ flex: 1 }}>
              Change password
            </AppText>
            <Ionicons name="chevron-forward" size={16} color={R.muted} />
          </Pressable>

          <Pressable
            disabled={!canSwitchBranch}
            onPress={() => canSwitchBranch && setBranchPickerOpen(true)}
            style={[s.moreRow, s.rowTopBorder]}
          >
            <AppText variant="body" weight="semibold" color={R.ink} style={{ flex: 1 }}>
              Branch
            </AppText>
            <AppText variant="small" color={R.muted}>
              {canSwitchBranch ? branchName : `${branchName} · set by owner`}
            </AppText>
            {canSwitchBranch ? <Ionicons name="chevron-forward" size={16} color={R.muted} /> : null}
          </Pressable>
        </View>

        {error ? <AppText variant="small" color={R.redInk}>{error}</AppText> : null}

        <Pressable
          onPress={handleLogout}
          disabled={loggingOut}
          accessibilityRole="button"
          style={({ pressed }) => [s.logoutBtn, pressed && { opacity: 0.88 }]}
        >
          {loggingOut ? (
            <ActivityIndicator size="small" color={R.redInk} />
          ) : (
            <AppText variant="body" weight="bold" color={R.redInk} style={{ fontSize: 16 }}>
              Log out
            </AppText>
          )}
        </Pressable>
      </ScrollView>

      <BranchPickerSheet
        visible={canSwitchBranch && branchPickerOpen}
        branches={branches}
        selectedBranchId={branchId}
        onSelect={(id) => (setBranchId || selectBranch)?.(id)}
        onClose={() => setBranchPickerOpen(false)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: R.canvas },
  pageBody: { padding: 16, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' },
  pageHeading: { fontSize: 22, lineHeight: 26, letterSpacing: -0.3 },
  headerBranchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    minHeight: 34,
    borderRadius: 99,
    backgroundColor: R.blueTint,
    maxWidth: 145,
  },
  emptyCard: {
    borderRadius: 18,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  metricsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  groupGap: { gap: 6 },

  liveScreen: { flex: 1, backgroundColor: R.mapCanvas, position: 'relative' },
  liveMapLayer: { flex: 1, width: '100%', height: '100%', position: 'relative' },
  liveTopOverlay: { position: 'absolute', zIndex: 20, gap: 8 },
  liveSearchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  liveSearchPill: {
    flex: 1,
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: R.card,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    elevation: 4,
    shadowColor: R.tabShadow,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
  },
  liveSearchInput: { flex: 1, minWidth: 0, fontSize: 15, color: R.ink, paddingVertical: 8 },
  liveBranchPill: {
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: R.card,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    elevation: 4,
    shadowColor: R.tabShadow,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
  },
  liveMapControls: {
    position: 'absolute',
    right: 14,
    zIndex: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fitFleetBtn: {
    height: 40,
    borderRadius: 20,
    paddingHorizontal: 14,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.blueSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    elevation: 4,
    shadowColor: R.tabShadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
  },
  expandMapBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: R.tabShadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
  },
  liveStatusNotice: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderWidth: 1,
    borderColor: R.border,
    elevation: 3,
  },
  sheetViewSwitch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    padding: 3,
    borderRadius: 13,
    backgroundColor: R.canvas,
    borderWidth: 1,
    borderColor: R.border,
  },
  sheetViewOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    minHeight: 36,
    borderRadius: 9,
  },
  sheetViewOptionActive: {
    backgroundColor: R.blueTint,
  },
  liveCompactEmptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: R.canvas,
    borderWidth: 1,
    borderColor: R.border,
  },
  showAllFallbackBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: R.blueTint,
    borderWidth: 1,
    borderColor: R.blueSoft,
  },
  liveSheetBody: { flex: 1 },
  liveCarouselWrap: {
    flex: 1,
    alignSelf: 'center',
    justifyContent: 'center',
  },
  liveSheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: R.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    elevation: 12,
    shadowColor: R.tabShadow,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.14,
    shadowRadius: 18,
  },
  sheetHandle: {
    minHeight: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  liveSheetTitle: { flex: 1, minWidth: 0 },
  liveSheetList: {
    paddingHorizontal: 12,
    gap: 6,
    paddingBottom: 16,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  liveTruckCard: {
    borderRadius: 16,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
  },
  liveTruckCardSelected: {
    backgroundColor: R.blueTint,
    borderWidth: 2,
    borderColor: R.blue,
  },
  liveTruckMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  truckCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveTruckActions: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  liveTruckRouteActions: { paddingHorizontal: 12, paddingBottom: 8 },
  openTruckBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: R.blue,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  compactOpenPill: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: R.blue,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  squareIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: R.blueTint,
    borderWidth: 1,
    borderColor: R.blueSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },

  searchBoxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.inputBorder,
  },
  searchBoxInput: { flex: 1, minWidth: 0, fontSize: 15, color: R.ink, paddingVertical: 8 },

  truckAlertCard: {
    borderRadius: 18,
    backgroundColor: R.redTint,
    borderWidth: 1,
    borderColor: R.redStroke,
    padding: 14,
    gap: 6,
  },
  truckAlertHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  truckHeroCard: {
    borderRadius: 18,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
    overflow: 'hidden',
  },
  truckMapBox: { height: 230, position: 'relative', backgroundColor: R.mapCanvas },
  truckMapFallback: {
    height: 168,
    backgroundColor: R.mapCanvas,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  truckFallbackDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 4,
    borderColor: '#FFFFFF',
  },
  mapLocationPill: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: R.border,
    maxWidth: '66%',
  },
  truckHeroBody: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  statusChipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot8: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  todayMetricPill: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: R.blueTint,
    alignItems: 'flex-end',
  },
  truckSpeedBig: { fontSize: 28, lineHeight: 32 },
  whiteSectionCard: {
    borderRadius: 18,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 6,
  },
  progressTrack: {
    height: 8,
    borderRadius: 8,
    backgroundColor: '#ECECEE',
    overflow: 'hidden',
    marginVertical: 4,
  },
  progressFill: { height: '100%', backgroundColor: R.blue },
  driverLinkCard: {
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
  driverLinkLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarSmall: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: R.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLarge: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: R.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: R.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickThreeRow: { flexDirection: 'row', gap: 8 },
  quickThreeTile: {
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
  handoverLink: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  driverActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  detailPrimaryBtn: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: R.blue,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  detailSecondaryBtn: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: R.card,
    borderWidth: 1.5,
    borderColor: R.blue,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  driverNameRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  driverSubMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },

  driverHeroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 18,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
  },
  spreadRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  hoursRow: { flexDirection: 'row', alignItems: 'baseline' },
  groupedListCard: {
    borderRadius: 18,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
    overflow: 'hidden',
  },
  groupedLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 58,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  rowTopBorder: { borderTopWidth: 1, borderTopColor: R.border },
  kpiThreeRow: { flexDirection: 'row', gap: 8 },
  kpiMiniCard: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 14,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
    alignItems: 'center',
    gap: 3,
  },
  msgCallRow: { flexDirection: 'row', gap: 10 },
  msgPrimaryBtn: {
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: R.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callSoftBtn: {
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: R.blueTint,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },

  moreBody: { paddingHorizontal: 16, gap: 14, maxWidth: 680, width: '100%', alignSelf: 'center' },
  moreProfileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
  },
  moreAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: R.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreGroupCard: {
    borderRadius: 20,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
    overflow: 'hidden',
  },
  moreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  moreRowIconBox: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  moreMetaPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
    backgroundColor: '#F1F5F9',
    flexShrink: 0,
  },
  moreMetaPillHot: {
    backgroundColor: '#FEF3C7',
  },
  moreSupportCard: {
    borderRadius: 20,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: '#C7D2FE',
    padding: 16,
    gap: 14,
  },
  moreSupportTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  supportTagPill: {
    alignSelf: 'flex-start',
    backgroundColor: R.blueTint,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 2,
  },
  moreSupportActions: {
    flexDirection: 'row',
    gap: 10,
  },
  supportCallPrimaryBtn: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: R.blue,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  supportWhatsappBtn: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  moreFooter: {
    alignItems: 'center',
    gap: 4,
    paddingTop: 10,
    paddingBottom: 8,
  },
  footerBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  footerTruckBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: R.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerMadeWithRow: { flexDirection: 'row', alignItems: 'center' },

  settingsProfileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 18,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
  },
  settingsAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: R.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 62,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  supportInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 58,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  supportPillBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: R.blueTint,
  },
  logoutBtn: {
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: R.redTint,
    borderWidth: 1,
    borderColor: R.redStroke,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
