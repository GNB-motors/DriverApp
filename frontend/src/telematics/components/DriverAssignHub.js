import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useManagerData } from '../context/ManagerDataContext';
import { R, TAB_BAR_CLEARANCE, cardShadow, getInitials } from '../theme/redesignTheme';
import {
  AppTopBar,
  BranchPickerSheet,
  DrivingSafetySheet,
  FlatHeader,
} from './RedesignPrimitives';
import { CardListSkeleton } from './SkeletonLoader';
import { OnboardingEmptyCard } from './OnboardingEmptyCard';

const permittedBranch = (branchId) => (branchId === 'all' ? undefined : branchId);
const strId = (v) => (v == null ? '' : String(v._id || v.id || v));

function normalizeSearch(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[\s\-_]+/g, '');
}

function formatDriverName(d) {
  if (!d) return 'Driver';
  const joined = [d.firstName, d.lastName].filter(Boolean).join(' ').trim();
  return joined || d.name || d.mobileNumber || d.phone || 'Driver';
}

function formatTruckPlate(t) {
  if (!t) return 'Truck';
  return t.plate || t.registrationNumber || t.vehicleNumber || 'Truck';
}

function getDriverTruckId(d) {
  return strId(d?.assignment?.vehicleId || d?.vehicleId);
}

function truckMovementDot(v) {
  const st = String(v?.status || '').toLowerCase();
  if (st === 'moving') return R.green;
  if (st === 'stopped' || st === 'idling') return R.amber;
  return R.subtle;
}

/**
 * Shared idempotent truck-driver handover submission hook.
 * Keeps AsyncStorage draft recovery & branch-switch safety across both the
 * inline quick-assign sheet and the standalone TruckHandoverScreen.
 */
function useHandoverSubmit({ service, user, branchId, onCompleted }) {
  const scope = permittedBranch(branchId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [frozen, setFrozen] = useState(null);
  const [draftReady, setDraftReady] = useState(false);
  const [takeoverRequired, setTakeoverRequired] = useState(false);
  const sending = useRef(false);
  const currentBranch = useRef(branchId);
  currentBranch.current = branchId;

  const orgId = typeof user?.orgId === 'object' ? user?.orgId?._id : user?.orgId;
  const storageKey = `handover:${user?._id || 'anon'}:${orgId || 'org'}:${branchId || 'all'}`;

  useEffect(() => {
    let active = true;
    setFrozen(null);
    setDraftReady(false);
    AsyncStorage.getItem(storageKey)
      .then((raw) => {
        if (active && raw) {
          setFrozen(JSON.parse(raw));
        }
        if (active) setDraftReady(true);
      })
      .catch(() => {
        if (active) setDraftReady(true);
      });
    return () => {
      active = false;
    };
  }, [storageKey]);

  const clearPendingDraft = useCallback(async () => {
    setFrozen(null);
    setDone(false);
    setError('');
    setTakeoverRequired(false);
    try {
      await AsyncStorage.removeItem(storageKey);
    } catch {
      // Ignore storage cleanup failures
    }
  }, [storageKey]);

  const submitHandover = useCallback(
    async ({ driverId, vehicleId, confirmTakeover = false, notes = '' }) => {
      if (!draftReady || sending.current) return false;
      if (!driverId || !vehicleId) {
        setError('Please pick both a driver and a truck.');
        return false;
      }

      sending.current = true;
      const submittedBranch = currentBranch.current;
      setBusy(true);
      setError('');

      try {
        const cleanNotes = String(notes || '').trim();
        const effectiveTakeover = Boolean(confirmTakeover || takeoverRequired);
        const sameFrozen =
          frozen &&
          strId(frozen.driverId) === strId(driverId) &&
          strId(frozen.vehicleId) === strId(vehicleId);

        const payload = sameFrozen
          ? {
              ...frozen,
              confirmTakeover: Boolean(effectiveTakeover || frozen.confirmTakeover),
            }
          : {
              clientRequestId: Crypto.randomUUID(),
              driverId,
              vehicleId,
              confirmTakeover: effectiveTakeover,
              ...(cleanNotes ? { notes: cleanNotes } : {}),
            };

        await AsyncStorage.setItem(storageKey, JSON.stringify(payload));
        setFrozen(payload);
        await service.confirmHandover(payload, scope);
        if (currentBranch.current !== submittedBranch) return false;

        await AsyncStorage.removeItem(storageKey);
        setFrozen(null);
        setTakeoverRequired(false);
        setDone(true);
        if (typeof onCompleted === 'function') {
          await onCompleted();
        }
        return true;
      } catch (failure) {
        const msg = failure?.message || 'Could not save assignment. Please try again.';
        if (/another driver|confirmation is required/i.test(msg)) {
          setTakeoverRequired(true);
          setError('Another driver is currently on this truck. Tap the button again to confirm switch.');
        } else {
          setError(msg);
        }
        return false;
      } finally {
        sending.current = false;
        setBusy(false);
      }
    },
    [draftReady, frozen, takeoverRequired, storageKey, service, scope, onCompleted],
  );

  return {
    busy,
    error,
    setError,
    done,
    setDone,
    frozen,
    draftReady,
    takeoverRequired,
    setTakeoverRequired,
    submitHandover,
    clearPendingDraft,
  };
}

/**
 * Simple 1-screen Bottom Sheet to pick a truck for a driver OR pick a driver for a truck.
 * Shows free options first, warns clearly before replacing anyone, and saves in 1 tap.
 */
function QuickAssignModal({
  visible,
  mode, // 'pick-truck' | 'pick-driver'
  anchorDriver,
  anchorTruck,
  drivers,
  trucks,
  vehiclesById,
  driversByVehicleId,
  service,
  user,
  branchId,
  onSuccess,
  onClose,
}) {
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const [freeOnly, setFreeOnly] = useState(false);
  const [selectedId, setSelectedId] = useState('');

  const {
    busy,
    error,
    setError,
    done,
    setDone,
    takeoverRequired,
    setTakeoverRequired,
    submitHandover,
  } = useHandoverSubmit({
    service,
    user,
    branchId,
    onCompleted: onSuccess,
  });

  useEffect(() => {
    if (visible) {
      setSearch('');
      setFreeOnly(false);
      setSelectedId('');
      setError('');
      setDone(false);
      setTakeoverRequired(false);
    }
  }, [visible, anchorDriver, anchorTruck, mode, setError, setDone, setTakeoverRequired]);

  const isPickTruck = mode === 'pick-truck';

  const anchorDriverId = strId(anchorDriver);
  const anchorTruckId = strId(anchorTruck);
  const anchorDriverCurrentTruckId = getDriverTruckId(anchorDriver);
  const anchorTruckCurrentDriver = anchorTruckId ? driversByVehicleId[anchorTruckId] : null;

  const sortedTruckChoices = useMemo(() => {
    if (!isPickTruck) return [];
    const q = search.trim().toLowerCase();
    const qNorm = normalizeSearch(q);

    const list = trucks.filter((t) => {
      const vId = strId(t);
      const holder = driversByVehicleId[vId];
      if (freeOnly && holder && strId(holder) !== anchorDriverId) return false;
      if (!q) return true;
      const plate = formatTruckPlate(t);
      const hay = `${plate} ${t.model || ''} ${holder ? formatDriverName(holder) : ''}`.toLowerCase();
      return hay.includes(q) || normalizeSearch(plate).includes(qNorm);
    });

    // Free trucks first, current truck last, everything else in between
    return [...list].sort((a, b) => {
      const aId = strId(a);
      const bId = strId(b);
      const aScore = aId === anchorDriverCurrentTruckId ? 2 : driversByVehicleId[aId] ? 1 : 0;
      const bScore = bId === anchorDriverCurrentTruckId ? 2 : driversByVehicleId[bId] ? 1 : 0;
      if (aScore !== bScore) return aScore - bScore;
      return formatTruckPlate(a).localeCompare(formatTruckPlate(b));
    });
  }, [isPickTruck, trucks, driversByVehicleId, anchorDriverId, anchorDriverCurrentTruckId, freeOnly, search]);

  const sortedDriverChoices = useMemo(() => {
    if (isPickTruck) return [];
    const q = search.trim().toLowerCase();
    const qNorm = normalizeSearch(q);

    const list = drivers.filter((d) => {
      const curVId = getDriverTruckId(d);
      if (freeOnly && curVId && curVId !== anchorTruckId) return false;
      if (!q) return true;
      const plate = curVId ? formatTruckPlate(vehiclesById[curVId]) : '';
      const hay = `${formatDriverName(d)} ${d.mobileNumber || d.phone || ''} ${plate}`.toLowerCase();
      return hay.includes(q) || normalizeSearch(plate).includes(qNorm);
    });

    // Free drivers first, current truck driver last
    return [...list].sort((a, b) => {
      const aId = strId(a);
      const bId = strId(b);
      const aScore = aId === strId(anchorTruckCurrentDriver) ? 2 : getDriverTruckId(a) ? 1 : 0;
      const bScore = bId === strId(anchorTruckCurrentDriver) ? 2 : getDriverTruckId(b) ? 1 : 0;
      if (aScore !== bScore) return aScore - bScore;
      return formatDriverName(a).localeCompare(formatDriverName(b));
    });
  }, [isPickTruck, drivers, vehiclesById, anchorTruckId, anchorTruckCurrentDriver, freeOnly, search]);

  const chosenDriver = isPickTruck
    ? anchorDriver
    : drivers.find((d) => strId(d) === selectedId) || null;
  const chosenTruck = isPickTruck
    ? trucks.find((t) => strId(t) === selectedId) || null
    : anchorTruck;

  const chosenDriverId = strId(chosenDriver);
  const chosenTruckId = strId(chosenTruck);

  const chosenTruckPrevDriver =
    chosenTruckId && driversByVehicleId[chosenTruckId] && strId(driversByVehicleId[chosenTruckId]) !== chosenDriverId
      ? driversByVehicleId[chosenTruckId]
      : null;

  const chosenDriverPrevTruckId = getDriverTruckId(chosenDriver);
  const chosenDriverPrevTruck =
    chosenDriverPrevTruckId && chosenDriverPrevTruckId !== chosenTruckId
      ? vehiclesById[chosenDriverPrevTruckId]
      : null;

  const isSameCurrentPair =
    Boolean(chosenDriverId && chosenTruckId && chosenDriverPrevTruckId === chosenTruckId);

  const needsTakeoverConfirm = Boolean(chosenTruckPrevDriver);
  const hasReplacement = Boolean(chosenTruckPrevDriver || chosenDriverPrevTruck);

  const freeCount = isPickTruck
    ? trucks.filter((t) => !driversByVehicleId[strId(t)]).length
    : drivers.filter((d) => !getDriverTruckId(d)).length;

  const totalCount = isPickTruck ? trucks.length : drivers.length;

  const handleSave = async () => {
    if (!chosenDriverId || !chosenTruckId || isSameCurrentPair) return;
    await submitHandover({
      driverId: chosenDriverId,
      vehicleId: chosenTruckId,
      confirmTakeover: needsTakeoverConfirm,
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => !busy && onClose?.()}
    >
      <KeyboardAvoidingView
        style={s.sheetBackdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={{ flex: 1 }} onPress={() => !busy && onClose?.()} />

        <View style={[s.sheetCard, { paddingBottom: Math.max(insets.bottom + 14, 20) }]}>
          <View style={s.sheetHandle} />

          {/* Header */}
          <View style={s.sheetHeader}>
            <View style={{ flex: 1 }}>
              <AppText variant="h3" weight="extrabold" color={R.ink} numberOfLines={1}>
                {isPickTruck
                  ? `Give truck to ${formatDriverName(anchorDriver)}`
                  : `Give driver to ${formatTruckPlate(anchorTruck)}`}
              </AppText>
              <AppText variant="caption" color={R.muted} numberOfLines={1}>
                {isPickTruck
                  ? anchorDriverCurrentTruckId && vehiclesById[anchorDriverCurrentTruckId]
                    ? `Currently driving ${formatTruckPlate(vehiclesById[anchorDriverCurrentTruckId])}`
                    : 'Tap any truck below to assign'
                  : anchorTruckCurrentDriver
                    ? `Current driver: ${formatDriverName(anchorTruckCurrentDriver)}`
                    : 'Tap any driver below to assign'}
              </AppText>
            </View>
            <Pressable
              onPress={() => !busy && onClose?.()}
              hitSlop={10}
              style={s.sheetCloseBtn}
              accessibilityLabel="Close"
            >
              <Ionicons name="close" size={20} color={R.muted} />
            </Pressable>
          </View>

          {done ? (
            <View style={s.sheetDoneWrap}>
              <View style={s.doneIconCircle}>
                <Ionicons name="checkmark" size={32} color={R.green} />
              </View>
              <AppText variant="h3" weight="extrabold" color={R.ink} center>
                Saved!
              </AppText>
              <AppText variant="body" color={R.muted} center>
                {formatDriverName(chosenDriver)} is now assigned to {formatTruckPlate(chosenTruck)}.
              </AppText>
              <Pressable
                onPress={onClose}
                style={({ pressed }) => [s.sheetConfirmBtn, { width: '100%', marginTop: 6 }, pressed && { opacity: 0.9 }]}
              >
                <AppText variant="body" weight="bold" color="#FFFFFF">
                  Done
                </AppText>
              </Pressable>
            </View>
          ) : (
            <>
              {/* Search + Free Only Switch */}
              <View style={s.sheetControlsRow}>
                <View style={s.sheetSearchBox}>
                  <Ionicons name="search-outline" size={17} color={R.muted} />
                  <TextInput
                    value={search}
                    onChangeText={setSearch}
                    placeholder={isPickTruck ? 'Search truck number...' : 'Search name or phone...'}
                    placeholderTextColor={R.subtle}
                    style={s.sheetSearchInput}
                    autoCapitalize={isPickTruck ? 'characters' : 'words'}
                    autoCorrect={false}
                  />
                  {search ? (
                    <Pressable onPress={() => setSearch('')} hitSlop={8}>
                      <Ionicons name="close-circle" size={17} color={R.subtle} />
                    </Pressable>
                  ) : null}
                </View>

                <Pressable
                  onPress={() => setFreeOnly((prev) => !prev)}
                  style={[s.sheetFreeChip, freeOnly && s.sheetFreeChipActive]}
                >
                  <AppText
                    variant="caption"
                    weight="bold"
                    color={freeOnly ? '#FFFFFF' : R.blue}
                  >
                    {freeOnly ? `Free (${freeCount})` : `Free (${freeCount}/${totalCount})`}
                  </AppText>
                </Pressable>
              </View>

              {/* Scrollable Choice List */}
              <ScrollView
                style={s.sheetScrollList}
                contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {isPickTruck ? (
                  sortedTruckChoices.length === 0 ? (
                    <View style={s.sheetEmpty}>
                      <AppText variant="small" color={R.muted} center>
                        {freeOnly && totalCount > 0
                          ? 'No free trucks right now. Tap "Free" chip to view all trucks.'
                          : 'No trucks match your search.'}
                      </AppText>
                    </View>
                  ) : (
                    sortedTruckChoices.map((t) => {
                      const tId = strId(t);
                      const isSel = tId === selectedId;
                      const isCur = tId === anchorDriverCurrentTruckId;
                      const holder = driversByVehicleId[tId];
                      return (
                        <Pressable
                          key={tId}
                          onPress={() => {
                            setSelectedId(tId);
                            setError('');
                          }}
                          style={[
                            s.sheetOptionRow,
                            isSel && s.sheetOptionRowActive,
                            isCur && s.sheetOptionRowCurrent,
                          ]}
                        >
                          <View style={[s.optionIconCircle, isSel && { backgroundColor: '#DDE4FF' }]}>
                            <Ionicons name="bus" size={18} color={isSel ? R.blue : R.muted} />
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <AppText variant="body" weight="extrabold" color={R.ink} numberOfLines={1}>
                              {formatTruckPlate(t)}
                            </AppText>
                            {t.model ? (
                              <AppText variant="caption" color={R.muted} numberOfLines={1}>
                                {t.model}
                              </AppText>
                            ) : null}
                          </View>

                          {isCur ? (
                            <View style={[s.optionTag, { backgroundColor: '#E2E8F0' }]}>
                              <AppText variant="caption" weight="bold" color="#475569">
                                Current
                              </AppText>
                            </View>
                          ) : holder ? (
                            <View style={[s.optionTag, { backgroundColor: '#FEF3C7' }]}>
                              <AppText variant="caption" weight="bold" color="#B45309" numberOfLines={1}>
                                {formatDriverName(holder)}
                              </AppText>
                            </View>
                          ) : (
                            <View style={[s.optionTag, { backgroundColor: '#DCFCE7' }]}>
                              <AppText variant="caption" weight="bold" color="#15803D">
                                Free
                              </AppText>
                            </View>
                          )}

                          <Ionicons
                            name={isSel ? 'checkmark-circle' : 'ellipse-outline'}
                            size={22}
                            color={isSel ? R.blue : '#CBD5E1'}
                          />
                        </Pressable>
                      );
                    })
                  )
                ) : sortedDriverChoices.length === 0 ? (
                  <View style={s.sheetEmpty}>
                    <AppText variant="small" color={R.muted} center>
                      {freeOnly && totalCount > 0
                        ? 'No free drivers right now. Tap "Free" chip to view all drivers.'
                        : 'No drivers match your search.'}
                    </AppText>
                  </View>
                ) : (
                  sortedDriverChoices.map((d) => {
                    const dId = strId(d);
                    const isSel = dId === selectedId;
                    const isCur = dId === strId(anchorTruckCurrentDriver);
                    const curVId = getDriverTruckId(d);
                    const curTruck = curVId ? vehiclesById[curVId] : null;
                    return (
                      <Pressable
                        key={dId}
                        onPress={() => {
                          setSelectedId(dId);
                          setError('');
                        }}
                        style={[
                          s.sheetOptionRow,
                          isSel && s.sheetOptionRowActive,
                          isCur && s.sheetOptionRowCurrent,
                        ]}
                      >
                        <View style={[s.optionAvatarCircle, !curTruck && { backgroundColor: '#FEF3C7' }]}>
                          <AppText variant="caption" weight="extrabold" color={!curTruck ? '#B45309' : R.blue}>
                            {getInitials(formatDriverName(d))}
                          </AppText>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <AppText variant="body" weight="bold" color={R.ink} numberOfLines={1}>
                            {formatDriverName(d)}
                          </AppText>
                          <AppText variant="caption" color={R.muted} numberOfLines={1}>
                            {d.mobileNumber || d.phone || 'Phone not added'}
                          </AppText>
                        </View>

                        {isCur ? (
                          <View style={[s.optionTag, { backgroundColor: '#E2E8F0' }]}>
                            <AppText variant="caption" weight="bold" color="#475569">
                              Current
                            </AppText>
                          </View>
                        ) : curTruck ? (
                          <View style={[s.optionTag, { backgroundColor: '#FEF3C7' }]}>
                            <AppText variant="caption" weight="bold" color="#B45309" numberOfLines={1}>
                              {formatTruckPlate(curTruck)}
                            </AppText>
                          </View>
                        ) : (
                          <View style={[s.optionTag, { backgroundColor: '#DCFCE7' }]}>
                            <AppText variant="caption" weight="bold" color="#15803D">
                              Free
                            </AppText>
                          </View>
                        )}

                        <Ionicons
                          name={isSel ? 'checkmark-circle' : 'ellipse-outline'}
                          size={22}
                          color={isSel ? R.blue : '#CBD5E1'}
                        />
                      </Pressable>
                    );
                  })
                )}
              </ScrollView>

              {/* Sticky Preview + Replacement Notice + Save Button */}
              <View style={s.sheetFooter}>
                {selectedId && chosenDriver && chosenTruck ? (
                  <>
                    <View style={s.pairingSummaryBar}>
                      <AppText variant="small" weight="extrabold" color={R.ink} numberOfLines={1} style={{ flex: 1 }}>
                        {formatDriverName(chosenDriver)}
                      </AppText>
                      <Ionicons name="arrow-forward" size={16} color={R.blue} />
                      <AppText
                        variant="small"
                        weight="extrabold"
                        color={R.blue}
                        numberOfLines={1}
                        style={{ flex: 1, textAlign: 'right' }}
                      >
                        {formatTruckPlate(chosenTruck)}
                      </AppText>
                    </View>

                    {hasReplacement && !isSameCurrentPair ? (
                      <View style={s.takeoverNotice}>
                        <Ionicons name="swap-horizontal" size={16} color="#B45309" />
                        <AppText variant="caption" weight="semibold" color="#92400E" style={{ flex: 1 }}>
                          {[
                            chosenTruckPrevDriver
                              ? `${formatDriverName(chosenTruckPrevDriver)} will be removed from ${formatTruckPlate(chosenTruck)}.`
                              : null,
                            chosenDriverPrevTruck
                              ? `${formatDriverName(chosenDriver)} will leave ${formatTruckPlate(chosenDriverPrevTruck)}.`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' ')}
                        </AppText>
                      </View>
                    ) : null}
                  </>
                ) : null}

                {error ? (
                  <View style={s.errorBox}>
                    <Ionicons name="alert-circle-outline" size={17} color={R.red} />
                    <AppText variant="caption" color={R.red} style={{ flex: 1 }}>
                      {error}
                    </AppText>
                  </View>
                ) : null}

                <Pressable
                  disabled={!selectedId || busy || isSameCurrentPair}
                  onPress={handleSave}
                  style={({ pressed }) => [
                    s.sheetConfirmBtn,
                    (!selectedId || busy || isSameCurrentPair) && { opacity: 0.45 },
                    pressed && { opacity: 0.9 },
                  ]}
                >
                  {busy ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-done" size={18} color="#FFFFFF" />
                      <AppText variant="body" weight="bold" color="#FFFFFF">
                        {isSameCurrentPair
                          ? 'Already Assigned'
                          : !selectedId
                            ? isPickTruck
                              ? 'Pick a Truck Above'
                              : 'Pick a Driver Above'
                            : hasReplacement || takeoverRequired
                              ? 'Switch & Assign'
                              : isPickTruck
                                ? `Give ${formatTruckPlate(chosenTruck)}`
                                : `Assign ${formatDriverName(chosenDriver)}`}
                      </AppText>
                    </>
                  )}
                </Pressable>
              </View>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/**
 * Simple, clean Drivers & Trucks bottom-tab screen for both Owners & Managers.
 * Assign/change trucks or drivers in 2 taps via an inline bottom sheet without leaving the page.
 */
export function DriverRosterScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const {
    data: fleetData,
    loading: fleetLoading,
    refresh,
    branchId,
    setBranchId,
    selectBranch,
    branches,
    canSwitchBranch,
    service,
  } = useManagerData();

  const [viewMode, setViewMode] = useState('drivers'); // 'drivers' | 'trucks'
  const [filter, setFilter] = useState('all'); // 'all' | 'free' | 'assigned'
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [rosterResult, setRosterResult] = useState(null);
  const [rosterLoading, setRosterLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [noMoreServerPages, setNoMoreServerPages] = useState(false);
  const [fallbackVehicles, setFallbackVehicles] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [branchSheetOpen, setBranchSheetOpen] = useState(false);
  const [safetyTarget, setSafetyTarget] = useState(null);
  const [assignModal, setAssignModal] = useState({
    open: false,
    mode: 'pick-truck',
    driver: null,
    truck: null,
  });

  const userBranchObj = user?.branchId && typeof user.branchId === 'object' ? user.branchId : null;
  const currentBranchName =
    branches.find((b) => String(b.id) === String(branchId))?.name ||
    user?.branchName ||
    userBranchObj?.name ||
    (branchId === 'all' ? 'All branches' : 'Main office');

  const loadRoster = useCallback(
    (targetPage = 1) => {
      setError('');
      if (targetPage > 1) setLoadingMore(true);
      else {
        setRosterLoading(true);
        setNoMoreServerPages(false);
      }
      return service
        .fleetWorkflow('drivers', targetPage, permittedBranch(branchId))
        .then((value) => {
          setRosterResult((old) => {
            if (targetPage === 1 || !old) return value;
            const prevItems = old.items || [];
            const added = (value.items || []).filter(
              (n) => !prevItems.some((o) => strId(o) === strId(n)),
            );
            if (added.length === 0) setNoMoreServerPages(true);
            return {
              ...value,
              items: [...prevItems, ...added],
            };
          });
        })
        .catch((failure) => setError(failure?.message || 'Could not load drivers.'))
        .finally(() => {
          setRosterLoading(false);
          setLoadingMore(false);
        });
    },
    [service, branchId],
  );

  useEffect(() => {
    let active = true;
    if (!fleetLoading && (!fleetData?.vehicles || fleetData.vehicles.length === 0) && service?.vehicleOptions) {
      service
        .vehicleOptions(1, permittedBranch(branchId))
        .then((res) => {
          if (active && Array.isArray(res?.items)) {
            setFallbackVehicles(res.items);
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [fleetLoading, fleetData?.vehicles, service, branchId]);

  useFocusEffect(
    useCallback(() => {
      setPage(1);
      loadRoster(1);
    }, [loadRoster]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    setPage(1);
    await Promise.all([loadRoster(1), refresh?.()]).finally(() => setRefreshing(false));
  };

  const handleAssignmentSuccess = useCallback(async () => {
    setPage(1);
    await Promise.all([loadRoster(1), refresh?.()]);
  }, [loadRoster, refresh]);

  const vehiclesList = useMemo(
    () => (fleetData?.vehicles?.length ? fleetData.vehicles : fallbackVehicles),
    [fleetData?.vehicles, fallbackVehicles],
  );

  const vehiclesById = useMemo(() => {
    const map = {};
    vehiclesList.forEach((v) => {
      const id = strId(v);
      if (id) map[id] = v;
    });
    return map;
  }, [vehiclesList]);

  const mergedDrivers = useMemo(() => {
    const map = new Map();
    (fleetData?.drivers || []).forEach((d) => {
      const id = strId(d);
      if (id) map.set(id, { ...d, id });
    });
    (rosterResult?.items || []).forEach((d) => {
      const id = strId(d);
      if (!id) return;
      const existing = map.get(id) || {};
      map.set(id, {
        ...existing,
        ...d,
        id,
        vehicleId:
          strId(d.assignment?.vehicleId) ||
          strId(d.vehicleId) ||
          strId(existing.vehicleId) ||
          null,
      });
    });
    return Array.from(map.values());
  }, [fleetData?.drivers, rosterResult?.items]);

  const driversByVehicleId = useMemo(() => {
    const map = {};
    mergedDrivers.forEach((d) => {
      const vId = getDriverTruckId(d);
      if (vId && !map[vId]) map[vId] = d;
    });
    vehiclesList.forEach((v) => {
      const vId = strId(v);
      const dId = strId(v.driverId);
      if (vId && dId && !map[vId]) {
        const match = mergedDrivers.find((d) => strId(d) === dId);
        if (match) map[vId] = match;
      }
    });
    return map;
  }, [mergedDrivers, vehiclesList]);

  const driverStats = useMemo(() => {
    const assigned = mergedDrivers.filter((d) => !!getDriverTruckId(d)).length;
    return {
      all: mergedDrivers.length,
      assigned,
      free: Math.max(0, mergedDrivers.length - assigned),
    };
  }, [mergedDrivers]);

  const truckStats = useMemo(() => {
    const assigned = vehiclesList.filter((v) => !!driversByVehicleId[strId(v)]).length;
    return {
      all: vehiclesList.length,
      assigned,
      free: Math.max(0, vehiclesList.length - assigned),
    };
  }, [vehiclesList, driversByVehicleId]);

  const filteredDrivers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qNorm = normalizeSearch(q);
    return mergedDrivers.filter((d) => {
      const vId = getDriverTruckId(d);
      const hasTruck = !!vId;
      if (filter === 'assigned' && !hasTruck) return false;
      if (filter === 'free' && hasTruck) return false;
      if (!q) return true;
      const v = vehiclesById[vId];
      const plate = v ? formatTruckPlate(v) : '';
      const hay = `${formatDriverName(d)} ${d.mobileNumber || d.phone || ''} ${plate}`.toLowerCase();
      return hay.includes(q) || normalizeSearch(plate).includes(qNorm);
    });
  }, [mergedDrivers, filter, search, vehiclesById]);

  const filteredTrucks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qNorm = normalizeSearch(q);
    return vehiclesList.filter((v) => {
      const drv = driversByVehicleId[strId(v)];
      const hasDriver = !!drv;
      if (filter === 'assigned' && !hasDriver) return false;
      if (filter === 'free' && hasDriver) return false;
      if (!q) return true;
      const plate = formatTruckPlate(v);
      const hay = `${plate} ${v.model || ''} ${drv ? formatDriverName(drv) : ''} ${drv?.mobileNumber || ''}`.toLowerCase();
      return hay.includes(q) || normalizeSearch(plate).includes(qNorm);
    });
  }, [vehiclesList, driversByVehicleId, filter, search]);

  const handleCall = (driver, vehicle) => {
    const phone = driver?.mobileNumber || driver?.phone;
    if (!phone) {
      Alert.alert('No phone number', 'Add this driver phone number in Team first.');
      return;
    }
    const isMoving =
      vehicle?.status === 'moving' &&
      (vehicle?.speedKmph || vehicle?.speed || 0) > 10;
    if (isMoving) {
      setSafetyTarget({
        driverName: formatDriverName(driver),
        speed: vehicle?.speedKmph || vehicle?.speed || 0,
        phone,
      });
    } else {
      Linking.openURL(`tel:${phone}`).catch(() =>
        Alert.alert('Error', 'Could not open phone dialer.'),
      );
    }
  };

  const switchMode = (nextMode) => {
    setViewMode(nextMode);
    setFilter('all');
    setSearch('');
  };

  const activeStats = viewMode === 'drivers' ? driverStats : truckStats;
  const showRosterSkeleton =
    viewMode === 'drivers'
      ? ((fleetLoading && !fleetData) || (rosterLoading && !rosterResult)) && mergedDrivers.length === 0
      : fleetLoading && !fleetData && vehiclesList.length === 0;
  const dataReady = !fleetLoading && fleetData != null;

  return (
    <View style={s.screen}>
      <AppTopBar
        branchName={currentBranchName}
        canSwitchBranch={canSwitchBranch}
        onPressBranch={() => setBranchSheetOpen(true)}
      />

      {/* Sticky Controls: Heading + Search + 2 Tabs + Filters stay fixed on scroll */}
      <View style={s.stickyHeader}>
        {/* Clean Heading + Crisp Add Driver Button */}
        <View style={s.titleRow}>
          <AppText variant="h1" weight="extrabold" color={R.ink}>
            Drivers
          </AppText>
          <Pressable
            onPress={() =>
              navigation.navigate('Team & access', {
                openAddModal: true,
                defaultRole: 'DRIVER',
              })
            }
            accessibilityRole="button"
            style={({ pressed }) => [s.addDriverBtn, pressed && { opacity: 0.88 }]}
          >
            <Ionicons name="person-add-outline" size={15} color="#FFFFFF" />
            <AppText variant="small" weight="bold" color="#FFFFFF">
              Add Driver
            </AppText>
          </Pressable>
        </View>

        {/* Search right below Drivers heading */}
        <View style={s.searchBox}>
          <Ionicons name="search-outline" size={18} color={R.muted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={
              viewMode === 'drivers'
                ? 'Search driver name, phone or truck...'
                : 'Search truck number or driver...'
            }
            placeholderTextColor={R.subtle}
            style={s.searchInput}
          />
          {search ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={R.subtle} />
            </Pressable>
          ) : null}
        </View>

        {/* Clean 2-Tab Switch: Drivers vs Trucks */}
        <View style={s.modeTrack}>
          <Pressable
            onPress={() => switchMode('drivers')}
            style={[s.modeTab, viewMode === 'drivers' && s.modeTabActive]}
          >
            <Ionicons
              name="person-outline"
              size={16}
              color={viewMode === 'drivers' ? R.blue : R.muted}
            />
            <AppText
              variant="small"
              weight="bold"
              color={viewMode === 'drivers' ? R.blue : R.muted}
            >
              Drivers ({driverStats.all})
            </AppText>
          </Pressable>

          <Pressable
            onPress={() => switchMode('trucks')}
            style={[s.modeTab, viewMode === 'trucks' && s.modeTabActive]}
          >
            <Ionicons
              name="bus-outline"
              size={16}
              color={viewMode === 'trucks' ? R.blue : R.muted}
            />
            <AppText
              variant="small"
              weight="bold"
              color={viewMode === 'trucks' ? R.blue : R.muted}
            >
              Trucks ({truckStats.all})
            </AppText>
          </Pressable>
        </View>

        {/* Lightweight Single-Row Filter Pills */}
        <View style={s.filterChipsRow}>
          {[
            { id: 'all', label: `All (${activeStats.all})` },
            {
              id: 'free',
              label:
                viewMode === 'drivers'
                  ? `Free (${activeStats.free})`
                  : `Needs Driver (${activeStats.free})`,
            },
            {
              id: 'assigned',
              label:
                viewMode === 'drivers'
                  ? `With Truck (${activeStats.assigned})`
                  : `Has Driver (${activeStats.assigned})`,
            },
          ].map((chip) => {
            const active = filter === chip.id;
            return (
              <Pressable
                key={chip.id}
                onPress={() => setFilter(chip.id)}
                style={[s.filterChip, active && s.filterChipActive]}
              >
                <AppText
                  variant="caption"
                  weight="bold"
                  color={active ? '#FFFFFF' : R.ink}
                  numberOfLines={1}
                >
                  {chip.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView
        style={s.scrollFlex}
        contentContainerStyle={[
          s.scrollBody,
          { paddingBottom: TAB_BAR_CLEARANCE + insets.bottom + 14 },
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[R.blue]} />
        }
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >

        {error ? (
          <View style={s.errorBox}>
            <Ionicons name="alert-circle-outline" size={18} color={R.red} />
            <AppText variant="small" color={R.red} style={{ flex: 1 }}>
              {error}
            </AppText>
          </View>
        ) : null}

        {showRosterSkeleton ? (
          <CardListSkeleton count={6} />
        ) : viewMode === 'drivers' ? (
          <View style={s.listCol}>
            {filteredDrivers.length === 0 ? (
              dataReady && !rosterLoading && mergedDrivers.length === 0 ? (
                <OnboardingEmptyCard
                  navigation={navigation}
                  missingTrucks={vehiclesList.length === 0}
                  missingDrivers
                />
              ) : (
                <View style={s.emptyCard}>
                  <Ionicons name="people-outline" size={30} color={R.muted} />
                  <AppText variant="bodyStrong" weight="bold" color={R.ink}>
                    No drivers found
                  </AppText>
                  <AppText variant="small" color={R.muted} center>
                    Try clearing the search or choosing All above.
                  </AppText>
                </View>
              )
            ) : (
              filteredDrivers.map((d) => {
                const dId = strId(d);
                const vId = getDriverTruckId(d);
                const v = vId ? vehiclesById[vId] : null;
                const dName = formatDriverName(d);
                const phone = d.mobileNumber || d.phone || '';

                return (
                  <View key={dId} style={[s.compactRowCard, cardShadow()]}>
                    <Pressable
                      onPress={() => navigation.navigate('Driver detail', { id: dId })}
                      style={s.compactRowMain}
                    >
                      <View style={[s.avatarCompact, !v && { backgroundColor: R.neutralTint }]}>
                        <AppText
                          variant="body"
                          weight="extrabold"
                          color={!v ? R.muted : R.blue}
                        >
                          {getInitials(dName)}
                        </AppText>
                      </View>
                      <View style={s.compactTextCol}>
                        <AppText variant="body" weight="extrabold" color={R.ink} numberOfLines={1}>
                          {dName}
                        </AppText>
                        {v ? (
                          <View style={s.compactSubRow}>
                            <View style={[s.tinyDot, { backgroundColor: R.blue }]} />
                            <AppText variant="small" weight="bold" color={R.muted} numberOfLines={1}>
                              {formatTruckPlate(v)}
                            </AppText>
                          </View>
                        ) : (
                          <View style={s.compactSubRow}>
                            <View style={[s.tinyDot, { backgroundColor: R.subtle }]} />
                            <AppText variant="small" weight="bold" color={R.muted} numberOfLines={1}>
                              No truck
                            </AppText>
                          </View>
                        )}
                      </View>
                    </Pressable>

                    <View style={s.compactActions}>
                      <Pressable
                        onPress={() =>
                          setAssignModal({
                            open: true,
                            mode: 'pick-truck',
                            driver: d,
                            truck: null,
                          })
                        }
                        style={({ pressed }) => [
                          v ? s.compactChangeBtn : s.compactAssignBtn,
                          pressed && { opacity: 0.85 },
                        ]}
                      >
                        <Ionicons
                          name={v ? 'swap-horizontal' : 'add'}
                          size={16}
                          color={v ? R.blue : '#FFFFFF'}
                        />
                        <AppText
                          variant="small"
                          weight="bold"
                          color={v ? R.blue : '#FFFFFF'}
                        >
                          {v ? 'Change' : 'Give Truck'}
                        </AppText>
                      </Pressable>

                      {phone ? (
                        <Pressable
                          onPress={() => handleCall(d, v)}
                          accessibilityLabel={`Call ${dName}`}
                          hitSlop={6}
                          style={({ pressed }) => [s.compactCallBtn, pressed && { opacity: 0.8 }]}
                        >
                          <Ionicons name="call-outline" size={19} color={R.blue} />
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                );
              })
            )}

            {rosterResult &&
            !noMoreServerPages &&
            mergedDrivers.length < (rosterResult.total || 0) &&
            (rosterResult.items?.length || 0) < (rosterResult.total || 0) ? (
              <Pressable
                disabled={loadingMore}
                onPress={() => {
                  const next = page + 1;
                  setPage(next);
                  loadRoster(next);
                }}
                style={[s.loadMoreBtn, loadingMore && { opacity: 0.7 }]}
              >
                {loadingMore ? (
                  <ActivityIndicator size="small" color={R.blue} />
                ) : (
                  <AppText variant="small" weight="bold" color={R.blue}>
                    Load more drivers ({Math.max(0, (rosterResult.total || 0) - mergedDrivers.length)} left)
                  </AppText>
                )}
              </Pressable>
            ) : null}
          </View>
        ) : (
          /* TRUCKS TAB */
          <View style={s.listCol}>
            {filteredTrucks.length === 0 ? (
              dataReady && vehiclesList.length === 0 ? (
                <OnboardingEmptyCard
                  navigation={navigation}
                  missingTrucks
                  missingDrivers={mergedDrivers.length === 0}
                />
              ) : (
                <View style={s.emptyCard}>
                  <Ionicons name="bus-outline" size={30} color={R.muted} />
                  <AppText variant="bodyStrong" weight="bold" color={R.ink}>
                    No trucks found
                  </AppText>
                  <AppText variant="small" color={R.muted} center>
                    Try clearing the search or choosing All above.
                  </AppText>
                </View>
              )
            ) : (
              filteredTrucks.map((v) => {
                const vId = strId(v);
                const drv = driversByVehicleId[vId];
                const dName = drv ? formatDriverName(drv) : null;
                const dotColor = truckMovementDot(v);
                const hasPhone = Boolean(drv?.mobileNumber || drv?.phone);

                return (
                  <View key={vId} style={[s.compactRowCard, cardShadow()]}>
                    <Pressable
                      onPress={() => navigation.navigate('Vehicle detail', { id: vId })}
                      style={s.compactRowMain}
                    >
                      <View style={[s.truckCompact, { backgroundColor: `${dotColor}18` }]}>
                        <Ionicons name="bus" size={22} color={dotColor === R.subtle ? R.muted : dotColor} />
                      </View>
                      <View style={s.compactTextCol}>
                        <AppText variant="body" weight="extrabold" color={R.ink} numberOfLines={1}>
                          {formatTruckPlate(v)}
                        </AppText>
                        {drv ? (
                          <View style={s.compactSubRow}>
                            <Ionicons name="person" size={14} color={R.blue} />
                            <AppText variant="small" weight="semibold" color={R.muted} numberOfLines={1}>
                              {dName}
                            </AppText>
                          </View>
                        ) : (
                          <View style={s.compactSubRow}>
                            <View style={[s.tinyDot, { backgroundColor: R.subtle }]} />
                            <AppText variant="small" weight="bold" color={R.muted} numberOfLines={1}>
                              Needs driver
                            </AppText>
                          </View>
                        )}
                      </View>
                    </Pressable>

                    <View style={s.compactActions}>
                      <Pressable
                        onPress={() =>
                          setAssignModal({
                            open: true,
                            mode: 'pick-driver',
                            driver: null,
                            truck: v,
                          })
                        }
                        style={({ pressed }) => [
                          drv ? s.compactChangeBtn : s.compactAssignBtn,
                          pressed && { opacity: 0.85 },
                        ]}
                      >
                        <Ionicons
                          name={drv ? 'swap-horizontal' : 'person-add-outline'}
                          size={16}
                          color={drv ? R.blue : '#FFFFFF'}
                        />
                        <AppText
                          variant="small"
                          weight="bold"
                          color={drv ? R.blue : '#FFFFFF'}
                        >
                          {drv ? 'Change' : 'Give Driver'}
                        </AppText>
                      </Pressable>

                      {hasPhone ? (
                        <Pressable
                          onPress={() => handleCall(drv, v)}
                          accessibilityLabel={`Call ${dName}`}
                          hitSlop={6}
                          style={({ pressed }) => [s.compactCallBtn, pressed && { opacity: 0.8 }]}
                        >
                          <Ionicons name="call-outline" size={19} color={R.blue} />
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                );
              })
            )}
          </View>
        )}
      </ScrollView>

      <QuickAssignModal
        visible={assignModal.open}
        mode={assignModal.mode}
        anchorDriver={assignModal.driver}
        anchorTruck={assignModal.truck}
        drivers={mergedDrivers}
        trucks={vehiclesList}
        vehiclesById={vehiclesById}
        driversByVehicleId={driversByVehicleId}
        service={service}
        user={user}
        branchId={branchId}
        onSuccess={handleAssignmentSuccess}
        onClose={() => setAssignModal((prev) => ({ ...prev, open: false }))}
      />

      <BranchPickerSheet
        visible={canSwitchBranch && branchSheetOpen}
        branches={branches}
        selectedBranchId={branchId}
        onSelect={(id) => (setBranchId || selectBranch)?.(id)}
        onClose={() => setBranchSheetOpen(false)}
      />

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

/**
 * Clean 2-tab Assign & Handover screen (used when navigating from Driver Detail or Vehicle Detail).
 * Auto-focuses whichever slot needs picking and saves with 1 clear tap without collapsible accordions.
 */
export function TruckHandoverScreen({ navigation, route }) {
  const { service, branchId, refresh, data: fleetData } = useManagerData();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const scope = permittedBranch(branchId);

  const [drivers, setDrivers] = useState([]);
  const [trucks, setTrucks] = useState([]);
  const [driverPage, setDriverPage] = useState(1);
  const [truckPage, setTruckPage] = useState(1);
  const [driverTotal, setDriverTotal] = useState(0);
  const [truckTotal, setTruckTotal] = useState(0);
  const [loadingLists, setLoadingLists] = useState(false);

  const initialDriverId = strId(route.params?.driverId);
  const initialVehicleId = strId(route.params?.vehicleId);

  const [driverId, setDriverId] = useState(initialDriverId);
  const [vehicleId, setVehicleId] = useState(initialVehicleId);
  const [activeSlot, setActiveSlot] = useState(() => (initialDriverId && !initialVehicleId ? 'truck' : 'driver'));
  const [search, setSearch] = useState('');
  const [freeOnly, setFreeOnly] = useState(false);
  const [notes, setNotes] = useState('');

  const {
    busy,
    error,
    setError,
    done,
    frozen,
    draftReady,
    takeoverRequired,
    setTakeoverRequired,
    submitHandover,
  } = useHandoverSubmit({
    service,
    user,
    branchId,
    onCompleted: refresh,
  });

  useEffect(() => {
    if (frozen) {
      if (frozen.driverId) setDriverId(strId(frozen.driverId));
      if (frozen.vehicleId) setVehicleId(strId(frozen.vehicleId));
      if (frozen.notes) setNotes(frozen.notes);
    }
  }, [frozen]);

  useEffect(() => {
    let active = true;
    setLoadingLists(true);
    service
      .fleetWorkflow('drivers', driverPage, scope)
      .then((res) => {
        if (!active) return;
        setDriverTotal(res.total || 0);
        setDrivers((old) =>
          driverPage === 1
            ? res.items || []
            : [
                ...old,
                ...(res.items || []).filter(
                  (n) => !old.some((o) => strId(o) === strId(n)),
                ),
              ],
        );
      })
      .catch((failure) => {
        if (active) setError(failure.message);
      })
      .finally(() => {
        if (active) setLoadingLists(false);
      });
    return () => {
      active = false;
    };
  }, [service, scope, driverPage, setError]);

  useEffect(() => {
    let active = true;
    service
      .vehicleOptions(truckPage, scope)
      .then((res) => {
        if (!active) return;
        setTruckTotal(res.total || 0);
        setTrucks((old) =>
          truckPage === 1
            ? res.items || []
            : [
                ...old,
                ...(res.items || []).filter(
                  (n) => !old.some((o) => strId(o) === strId(n)),
                ),
              ],
        );
      })
      .catch((failure) => {
        if (active) setError(failure.message);
      });
    return () => {
      active = false;
    };
  }, [service, scope, truckPage, setError]);

  const allDrivers = useMemo(() => {
    const map = new Map();
    (fleetData?.drivers || []).forEach((d) => {
      const id = strId(d);
      if (id) map.set(id, { ...d, id });
    });
    drivers.forEach((d) => {
      const id = strId(d);
      if (!id) return;
      const prev = map.get(id) || {};
      map.set(id, { ...prev, ...d, id });
    });
    return Array.from(map.values());
  }, [drivers, fleetData?.drivers]);

  const allTrucks = useMemo(() => {
    const map = new Map();
    (fleetData?.vehicles || []).forEach((v) => {
      const id = strId(v);
      if (id) map.set(id, { ...v, id });
    });
    trucks.forEach((t) => {
      const id = strId(t);
      if (!id) return;
      const prev = map.get(id) || {};
      map.set(id, { ...prev, ...t, id });
    });
    return Array.from(map.values());
  }, [trucks, fleetData?.vehicles]);

  const vehiclesById = useMemo(() => {
    const map = {};
    allTrucks.forEach((v) => {
      map[strId(v)] = v;
    });
    return map;
  }, [allTrucks]);

  const currentDriverOnTruck = useMemo(() => {
    const map = {};
    allDrivers.forEach((d) => {
      const vId = getDriverTruckId(d);
      if (vId && !map[vId]) map[vId] = d;
    });
    allTrucks.forEach((v) => {
      const vId = strId(v);
      const dId = strId(v.driverId);
      if (dId && !map[vId]) {
        const match = allDrivers.find((d) => strId(d) === dId);
        if (match) map[vId] = match;
      }
    });
    return map;
  }, [allDrivers, allTrucks]);

  const driverChoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qNorm = normalizeSearch(q);
    const list = allDrivers.filter((d) => {
      const curVId = getDriverTruckId(d);
      if (freeOnly && curVId) return false;
      if (!q) return true;
      const plate = curVId ? formatTruckPlate(vehiclesById[curVId]) : '';
      return (
        `${formatDriverName(d)} ${d.mobileNumber || d.phone || ''} ${plate}`.toLowerCase().includes(q) ||
        normalizeSearch(plate).includes(qNorm)
      );
    });
    return [...list].sort((a, b) => (getDriverTruckId(a) ? 1 : 0) - (getDriverTruckId(b) ? 1 : 0));
  }, [allDrivers, search, freeOnly, vehiclesById]);

  const truckChoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qNorm = normalizeSearch(q);
    const list = allTrucks.filter((t) => {
      const holder = currentDriverOnTruck[strId(t)];
      if (freeOnly && holder) return false;
      if (!q) return true;
      const plate = formatTruckPlate(t);
      return (
        `${plate} ${t.model || ''} ${formatDriverName(holder)}`.toLowerCase().includes(q) ||
        normalizeSearch(plate).includes(qNorm)
      );
    });
    return [...list].sort(
      (a, b) => (currentDriverOnTruck[strId(a)] ? 1 : 0) - (currentDriverOnTruck[strId(b)] ? 1 : 0),
    );
  }, [allTrucks, search, freeOnly, currentDriverOnTruck]);

  const selectedDriver = allDrivers.find((d) => strId(d) === strId(driverId));
  const selectedTruck = allTrucks.find((t) => strId(t) === strId(vehicleId));
  const selectedDriverName = selectedDriver ? formatDriverName(selectedDriver) : 'Pick driver';
  const selectedTruckPlate = selectedTruck ? formatTruckPlate(selectedTruck) : 'Pick truck';

  const driverCurrentTruckId = getDriverTruckId(selectedDriver);
  const driverPreviousTruck =
    driverCurrentTruckId && driverCurrentTruckId !== strId(vehicleId)
      ? vehiclesById[driverCurrentTruckId]
      : null;

  const truckPreviousDriver =
    vehicleId &&
    currentDriverOnTruck[vehicleId] &&
    strId(currentDriverOnTruck[vehicleId]) !== strId(driverId)
      ? currentDriverOnTruck[vehicleId]
      : null;

  const missingDocs = Array.isArray(selectedTruck?.missingDocTypes)
    ? selectedTruck.missingDocTypes
    : [];

  const isSameCurrentPair = Boolean(driverId && vehicleId && driverCurrentTruckId === strId(vehicleId));
  const hasReplacement = Boolean(driverPreviousTruck || truckPreviousDriver);

  const handleConfirm = async () => {
    await submitHandover({
      driverId,
      vehicleId,
      confirmTakeover: Boolean(truckPreviousDriver),
      notes,
    });
  };

  return (
    <View style={s.screen}>
      <FlatHeader title="Assign Truck & Driver" onBack={() => navigation.goBack()} />

      <ScrollView
        contentContainerStyle={[
          s.scrollBody,
          { paddingBottom: insets.bottom + 28 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {done ? (
          <View style={s.doneCard}>
            <View style={s.doneIconCircle}>
              <Ionicons name="checkmark" size={32} color={R.green} />
            </View>
            <AppText variant="h2" weight="extrabold" color={R.ink} center>
              Saved!
            </AppText>
            <AppText variant="body" color={R.muted} center>
              {selectedDriverName} is now assigned to {selectedTruckPlate}.
            </AppText>
            <Pressable
              onPress={() => navigation.goBack()}
              style={({ pressed }) => [s.sheetConfirmBtn, { width: '100%' }, pressed && { opacity: 0.9 }]}
            >
              <AppText variant="body" weight="bold" color="#FFFFFF">
                Done
              </AppText>
            </Pressable>
          </View>
        ) : (
          <>
            {/* Top 2 Slots: Tap either slot to pick or change it */}
            <View style={s.pairingHeroRow}>
              <Pressable
                onPress={() => {
                  if (!frozen) {
                    setActiveSlot('driver');
                    setSearch('');
                  }
                }}
                style={[
                  s.pairingSlot,
                  activeSlot === 'driver' && s.pairingSlotFocused,
                  driverId && s.pairingSlotFilled,
                ]}
              >
                <View style={s.pairingSlotHead}>
                  <Ionicons name="person" size={14} color={R.blue} />
                  <AppText variant="caption" weight="bold" color={R.blue}>
                    1. DRIVER
                  </AppText>
                </View>
                <AppText variant="small" weight="extrabold" color={R.ink} numberOfLines={1}>
                  {selectedDriverName}
                </AppText>
              </Pressable>

              <View style={s.pairingArrowCircle}>
                <Ionicons name="arrow-forward" size={16} color={R.blue} />
              </View>

              <Pressable
                onPress={() => {
                  if (!frozen) {
                    setActiveSlot('truck');
                    setSearch('');
                  }
                }}
                style={[
                  s.pairingSlot,
                  activeSlot === 'truck' && s.pairingSlotFocused,
                  vehicleId && s.pairingSlotFilled,
                ]}
              >
                <View style={s.pairingSlotHead}>
                  <Ionicons name="bus" size={14} color={R.blue} />
                  <AppText variant="caption" weight="bold" color={R.blue}>
                    2. TRUCK
                  </AppText>
                </View>
                <AppText variant="small" weight="extrabold" color={R.ink} numberOfLines={1}>
                  {selectedTruckPlate}
                </AppText>
              </Pressable>
            </View>

            {/* Single Active Picker Box */}
            {!frozen ? (
              <View style={s.pickerPanelCard}>
                <View style={s.sheetControlsRow}>
                  <View style={s.sheetSearchBox}>
                    <Ionicons name="search-outline" size={17} color={R.muted} />
                    <TextInput
                      value={search}
                      onChangeText={setSearch}
                      placeholder={
                        activeSlot === 'driver'
                          ? 'Search driver name or phone...'
                          : 'Search truck number...'
                      }
                      placeholderTextColor={R.subtle}
                      style={s.sheetSearchInput}
                    />
                  </View>
                  <Pressable
                    onPress={() => setFreeOnly((prev) => !prev)}
                    style={[s.sheetFreeChip, freeOnly && s.sheetFreeChipActive]}
                  >
                    <AppText variant="caption" weight="bold" color={freeOnly ? '#FFFFFF' : R.blue}>
                      Free only
                    </AppText>
                  </Pressable>
                </View>

                {loadingLists && driverChoices.length === 0 && truckChoices.length === 0 ? (
                  <ActivityIndicator size="small" color={R.blue} style={{ marginVertical: 14 }} />
                ) : activeSlot === 'driver' ? (
                  <View style={{ gap: 8 }}>
                    {driverChoices.length === 0 ? (
                      <AppText variant="small" color={R.muted} center style={{ paddingVertical: 14 }}>
                        No drivers match.
                      </AppText>
                    ) : (
                      driverChoices.map((d) => {
                        const dId = strId(d);
                        const chosen = dId === strId(driverId);
                        const curVId = getDriverTruckId(d);
                        const curTruck = curVId ? vehiclesById[curVId] : null;
                        return (
                          <Pressable
                            key={dId}
                            onPress={() => {
                              setDriverId(dId);
                              setError('');
                              setTakeoverRequired(false);
                              if (!vehicleId) {
                                setActiveSlot('truck');
                                setSearch('');
                              }
                            }}
                            style={[s.sheetOptionRow, chosen && s.sheetOptionRowActive]}
                          >
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <AppText variant="small" weight="bold" color={R.ink} numberOfLines={1}>
                                {formatDriverName(d)}
                              </AppText>
                              <AppText variant="caption" color={R.muted} numberOfLines={1}>
                                {d.mobileNumber || d.phone || 'Phone not added'}
                              </AppText>
                            </View>
                            {curTruck ? (
                              <View style={[s.optionTag, { backgroundColor: '#FEF3C7' }]}>
                                <AppText variant="caption" weight="bold" color="#B45309">
                                  {formatTruckPlate(curTruck)}
                                </AppText>
                              </View>
                            ) : (
                              <View style={[s.optionTag, { backgroundColor: '#DCFCE7' }]}>
                                <AppText variant="caption" weight="bold" color="#15803D">
                                  Free
                                </AppText>
                              </View>
                            )}
                            <Ionicons
                              name={chosen ? 'checkmark-circle' : 'ellipse-outline'}
                              size={20}
                              color={chosen ? R.blue : '#CBD5E1'}
                            />
                          </Pressable>
                        );
                      })
                    )}
                    {drivers.length < driverTotal ? (
                      <Pressable onPress={() => setDriverPage((p) => p + 1)} style={s.loadMoreInline}>
                        <AppText variant="caption" weight="bold" color={R.blue}>
                          Load more drivers ({drivers.length}/{driverTotal})
                        </AppText>
                      </Pressable>
                    ) : null}
                  </View>
                ) : (
                  <View style={{ gap: 8 }}>
                    {truckChoices.length === 0 ? (
                      <AppText variant="small" color={R.muted} center style={{ paddingVertical: 14 }}>
                        No trucks match.
                      </AppText>
                    ) : (
                      truckChoices.map((t) => {
                        const tId = strId(t);
                        const chosen = tId === strId(vehicleId);
                        const holder = currentDriverOnTruck[tId];
                        return (
                          <Pressable
                            key={tId}
                            onPress={() => {
                              setVehicleId(tId);
                              setError('');
                              setTakeoverRequired(false);
                              if (!driverId) {
                                setActiveSlot('driver');
                                setSearch('');
                              }
                            }}
                            style={[s.sheetOptionRow, chosen && s.sheetOptionRowActive]}
                          >
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <AppText variant="small" weight="extrabold" color={R.ink} numberOfLines={1}>
                                {formatTruckPlate(t)}
                              </AppText>
                              {t.model ? (
                                <AppText variant="caption" color={R.muted} numberOfLines={1}>
                                  {t.model}
                                </AppText>
                              ) : null}
                            </View>
                            {holder ? (
                              <View style={[s.optionTag, { backgroundColor: '#FEF3C7' }]}>
                                <AppText variant="caption" weight="bold" color="#B45309" numberOfLines={1}>
                                  {formatDriverName(holder)}
                                </AppText>
                              </View>
                            ) : (
                              <View style={[s.optionTag, { backgroundColor: '#DCFCE7' }]}>
                                <AppText variant="caption" weight="bold" color="#15803D">
                                  Free
                                </AppText>
                              </View>
                            )}
                            <Ionicons
                              name={chosen ? 'checkmark-circle' : 'ellipse-outline'}
                              size={20}
                              color={chosen ? R.blue : '#CBD5E1'}
                            />
                          </Pressable>
                        );
                      })
                    )}
                    {trucks.length < truckTotal ? (
                      <Pressable onPress={() => setTruckPage((p) => p + 1)} style={s.loadMoreInline}>
                        <AppText variant="caption" weight="bold" color={R.blue}>
                          Load more trucks ({trucks.length}/{truckTotal})
                        </AppText>
                      </Pressable>
                    ) : null}
                  </View>
                )}
              </View>
            ) : null}

            {/* Review & Confirm Box */}
            {driverId && vehicleId ? (
              <View style={s.confirmBoxCard}>
                {hasReplacement && !isSameCurrentPair ? (
                  <View style={s.takeoverNotice}>
                    <Ionicons name="swap-horizontal" size={16} color="#B45309" />
                    <AppText variant="caption" weight="semibold" color="#92400E" style={{ flex: 1 }}>
                      {[
                        truckPreviousDriver
                          ? `${formatDriverName(truckPreviousDriver)} will be removed from ${selectedTruckPlate}.`
                          : null,
                        driverPreviousTruck
                          ? `${selectedDriverName} will leave ${formatTruckPlate(driverPreviousTruck)}.`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    </AppText>
                  </View>
                ) : null}

                {missingDocs.length > 0 ? (
                  <View style={s.errorBox}>
                    <Ionicons name="warning" size={16} color={R.red} />
                    <AppText variant="caption" color={R.redInk} style={{ flex: 1 }}>
                      Missing papers on {selectedTruckPlate}: {missingDocs.join(', ')}
                    </AppText>
                  </View>
                ) : null}

                <View style={s.notesBox}>
                  <TextInput
                    value={notes}
                    onChangeText={(value) => {
                      if (!frozen) setNotes(value);
                    }}
                    placeholder="Add note (optional)"
                    placeholderTextColor={R.subtle}
                    style={s.notesInput}
                  />
                </View>

                {error ? (
                  <View style={s.errorBox}>
                    <Ionicons name="alert-circle-outline" size={17} color={R.red} />
                    <AppText variant="small" color={R.red} style={{ flex: 1 }}>
                      {error}
                    </AppText>
                  </View>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  disabled={!draftReady || busy || isSameCurrentPair}
                  onPress={handleConfirm}
                  style={({ pressed }) => [
                    s.sheetConfirmBtn,
                    (!draftReady || busy || isSameCurrentPair) && { opacity: 0.45 },
                    pressed && { opacity: 0.9 },
                  ]}
                >
                  {busy ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-done" size={18} color="#FFFFFF" />
                      <AppText variant="body" weight="bold" color="#FFFFFF">
                        {isSameCurrentPair
                          ? 'Already Assigned'
                          : frozen
                            ? 'Retry Assignment'
                            : hasReplacement || takeoverRequired
                              ? 'Switch & Assign Truck'
                              : `Give ${selectedTruckPlate} to ${selectedDriverName}`}
                      </AppText>
                    </>
                  )}
                </Pressable>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: R.canvas },
  stickyHeader: {
    backgroundColor: R.canvas,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: R.border,
  },
  scrollFlex: { flex: 1 },
  scrollBody: { paddingHorizontal: 14, paddingTop: 10, gap: 8 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  addDriverBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 13,
    borderRadius: 10,
    backgroundColor: R.blue,
  },
  modeTrack: {
    flexDirection: 'row',
    backgroundColor: '#E4E7F0',
    borderRadius: 10,
    padding: 3,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    minHeight: 34,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modeTabActive: {
    backgroundColor: '#FFFFFF',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 11,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: 13, color: R.ink, paddingVertical: 5 },
  filterChipsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  filterChip: {
    flex: 1,
    minHeight: 32,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: R.blue,
    borderColor: R.blue,
  },
  listCol: { gap: 9, marginTop: 2 },
  compactRowCard: {
    backgroundColor: R.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: R.border,
    minHeight: 82,
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  compactRowMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  avatarCompact: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: R.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  truckCompact: {
    width: 46,
    height: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  compactTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  compactSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  compactActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  compactChangeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: R.blueTint,
    borderWidth: 1,
    borderColor: R.blueSoft,
  },
  compactAssignBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: R.blue,
  },
  compactCallBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: R.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tinyDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    flexShrink: 0,
  },
  emptyCard: {
    backgroundColor: R.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: R.border,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  loadMoreBtn: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: R.card,
    borderWidth: 1,
    borderColor: R.blueSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 10,
  },

  // Quick Assign Bottom Sheet
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: R.card,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 10,
    maxHeight: '86%',
    gap: 10,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginBottom: 2,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sheetCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sheetSearchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 42,
    paddingHorizontal: 11,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: R.border,
  },
  sheetSearchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    color: R.ink,
    paddingVertical: 5,
  },
  sheetFreeChip: {
    minHeight: 42,
    paddingHorizontal: 11,
    borderRadius: 10,
    backgroundColor: R.blueTint,
    borderWidth: 1,
    borderColor: R.blueSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetFreeChipActive: {
    backgroundColor: R.blue,
    borderColor: R.blue,
  },
  sheetScrollList: {
    maxHeight: 290,
  },
  sheetEmpty: {
    paddingVertical: 24,
    paddingHorizontal: 12,
  },
  sheetOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 54,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: R.border,
    backgroundColor: '#FFFFFF',
  },
  sheetOptionRowActive: {
    borderColor: R.blue,
    borderWidth: 1.5,
    backgroundColor: R.blueTint,
  },
  sheetOptionRowCurrent: {
    opacity: 0.72,
  },
  optionIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionAvatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: R.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTag: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    maxWidth: 115,
  },
  sheetFooter: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
    gap: 8,
  },
  pairingSummaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: R.blueTint,
  },
  takeoverNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  sheetConfirmBtn: {
    minHeight: 50,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: R.blue,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  sheetDoneWrap: {
    paddingVertical: 20,
    alignItems: 'center',
    gap: 10,
  },

  // Standalone TruckHandoverScreen helpers
  pairingHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pairingSlot: {
    flex: 1,
    backgroundColor: R.card,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: R.border,
    padding: 12,
    gap: 3,
  },
  pairingSlotFocused: {
    borderColor: R.blue,
    backgroundColor: '#F8FAFF',
  },
  pairingSlotFilled: {
    borderColor: '#93C5FD',
  },
  pairingSlotHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  pairingArrowCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: R.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerPanelCard: {
    backgroundColor: R.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: R.border,
    padding: 12,
    gap: 10,
  },
  loadMoreInline: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  confirmBoxCard: {
    backgroundColor: R.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: R.border,
    padding: 12,
    gap: 10,
  },
  notesBox: {
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: R.border,
    paddingHorizontal: 11,
  },
  notesInput: {
    fontSize: 13,
    color: R.ink,
    minHeight: 40,
  },
  doneCard: {
    backgroundColor: R.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: R.border,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  doneIconCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default DriverRosterScreen;
