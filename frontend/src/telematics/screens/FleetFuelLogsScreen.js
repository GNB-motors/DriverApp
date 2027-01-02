import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  TextInput,
  Image,
  Alert,
  Platform,
  RefreshControl,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as Crypto from 'expo-crypto';
import { Card, BackHeader } from '../../components/ui';
import SelectField from '../../components/ui/SelectField';
import { CardListSkeleton } from '../components/SkeletonLoader';
import { OnboardingEmptyCard } from '../components/OnboardingEmptyCard';
import { SearchablePicker, SearchableTruckPicker } from '../components/SearchableTruckPicker';
import { useManagerData } from '../context/ManagerDataContext';
import DateField from '../workflows/DateField';
import { istDay } from '../services/ownerReport';
import { recordId } from '../services/telematicsApi';
import { manualFuelPayload, todayFuelSummary } from '../services/fleetFuel';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const API_BASE = (process.env.EXPO_PUBLIC_API_URL || 'https://api.app.gnbedge.in/v1').replace(/\/+$/, '');

function resolveImageUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const clean = url.trim();
  if (
    clean.startsWith('http://') ||
    clean.startsWith('https://') ||
    clean.startsWith('file://') ||
    clean.startsWith('data:')
  ) {
    return clean;
  }
  const root = API_BASE.replace(/\/v1$/, '');
  const path = clean.startsWith('/') ? clean : `/${clean}`;
  return `${root}${path}`;
}

function formatINR(val) {
  if (val == null) return '—';
  const num = Number(val);
  if (!Number.isFinite(num)) return '—';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function formatLitres(val) {
  if (val == null) return '—';
  const num = Number(val);
  if (!Number.isFinite(num)) return '—';
  return `${num.toLocaleString('en-IN', { maximumFractionDigits: 1 })} L`;
}

function formatDateTime(val) {
  if (!val) return '—';
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    });
  } catch {
    return String(val);
  }
}

const STATUS_CONFIG = {
  VERIFIED: {
    label: 'Sensor Verified',
    icon: 'checkmark-circle',
    color: '#059669',
    bg: '#ECFDF5',
    border: '#A7F3D0',
    desc: 'Billed diesel matches tank sensor reading within tolerance',
  },
  FLAGGED: {
    label: 'Variance Flagged',
    icon: 'alert-circle',
    color: '#D97706',
    bg: '#FFFBEB',
    border: '#FDE68A',
    desc: 'Billed diesel differs significantly from tank sensor measurement',
  },
  SLIP_ONLY: {
    label: 'Bill recorded',
    icon: 'receipt-outline',
    color: '#2563EB',
    bg: '#EFF6FF',
    border: '#BFDBFE',
    desc: 'A fuel entry was recorded without a matching tank sensor event.',
  },
  UNVERIFIED: {
    label: 'Sensor-recorded refill',
    icon: 'pulse-outline',
    color: '#28539E',
    bg: '#EEF4FF',
    border: '#CCDDF8',
    desc: 'The tank sensor recorded this refill. A matching bill has not been linked.',
  },
  UNASSESSED: {
    label: 'Comparison pending',
    icon: 'time-outline',
    color: '#475569',
    bg: '#F1F5F9',
    border: '#E2E8F0',
    desc: 'There is not enough sensor data to verify this refill yet.',
  },
  SENSOR_GLITCH: {
    label: 'Sensor Glitch',
    icon: 'pulse-outline',
    color: '#64748B',
    bg: '#F8FAFC',
    border: '#E2E8F0',
    desc: 'Temporary fuel gauge fluctuation filtered by telemetry engine',
  },
};

const FUEL_TYPES = [
  ['ALL', 'All fuel'], ['DIESEL', 'Diesel'], ['ADBLUE', 'DEF / AdBlue'],
];

const FILL_STATUSES = [
  ['ALL', 'All fills'], ['VERIFIED', 'Verified'], ['UNVERIFIED', 'Sensor recorded'],
  ['SLIP_ONLY', 'Bill recorded'], ['FLAGGED', 'Variance flagged'], ['UNASSESSED', 'Comparison pending'],
];

function fuelTypeKey(value) {
  const key = String(value || 'ALL').toUpperCase();
  return key === 'DEF' ? 'ADBLUE' : key;
}

function newManualForm() {
  return {
    vehicleId: '', driverId: '', fuelType: 'DIESEL', fillingType: 'FULL_TANK',
    litres: '', rate: '', amountInr: '', odometerReading: '', stationName: '',
    refuelTime: null,
  };
}

function driverName(driver) {
  return [driver.firstName, driver.lastName].filter(Boolean).join(' ') || driver.name || 'Driver';
}

function FuelFilter({ label, options, value, onChange }) {
  return (
    <SelectField
      accessibilityLabel={label}
      selectedValue={value}
      onValueChange={onChange}
      style={s.fuelFilter}
      triggerStyle={[s.fuelFilterTrigger, value !== 'ALL' && s.fuelFilterActive]}
      valueStyle={s.fuelFilterValue}
      chevronColor="#24479C"
    >
      {options.map(([key, text]) => <SelectField.Item key={key} value={key} label={text} />)}
    </SelectField>
  );
}

export default function FleetFuelLogsScreen({ navigation, route = {} }) {
  const insets = useSafeAreaInsets();
  const { service, branchId, data: managerData, loading: managerLoading } = useManagerData();

  // Search & Filter state
  const [search, setSearch] = useState(route?.params?.plate || '');
  const [statusFilter, setStatusFilter] = useState(
    route?.params?.statusFilter || route?.params?.filter || 'ALL'
  ); // ALL, VERIFIED, FLAGGED, SLIP_ONLY, UNVERIFIED
  const [fuelTypeFilter, setFuelTypeFilter] = useState(fuelTypeKey(route?.params?.fuelType));

  useEffect(() => {
    if (route?.params?.statusFilter || route?.params?.filter) {
      setStatusFilter(route.params.statusFilter || route.params.filter);
    }
    if (route?.params?.fuelType) {
      setFuelTypeFilter(fuelTypeKey(route.params.fuelType));
    }
    if (route?.params?.plate) {
      setSearch(route.params.plate);
    }
    if (route?.params?.openUpload) {
      setEntryMode('photo');
    }
  }, [route?.params?.statusFilter, route?.params?.filter, route?.params?.fuelType, route?.params?.plate, route?.params?.openUpload]);

  // Data states
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [logs, setLogs] = useState([]);
  const listRequest = useRef(0);
  const [fuelDay, setFuelDay] = useState(() => istDay());
  const [summaryRequest, setSummaryRequest] = useState(0);
  const [daySummary, setDaySummary] = useState(null);
  const [summaryError, setSummaryError] = useState(false);

  // Selected Log for detail drawer modal
  const [selectedLog, setSelectedLog] = useState(null);

  // Fullscreen receipt image lightbox preview
  const [lightboxUrl, setLightboxUrl] = useState(null);

  // Vehicles for selection
  const vehicles = useMemo(() => {
    return Array.isArray(managerData?.vehicles) ? managerData.vehicles : [];
  }, [managerData]);

  // Upload Fuel Bill state
  const [entryMode, setEntryMode] = useState(null);
  const [entryNotice, setEntryNotice] = useState('');
  const [uploadFiles, setUploadFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [selectedTruckId, setSelectedTruckId] = useState('');
  const [fuelType, setFuelType] = useState('DIESEL');
  const [fillingType, setFillingType] = useState('FULL_TANK');

  // Enter by Hand state
  const [manualForm, setManualForm] = useState(newManualForm);
  const [manualSubmitting, setManualSubmitting] = useState(false);
  const [manualError, setManualError] = useState('');
  const [driverOptions, setDriverOptions] = useState(null);
  const [driverLoadError, setDriverLoadError] = useState(false);
  const [driverRequest, setDriverRequest] = useState(0);
  const entryBusy = uploading || manualSubmitting;
  const summaryKey = `${branchId}:${fuelDay}:${summaryRequest}`;
  const visibleSummary = daySummary?.key === summaryKey ? daySummary.data : null;

  useEffect(() => {
    const timer = setInterval(() => setFuelDay(istDay()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!service) return;
    let active = true;
    setSummaryError(false);
    const scope = branchId === 'all' ? undefined : branchId;
    service.unifiedFuelLogs({ limit: 1, from: fuelDay, to: fuelDay }, scope)
      .then((response) => {
        if (!active) return;
        const data = todayFuelSummary(response);
        if (data) setDaySummary({ key: summaryKey, data });
        else setSummaryError(true);
      })
      .catch(() => {
        if (active) setSummaryError(true);
      });
    return () => { active = false; };
  }, [service, branchId, fuelDay, summaryKey]);

  useEffect(() => {
    setManualForm(newManualForm());
    setSelectedTruckId('');
    setUploadFiles([]);
  }, [branchId]);

  useEffect(() => {
    if (entryMode !== 'manual' || !service) return;
    let active = true;
    setDriverOptions(null);
    setDriverLoadError(false);
    service.fuelDrivers(branchId)
      .then((rows) => { if (active) setDriverOptions(rows); })
      .catch(() => { if (active) setDriverLoadError(true); });
    return () => { active = false; };
  }, [service, branchId, entryMode, driverRequest]);

  // Fetch fuel logs from unified endpoint
  const loadFuelLogs = useCallback(async (isRefresh = false) => {
    if (!service) return;
    const request = ++listRequest.current;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    const bId = branchId === 'all' ? undefined : branchId;

    try {
      const res = await service.unifiedFuelLogs({ limit: 100 }, bId);
      const dataObj = res?.data || res;
      const items = dataObj?.items || dataObj?.records || (Array.isArray(dataObj) ? dataObj : []);
      if (request === listRequest.current) setLogs(items);
    } catch {
      // Fallback to standard fuel-logs if unified encounters error
      try {
        const fallbackRes = await service.fuelLogs({ limit: 100 }, bId);
        const fallbackItems = fallbackRes?.data?.items || fallbackRes?.data || fallbackRes;
        if (request === listRequest.current) {
          setLogs(Array.isArray(fallbackItems) ? fallbackItems : managerData?.fuel || []);
        }
      } catch {
        if (request === listRequest.current) setLogs(managerData?.fuel || []);
      }
    } finally {
      if (request === listRequest.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [service, branchId, managerData?.fuel]);

  useEffect(() => {
    loadFuelLogs();
    return () => { listRequest.current += 1; };
  }, [loadFuelLogs]);

  const reloadSummary = () => {
    setFuelDay(istDay());
    setSummaryRequest((request) => request + 1);
  };
  const refreshFuel = () => {
    reloadSummary();
    loadFuelLogs(true);
  };

  // Normalized logs list
  const normalizedLogs = useMemo(() => {
    return logs.map((item) => {
      const slip = item.slip || (item.source === 'SLIP' ? item : null);
      const sensor = item.sensor || (item.source === 'SENSOR' ? item : null);
      const reportedStatus = String(item.verificationStatus || item.status || '').toUpperCase();
      const status = Object.hasOwn(STATUS_CONFIG, reportedStatus) ? reportedStatus : sensor ? 'UNVERIFIED' : 'SLIP_ONLY';

      const litres = Number(item.litres ?? slip?.litres ?? sensor?.litres ?? 0);
      const rawAmount = slip?.totalAmount ?? slip?.amount ?? item.totalAmount ?? item.amount;
      const amount = rawAmount == null ? null : Number(rawAmount);
      const rate = Number(slip?.rate ?? item.rate ?? (litres > 0 && amount != null ? (amount / litres).toFixed(2) : 0));
      const fuelType = fuelTypeKey(slip?.fuelType || item.fuelType || 'DIESEL');
      const fillingType = slip?.fillingType || item.fillingType || null;
      const station = slip?.stationName || item.station || item.place?.name || sensor?.fuelPumpName || null;
      const location = slip?.location || item.location || (station ? `${station}` : null);
      const odo = slip?.odometerReading || sensor?.odometer || item.odometerReading || null;
      const odoSource = slip?.odometerSource || (sensor?.odometer != null ? 'FLEETEDGE' : null);
      const driver = slip?.driverName || item.driverName || item.driver?.name || null;
      const date = item.at || item.refuelTime || slip?.createdAt || item.createdAt;

      // Variance between sensor and slip
      const varianceL = sensor?.billVarianceL != null ? Number(sensor.billVarianceL) : null;

      // Receipt image url
      const rawReceiptUrl = slip?.url || slip?.receiptUrl || slip?.fuelImageUrl || item.receipt?.url || item.receiptUrl;
      const receiptUrl = resolveImageUrl(rawReceiptUrl);

      return {
        id: item.id || item._id,
        raw: item,
        vehicleNumber: String(item.vehicleNumber || item.vehicleReg || item.registrationNumber || slip?.vehicleNumber || item.vehicleId?.registrationNumber || '').toUpperCase(),
        vehicleModel: item.vehicleModel || item.model || item.vehicleId?.model || 'Heavy Commercial Vehicle',
        vehicleId: item.vehicleId,
        date,
        status,
        statusConf: STATUS_CONFIG[status] || STATUS_CONFIG.SLIP_ONLY,
        litres,
        amount,
        rate,
        fuelType,
        fillingType,
        station,
        location,
        odo,
        odoSource,
        driver,
        receiptUrl,
        documentId: slip?.documentId,
        sensorLitres: sensor?.litres != null ? Number(sensor.litres) : null,
        varianceL,
      };
    });
  }, [logs]);

  // Filtered logs
  const filteredLogs = useMemo(() => {
    return normalizedLogs.filter((log) => {
      // Search plate / station / driver
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const plateMatch = log.vehicleNumber.toLowerCase().includes(q);
        const stationMatch = String(log.station || '').toLowerCase().includes(q);
        const locationMatch = String(log.location || '').toLowerCase().includes(q);
        const driverMatch = String(log.driver || '').toLowerCase().includes(q);
        if (!plateMatch && !stationMatch && !locationMatch && !driverMatch) return false;
      }

      // Status Filter
      if (statusFilter !== 'ALL') {
        if (log.status !== statusFilter) return false;
      }

      // Fuel Type Filter
      if (fuelTypeFilter !== 'ALL') {
        if (log.fuelType !== fuelTypeFilter) return false;
      }

      return true;
    });
  }, [normalizedLogs, search, statusFilter, fuelTypeFilter]);

  // Open receipt in lightbox
  const handleOpenReceipt = (url) => {
    if (!url) {
      Alert.alert('No Photo', 'No receipt photo is attached to this fuel entry.');
      return;
    }
    setLightboxUrl(url);
  };

  const closeEntry = () => {
    if (!entryBusy) setEntryMode(null);
  };

  const addBillFiles = (assets) => {
    const selectedFiles = assets.map((asset) => ({
      ...asset,
      captureId: Crypto.randomUUID(),
    }));
    setUploadFiles((files) => [...files, ...selectedFiles]);
  };

  // Upload Handlers for Fuel Bill
  const pickCameraPhoto = async () => {
    try {
      const res = await ImagePicker.launchCameraAsync({
        quality: 0.85,
        mediaTypes: ['images'],
      });
      if (!res.canceled && res.assets && res.assets.length > 0) {
        addBillFiles(res.assets);
      }
    } catch {
      Alert.alert('Camera Error', 'Could not access device camera.');
    }
  };

  const pickGalleryPhotos = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        quality: 0.85,
        allowsMultipleSelection: true,
        mediaTypes: ['images'],
      });
      if (!res.canceled && res.assets && res.assets.length > 0) {
        addBillFiles(res.assets);
      }
    } catch {
      Alert.alert('Gallery Error', 'Could not open photo library.');
    }
  };

  const pickDocumentFiles = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'application/pdf'],
        copyToCacheDirectory: true,
        multiple: true,
      });
      if (!res.canceled && res.assets && res.assets.length > 0) {
        addBillFiles(res.assets);
      }
    } catch {
      Alert.alert('File Error', 'Could not pick files.');
    }
  };

  const submitManagerBillUpload = async () => {
    if (entryBusy) return;
    if (!uploadFiles.length) {
      setUploadError('Take a photo or select a bill file.');
      return;
    }
    setUploading(true);
    setUploadError('');
    const bId = branchId === 'all' ? undefined : branchId;
    const saveFromPhoto = uploadFiles.length === 1 && selectedTruckId
      && !uploadFiles[0].captureOnly && uploadFiles[0].mimeType !== 'application/pdf';

    try {
      if (saveFromPhoto) {
        await service.uploadBillPhoto(
          uploadFiles[0],
          {
            vehicleId: selectedTruckId,
            fuelType,
            fillingType,
          },
          bId
        );
        setEntryNotice('Bill photo uploaded.');
      } else {
        const vehicle = vehicles.find((v) => recordId(v) === selectedTruckId);
        const truckPlate = vehicle?.registrationNumber || vehicle?.plate || '';
        setUploadFiles((files) => files.map((asset) => ({ ...asset, captureOnly: true })));
        for (const asset of uploadFiles) {
          await service.uploadBillCapture(asset, asset.captureId, { truck: truckPlate, kind: fuelType }, bId);
          setUploadFiles((files) => files.filter((file) => file.captureId !== asset.captureId));
        }
        setEntryNotice(uploadFiles.length === 1 ? 'Bill sent for review.' : `${uploadFiles.length} bills sent for review.`);
      }
      setUploadFiles([]);
      setSelectedTruckId('');
      setEntryMode(null);
      refreshFuel();
    } catch (err) {
      setUploadError(err?.message || 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const submitManualFuelLog = async () => {
    if (entryBusy) return;
    setManualError('');
    try {
      const payload = manualFuelPayload(manualForm);
      setManualSubmitting(true);
      await service.fuelSave(payload);
      setManualForm(newManualForm());
      setEntryNotice('Fuel entry saved.');
      setEntryMode(null);
      refreshFuel();
    } catch (error) {
      setManualError(error?.message || 'Could not save the fuel entry. Please try again.');
    } finally {
      setManualSubmitting(false);
    }
  };

  return (
    <View style={[s.container, { backgroundColor: '#F3F3F6' }]}>
      <BackHeader
        title="Fuel"
        onBack={() => navigation.goBack()}
        right={
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="+ Bill"
            onPress={() => {
              setUploadError('');
              setManualError('');
              setEntryNotice('');
              setEntryMode('photo');
            }}
            style={s.addBillButton}
          >
            <Ionicons name="add" size={17} color="#FFFFFF" />
            <Text style={s.addBillText}>Bill</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        contentContainerStyle={s.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshFuel} />}
      >
        <View style={s.searchWrap}>
          <Ionicons name="search-outline" size={18} color="#53709D" />
          <TextInput
            style={s.searchInput}
            accessibilityLabel="Search refills"
            placeholder="Search truck, station, or driver"
            placeholderTextColor="#667890"
            value={search}
            onChangeText={setSearch}
            autoCorrect={false}
          />
          {search.length > 0 && (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setSearch('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color="#53709D" />
            </TouchableOpacity>
          )}
        </View>

        <View style={s.fuelFilters}>
          <FuelFilter label="Fuel type" options={FUEL_TYPES} value={fuelTypeFilter} onChange={setFuelTypeFilter} />
          <FuelFilter label="Refill status" options={FILL_STATUSES} value={statusFilter} onChange={setStatusFilter} />
        </View>

        <View style={s.todayCard}>
          <View style={s.todayIcon}>
            <Ionicons name="wallet-outline" size={20} color="#24479C" />
          </View>
          <View style={s.todayCopy}>
            <Text style={s.todayLabel}>Fuel spend today</Text>
            {visibleSummary ? (
              <Text style={s.todayAmount}>{formatINR(visibleSummary.spend)}</Text>
            ) : summaryError ? (
              <TouchableOpacity accessibilityRole="button" onPress={reloadSummary}>
                <Text style={s.todayRetry}>Unavailable ? Retry</Text>
              </TouchableOpacity>
            ) : (
              <ActivityIndicator accessibilityLabel="Loading today's fuel spend" size="small" color="#24479C" style={s.todayLoader} />
            )}
          </View>
          {visibleSummary?.count != null && (
            <View style={s.todayVolume}>
              <Text style={s.todayVolumeValue}>{visibleSummary.count} {visibleSummary.count === 1 ? 'refill' : 'refills'}</Text>
              {visibleSummary.litres != null && <Text style={s.todayLabel}>{formatLitres(visibleSummary.litres)}</Text>}
            </View>
          )}
        </View>

        {entryNotice ? (
          <View style={s.entryNotice}>
            <Ionicons name="checkmark-circle-outline" size={18} color="#24479C" />
            <Text accessibilityRole="alert" style={s.entryNoticeText}>{entryNotice}</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Dismiss message" onPress={() => setEntryNotice('')} hitSlop={8}>
              <Ionicons name="close" size={16} color="#24479C" />
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={s.historyHeading}>
          <Text style={s.historyTitle}>{route?.params?.title || 'Refill history'}</Text>
          <TouchableOpacity accessibilityRole="button" style={s.adBlueLink} onPress={() => navigation.navigate('AdBlue / DEF')}>
            <Text style={s.adBlueLinkText}>AdBlue / DEF</Text>
            <Ionicons name="chevron-forward" size={15} color="#24479C" />
          </TouchableOpacity>
        </View>

        {/* 6. List / Cards Container */}
        {(loading || (managerLoading && !managerData)) && !refreshing ? (
          <CardListSkeleton count={4} />
        ) : filteredLogs.length === 0 ? (
          !managerLoading && managerData && vehicles.length === 0 ? (
            <OnboardingEmptyCard
              navigation={navigation}
              missingTrucks
              missingDrivers={!(managerData?.drivers || []).length}
            />
          ) : (
            <Card style={s.emptyCard}>
              <Ionicons name="water-outline" size={44} color="#94A3B8" />
              <Text style={s.emptyTitle}>No Fuel Logs Found</Text>
              <Text style={s.emptySubtitle}>
                {search
                  ? `No refuel events matching "${search}".`
                  : 'No fuel records exist for the selected filters.'}
              </Text>
              {(search || statusFilter !== 'ALL' || fuelTypeFilter !== 'ALL') && (
                <TouchableOpacity
                  style={s.resetFilterBtn}
                  onPress={() => {
                    setSearch('');
                    setStatusFilter('ALL');
                    setFuelTypeFilter('ALL');
                  }}
                >
                  <Text style={s.resetFilterText}>Clear Filters</Text>
                </TouchableOpacity>
              )}
            </Card>
          )
        ) : (
          filteredLogs.map((log) => {
            const conf = log.statusConf;
            return (
              <Card key={log.id} padding={0} style={s.fuelCard}>
                {/* Card Header: Plate, Date & Verification Badge */}
                <View style={s.cardHeader}>
                  <View style={s.truckBlock}>
                    <View style={s.plateWrap}>
                      <Text style={s.plateText}>{log.vehicleNumber || 'UNASSIGNED'}</Text>
                    </View>
                    <Text style={s.modelText} numberOfLines={1}>
                      {log.vehicleModel}
                    </Text>
                  </View>

                  <View
                    style={[
                      s.statusBadge,
                      { backgroundColor: conf.bg, borderColor: conf.border },
                    ]}
                  >
                    <Ionicons name={conf.icon} size={13} color={conf.color} />
                    <Text style={[s.statusBadgeText, { color: conf.color }]}>
                      {conf.label}
                    </Text>
                  </View>
                </View>

                {/* Date & Time */}
                <View style={s.dateRow}>
                  <Ionicons name="time-outline" size={13} color="#64748B" />
                  <Text style={s.dateText}>{formatDateTime(log.date)}</Text>
                  {log.fillingType && (
                    <View style={s.fillingTypeBadge}>
                      <Text style={s.fillingTypeText}>
                        {log.fillingType === 'FULL_TANK' ? 'Full Tank' : log.fillingType}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Primary Metrics Grid: Litres, Amount, Rate */}
                <View style={s.metricsRow}>
                  <View style={s.metricItem}>
                    <Text style={s.metricLabel}>{log.fuelType === 'ADBLUE' ? 'DEF refilled' : 'Diesel refilled'}</Text>
                    <Text style={s.metricValueGreen}>{formatLitres(log.litres)}</Text>
                  </View>

                  <View style={s.metricDivider} />

                  <View style={s.metricItem}>
                    <Text style={s.metricLabel}>Recorded cost</Text>
                    <Text style={s.metricValueDark}>{formatINR(log.amount)}</Text>
                  </View>

                  <View style={s.metricDivider} />

                  <View style={s.metricItem}>
                    <Text style={s.metricLabel}>Rate / L</Text>
                    <Text style={s.metricValueMuted}>
                      {log.rate ? `₹${log.rate}` : '—'}
                    </Text>
                  </View>
                </View>

                {/* Sensor Reconciliation Strip if sensor exists */}
                {log.sensorLitres != null && (
                  <View style={s.sensorStrip}>
                    <View style={s.sensorLeft}>
                      <Ionicons name="hardware-chip-outline" size={14} color="#475569" />
                      <Text style={s.sensorText}>
                        Sensor rise: <Text style={s.sensorVal}>{formatLitres(log.sensorLitres)}</Text>
                      </Text>
                    </View>
                    {log.varianceL != null && (
                      <View style={s.variancePill}>
                        <Text style={s.varianceLabel}>Variance: </Text>
                        <Text
                          style={[
                            s.varianceVal,
                            { color: Math.abs(log.varianceL) > 5 ? '#D97706' : '#059669' },
                          ]}
                        >
                          {log.varianceL > 0 ? `+${log.varianceL.toFixed(1)} L` : `${log.varianceL.toFixed(1)} L`}
                        </Text>
                      </View>
                    )}
                  </View>
                )}

                {/* Location / Pump Details */}
                {(log.station || log.location) && (
                  <View style={s.locationRow}>
                    <Ionicons name="location-outline" size={14} color="#64748B" />
                    <Text style={s.locationText} numberOfLines={1}>
                      {log.station || log.location}
                    </Text>
                  </View>
                )}

                {/* Driver & Odometer */}
                <View style={s.footerInfoRow}>
                  {log.driver ? (
                    <View style={s.driverWrap}>
                      <Ionicons name="person-outline" size={13} color="#64748B" />
                      <Text style={s.driverText} numberOfLines={1}>
                        {log.driver}
                      </Text>
                    </View>
                  ) : (
                    <View />
                  )}

                  {log.odo ? (
                    <View style={s.odoWrap}>
                      <Ionicons name="speedometer-outline" size={13} color="#64748B" />
                      <Text style={s.odoText}>{log.odo.toLocaleString('en-IN')} km</Text>
                    </View>
                  ) : null}
                </View>

                {/* Bottom Action Footer: View Slip / View Details */}
                <View style={s.cardFooterRow}>
                  {log.receiptUrl ? (
                    <TouchableOpacity
                      style={s.receiptThumbnailBtn}
                      onPress={() => handleOpenReceipt(log.receiptUrl)}
                    >
                      <Image source={{ uri: log.receiptUrl }} style={s.thumbnailImg} />
                      <Ionicons name="eye-outline" size={14} color="#1A56DB" />
                      <Text style={s.receiptBtnText}>View Receipt</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={s.noReceiptBox}>
                      <Ionicons name="document-outline" size={14} color="#94A3B8" />
                      <Text style={s.noReceiptText}>{log.status === 'UNVERIFIED' ? 'Tank sensor record' : 'No photo attached'}</Text>
                    </View>
                  )}

                  <TouchableOpacity
                    style={s.inspectDetailBtn}
                    onPress={() => setSelectedLog(log)}
                  >
                    <Text style={s.inspectDetailText}>Inspect</Text>
                    <Ionicons name="chevron-forward" size={14} color="#1A56DB" />
                  </TouchableOpacity>
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>

      {/* 7. Detailed Log Drawer / Modal */}
      {selectedLog && (
        <Modal
          visible={Boolean(selectedLog)}
          animationType="slide"
          navigationBarTranslucent
          transparent
          statusBarTranslucent
          onRequestClose={() => setSelectedLog(null)}
        >
          <View style={s.bottomSheetOverlay}>
            <View style={[s.modalCard, { maxHeight: '85%', paddingBottom: Math.max(insets.bottom, 24) }]}>
              {/* Modal Header */}
              <View style={s.modalHeader}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <Text style={s.modalPlate}>{selectedLog.vehicleNumber}</Text>
                    <View
                      style={[
                        s.statusBadge,
                        {
                          backgroundColor: selectedLog.statusConf.bg,
                          borderColor: selectedLog.statusConf.border,
                        },
                      ]}
                    >
                      <Ionicons
                        name={selectedLog.statusConf.icon}
                        size={12}
                        color={selectedLog.statusConf.color}
                      />
                      <Text style={[s.statusBadgeText, { color: selectedLog.statusConf.color }]}>
                        {selectedLog.statusConf.label}
                      </Text>
                    </View>
                  </View>
                  <Text style={s.modalSubtitle}>{selectedLog.statusConf.desc}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setSelectedLog(null)}
                  style={s.closeModalBtn}
                  hitSlop={8}
                >
                  <Ionicons name="close" size={22} color="#475569" />
                </TouchableOpacity>
              </View>

              <ScrollView contentContainerStyle={s.modalScroll}>
                {/* Bill Section */}
                <View style={s.inspectorSection}>
                  <View style={s.sectionTitleRow}>
                    <Ionicons name="receipt-outline" size={16} color="#1A56DB" />
                    <Text style={s.sectionTitle}>Refill details</Text>
                  </View>

                  <View style={s.inspectorGrid}>
                    <View style={s.inspectorItem}>
                      <Text style={s.inspectorLabel}>{selectedLog.status === 'UNVERIFIED' ? 'Sensor-recorded volume' : 'Recorded volume'}</Text>
                      <Text style={s.inspectorVal}>{formatLitres(selectedLog.litres)}</Text>
                    </View>
                    <View style={s.inspectorItem}>
                      <Text style={s.inspectorLabel}>Total Amount</Text>
                      <Text style={s.inspectorVal}>{formatINR(selectedLog.amount)}</Text>
                    </View>
                    <View style={s.inspectorItem}>
                      <Text style={s.inspectorLabel}>Fuel Rate</Text>
                      <Text style={s.inspectorVal}>
                        {selectedLog.rate ? `₹${selectedLog.rate} / L` : '—'}
                      </Text>
                    </View>
                    <View style={s.inspectorItem}>
                      <Text style={s.inspectorLabel}>Filling Mode</Text>
                      <Text style={s.inspectorVal}>
                        {selectedLog.fillingType === 'FULL_TANK' ? 'Full tank' : selectedLog.fillingType || '—'}
                      </Text>
                    </View>
                    <View style={s.inspectorItemFull}>
                      <Text style={s.inspectorLabel}>Petrol Pump / Station</Text>
                      <Text style={s.inspectorVal}>
                        {selectedLog.station || selectedLog.location || '—'}
                      </Text>
                    </View>
                    <View style={s.inspectorItem}>
                      <Text style={s.inspectorLabel}>Driver</Text>
                      <Text style={s.inspectorVal}>{selectedLog.driver || '—'}</Text>
                    </View>
                    <View style={s.inspectorItem}>
                      <Text style={s.inspectorLabel}>Odometer</Text>
                      <Text style={s.inspectorVal}>
                        {selectedLog.odo ? `${selectedLog.odo.toLocaleString('en-IN')} km` : '—'}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Tank Sensor Section */}
                <View style={s.inspectorSection}>
                  <View style={s.sectionTitleRow}>
                    <Ionicons name="hardware-chip-outline" size={16} color="#059669" />
                    <Text style={s.sectionTitle}>Tank Telemetry Sensor</Text>
                  </View>

                  <View style={s.inspectorGrid}>
                    <View style={s.inspectorItem}>
                      <Text style={s.inspectorLabel}>Detected Rise</Text>
                      <Text style={s.inspectorVal}>
                        {selectedLog.sensorLitres != null
                          ? formatLitres(selectedLog.sensorLitres)
                          : 'No Sensor Rise'}
                      </Text>
                    </View>
                    <View style={s.inspectorItem}>
                      <Text style={s.inspectorLabel}>Variance</Text>
                      <Text
                        style={[
                          s.inspectorVal,
                          {
                            color:
                              selectedLog.varianceL == null
                                ? '#475569'
                                : Math.abs(selectedLog.varianceL) > 5
                                ? '#D97706'
                                : '#059669',
                          },
                        ]}
                      >
                        {selectedLog.varianceL != null
                          ? `${selectedLog.varianceL > 0 ? '+' : ''}${selectedLog.varianceL.toFixed(1)} L`
                          : '—'}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Receipt Image in Drawer */}
                {selectedLog.receiptUrl && (
                  <View style={s.inspectorSection}>
                    <View style={s.sectionTitleRow}>
                      <Ionicons name="image-outline" size={16} color="#475569" />
                      <Text style={s.sectionTitle}>Fuel Slip Photo</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleOpenReceipt(selectedLog.receiptUrl)}
                      activeOpacity={0.85}
                    >
                      <Image
                        source={{ uri: selectedLog.receiptUrl }}
                        style={s.modalReceiptImage}
                        resizeMode="cover"
                      />
                      <View style={s.zoomHintBar}>
                        <Ionicons name="expand-outline" size={14} color="#FFFFFF" />
                        <Text style={s.zoomHintText}>Tap to inspect full photo</Text>
                      </View>
                    </TouchableOpacity>
                  </View>
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}

      {/* 8. Fullscreen Photo Lightbox Modal */}
      {lightboxUrl && (
        <Modal
          visible={Boolean(lightboxUrl)}
          animationType="fade"
          transparent
          statusBarTranslucent
          onRequestClose={() => setLightboxUrl(null)}
        >
          <View style={s.lightboxOverlay}>
            <View style={[s.lightboxHeader, { paddingTop: Math.max(insets.top, 16) }]}>
              <Text style={s.lightboxTitle}>Fuel Slip Document</Text>
              <TouchableOpacity
                style={s.lightboxCloseBtn}
                onPress={() => setLightboxUrl(null)}
                hitSlop={12}
              >
                <Ionicons name="close" size={26} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
            <View style={s.lightboxImageContainer}>
              <Image
                source={{ uri: lightboxUrl }}
                style={s.lightboxImage}
                resizeMode="contain"
              />
            </View>
          </View>
        </Modal>
      )}

      <Modal visible={entryMode != null} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={closeEntry}>
        <View style={s.bottomSheetOverlay}>
          <View style={[s.actionModalCard, { maxHeight: '90%', paddingBottom: Math.max(insets.bottom, 24) }]}>
            <View style={s.modalHeaderRow}>
              <Text style={s.modalHeading}>Add fuel entry</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close fuel entry" disabled={entryBusy} onPress={closeEntry} hitSlop={8}>
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>

            <View style={s.entryTabs} accessibilityRole="tablist" accessibilityLabel="Fuel entry method">
              {[
                ['photo', 'Add bill photo', 'camera-outline'],
                ['manual', 'Enter by hand', 'create-outline'],
              ].map(([mode, label, icon]) => {
                const active = entryMode === mode;
                return (
                  <TouchableOpacity
                    key={mode}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active, disabled: entryBusy }}
                    disabled={entryBusy}
                    onPress={() => {
                      setEntryMode(mode);
                      if (mode === 'manual') {
                        setManualForm((form) => form.refuelTime ? form : { ...form, refuelTime: new Date().toISOString() });
                      }
                    }}
                    style={[s.entryTab, active && s.entryTabActive]}
                  >
                    <Ionicons name={icon} size={16} color={active ? '#24479C' : '#475569'} />
                    <Text style={[s.entryTabText, active && s.entryTabTextActive]}>{label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {entryMode === 'photo' ? (
              <ScrollView key="photo" keyboardShouldPersistTaps="handled" contentContainerStyle={s.entryForm}>
                <Text style={s.entryHint}>Take a photo or choose an existing fuel bill.</Text>
                {/* Vehicle Picker */}
                <SearchableTruckPicker
                  vehicles={vehicles}
                  selectedId={selectedTruckId}
                  onSelect={setSelectedTruckId}
                  label="Truck (optional)"
                  placeholder="Choose a truck"
                  disabled={entryBusy}
                  optional
                />

                {/* Fuel Type */}
                <View>
                  <Text style={s.inputLabel}>Fuel Type:</Text>
                  <View style={s.segmentedRow}>
                    <TouchableOpacity
                      style={[s.segmentBtn, fuelType === 'DIESEL' && s.segmentBtnActive]}
                      onPress={() => setFuelType('DIESEL')}
                    >
                      <Text style={[s.segmentText, fuelType === 'DIESEL' && s.segmentTextActive]}>Diesel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[s.segmentBtn, fuelType === 'ADBLUE' && s.segmentBtnActive]}
                      onPress={() => setFuelType('ADBLUE')}
                    >
                      <Text style={[s.segmentText, fuelType === 'ADBLUE' && s.segmentTextActive]}>DEF (AdBlue)</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Tank Status */}
                <View>
                  <Text style={s.inputLabel}>Tank Status:</Text>
                  <View style={s.segmentedRow}>
                    <TouchableOpacity
                      style={[s.segmentBtn, fillingType === 'FULL_TANK' && s.segmentBtnActive]}
                      onPress={() => setFillingType('FULL_TANK')}
                    >
                      <Text style={[s.segmentText, fillingType === 'FULL_TANK' && s.segmentTextActive]}>Full Tank</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[s.segmentBtn, fillingType === 'PARTIAL' && s.segmentBtnActive]}
                      onPress={() => setFillingType('PARTIAL')}
                    >
                      <Text style={[s.segmentText, fillingType === 'PARTIAL' && s.segmentTextActive]}>Partial Fill</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Upload Action Tiles */}
                <Text style={s.inputLabel}>Add Photos / Files:</Text>
                <View style={s.uploadTileRow}>
                  <TouchableOpacity style={s.uploadTile} onPress={pickCameraPhoto}>
                    <Ionicons name="camera" size={24} color="#1A56DB" />
                    <Text style={s.uploadTileText}>Camera</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={s.uploadTile} onPress={pickGalleryPhotos}>
                    <Ionicons name="images" size={24} color="#1A56DB" />
                    <Text style={s.uploadTileText}>Gallery (Multi)</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={s.uploadTile} onPress={pickDocumentFiles}>
                    <Ionicons name="document-attach" size={24} color="#1A56DB" />
                    <Text style={s.uploadTileText}>PDF / Files</Text>
                  </TouchableOpacity>
                </View>

                {/* Selected Files Preview */}
                {uploadFiles.length > 0 && (
                  <View style={s.filesPreviewBox}>
                    <Text style={s.filesPreviewTitle}>{uploadFiles.length} file(s) selected:</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      {uploadFiles.map((file, idx) => (
                        <View key={idx} style={s.fileThumbBox}>
                          <Image source={{ uri: file.uri }} style={s.fileThumbImg} />
                          <TouchableOpacity
                            style={s.fileRemoveBtn}
                            onPress={() => setUploadFiles((prev) => prev.filter((_, i) => i !== idx))}
                          >
                            <Ionicons name="close" size={14} color="#FFFFFF" />
                          </TouchableOpacity>
                        </View>
                      ))}
                    </ScrollView>
                  </View>
                )}

                {uploadError ? <Text style={s.errorText}>{uploadError}</Text> : null}

                {/* Submit Button */}
                <TouchableOpacity
                  style={[s.primarySubmitBtn, uploading && { opacity: 0.7 }]}
                  disabled={uploading}
                  onPress={submitManagerBillUpload}
                >
                  {uploading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={s.primarySubmitText}>
                      Upload {uploadFiles.length ? `(${uploadFiles.length})` : ''}
                    </Text>
                  )}
                </TouchableOpacity>
              </ScrollView>
            ) : (
              <ScrollView key="manual" keyboardShouldPersistTaps="handled" contentContainerStyle={s.entryForm}>
                <Text style={s.entryHint}>Enter the details from your fuel record.</Text>
                {/* Select Vehicle */}
                <SearchableTruckPicker
                  vehicles={vehicles}
                  selectedId={manualForm.vehicleId}
                  onSelect={(id) => setManualForm((p) => ({ ...p, vehicleId: id }))}
                  label="Truck *"
                  placeholder="Choose a truck"
                  disabled={entryBusy}
                />

                <View>
                  <SearchablePicker
                    options={driverOptions || []}
                    selectedId={manualForm.driverId}
                    onSelect={(id) => setManualForm((form) => ({ ...form, driverId: id }))}
                    label="Driver *"
                    placeholder="Choose a driver"
                    searchPlaceholder="Search drivers"
                    clearSearchLabel="Clear driver search"
                    emptyLabel={driverOptions ? 'No matching drivers' : driverLoadError ? 'Unable to load drivers' : 'Loading drivers…'}
                    icon="person-outline"
                    getLabel={driverName}
                    disabled={entryBusy}
                  />
                  {driverLoadError && (
                    <TouchableOpacity accessibilityRole="button" onPress={() => setDriverRequest((request) => request + 1)}>
                      <Text style={s.todayRetry}>Retry loading drivers</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Fuel Type & Filling Type */}
                <View style={s.formRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.inputLabel}>Fuel Type</Text>
                    <View style={s.segmentedRow}>
                      <TouchableOpacity
                        style={[s.segmentBtn, manualForm.fuelType === 'DIESEL' && s.segmentBtnActive]}
                        onPress={() => setManualForm((p) => ({ ...p, fuelType: 'DIESEL' }))}
                      >
                        <Text style={[s.segmentText, manualForm.fuelType === 'DIESEL' && s.segmentTextActive]}>Diesel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[s.segmentBtn, manualForm.fuelType === 'ADBLUE' && s.segmentBtnActive]}
                        onPress={() => setManualForm((p) => ({ ...p, fuelType: 'ADBLUE' }))}
                      >
                        <Text style={[s.segmentText, manualForm.fuelType === 'ADBLUE' && s.segmentTextActive]}>DEF</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={s.inputLabel}>Tank Status</Text>
                    <View style={s.segmentedRow}>
                      <TouchableOpacity
                        style={[s.segmentBtn, manualForm.fillingType === 'FULL_TANK' && s.segmentBtnActive]}
                        onPress={() => setManualForm((p) => ({ ...p, fillingType: 'FULL_TANK' }))}
                      >
                        <Text style={[s.segmentText, manualForm.fillingType === 'FULL_TANK' && s.segmentTextActive]}>Full</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[s.segmentBtn, manualForm.fillingType === 'PARTIAL' && s.segmentBtnActive]}
                        onPress={() => setManualForm((p) => ({ ...p, fillingType: 'PARTIAL' }))}
                      >
                        <Text style={[s.segmentText, manualForm.fillingType === 'PARTIAL' && s.segmentTextActive]}>Part</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>

                {/* Volume & Cost */}
                <View style={s.formRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.inputLabel}>Litres Filled *</Text>
                    <TextInput
                      style={s.formInput}
                      placeholder="e.g. 150.0"
                      placeholderTextColor="#94A3B8"
                      keyboardType="numeric"
                      value={manualForm.litres}
                      onChangeText={(val) => setManualForm((p) => ({ ...p, litres: val }))}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={s.inputLabel}>Rate / Litre (₹)</Text>
                    <TextInput
                      style={s.formInput}
                      placeholder={manualForm.amountInr ? 'From total cost' : 'e.g. 91.50'}
                      placeholderTextColor="#94A3B8"
                      keyboardType="numeric"
                      value={manualForm.amountInr ? '' : manualForm.rate}
                      editable={!manualForm.amountInr && !entryBusy}
                      onChangeText={(val) => setManualForm((p) => ({ ...p, rate: val }))}
                    />
                  </View>
                </View>

                {/* Total Amount & Odometer */}
                <View style={s.formRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.inputLabel}>Total Cost (₹)</Text>
                    <TextInput
                      style={s.formInput}
                      placeholder="e.g. 13725"
                      placeholderTextColor="#94A3B8"
                      keyboardType="numeric"
                      value={manualForm.amountInr}
                      onChangeText={(val) => setManualForm((p) => ({ ...p, amountInr: val }))}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={s.inputLabel}>Odometer (km)</Text>
                    <TextInput
                      style={s.formInput}
                      placeholder="e.g. 154200"
                      placeholderTextColor="#94A3B8"
                      keyboardType="numeric"
                      value={manualForm.odometerReading}
                      onChangeText={(val) => setManualForm((p) => ({ ...p, odometerReading: val }))}
                    />
                  </View>
                </View>

                {/* Station Name */}
                <View>
                  <Text style={s.inputLabel}>Petrol Pump / Station Name</Text>
                  <TextInput
                    style={s.formInput}
                    placeholder="e.g. Indian Oil, Asansol Highway"
                    placeholderTextColor="#94A3B8"
                    value={manualForm.stationName}
                    onChangeText={(val) => setManualForm((p) => ({ ...p, stationName: val }))}
                  />
                </View>

                <DateField
                  label="Refill date and time"
                  value={manualForm.refuelTime}
                  onChange={(refuelTime) => setManualForm((form) => ({ ...form, refuelTime }))}
                  disabled={entryBusy}
                />

                {manualError ? <Text style={s.errorText}>{manualError}</Text> : null}

                {/* Submit Button */}
                <TouchableOpacity
                  style={[s.primarySubmitBtn, manualSubmitting && { opacity: 0.7 }]}
                  disabled={manualSubmitting}
                  onPress={submitManualFuelLog}
                >
                  {manualSubmitting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={s.primarySubmitText}>Save Fuel Entry</Text>
                  )}
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 780,
    padding: 14,
    paddingBottom: 36,
    gap: 12,
  },

  // Search
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE4F1',
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 48,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 0,
  },

  addBillButton: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#1E4FBF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addBillText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  fuelFilters: {
    flexDirection: 'row',
    gap: 8,
  },
  fuelFilter: {
    flex: 1,
    minWidth: 0,
  },
  fuelFilterTrigger: {
    minHeight: 44,
    gap: 6,
    borderWidth: 1,
    borderColor: '#DCE4F1',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: '#FFFFFF',
  },
  fuelFilterActive: {
    backgroundColor: '#EAF1FF',
    borderColor: '#AFC5F1',
  },
  fuelFilterValue: {
    color: '#24479C',
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '700',
  },
  todayCard: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    padding: 12,
    backgroundColor: '#EDF3FF',
    borderColor: '#D2E0FA',
    borderWidth: 1,
    borderRadius: 14,
  },
  todayIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#DBE8FE',
    borderRadius: 11,
  },
  todayCopy: {
    flex: 1,
    minWidth: 138,
    gap: 2,
  },
  todayLabel: {
    color: '#425D89',
    fontSize: 12,
    fontWeight: '600',
  },
  todayAmount: {
    fontSize: 23,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: '#17233B',
  },
  todayVolume: {
    alignItems: 'flex-end',
    gap: 3,
    marginLeft: 'auto',
  },
  todayVolumeValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#17233B',
  },
  todayRetry: {
    fontSize: 13,
    fontWeight: '700',
    color: '#24479C',
    paddingVertical: 4,
  },
  todayLoader: {
    alignSelf: 'flex-start',
    marginTop: 3,
  },
  entryNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#E9F0FE',
  },
  entryNoticeText: {
    flex: 1,
    color: '#244379',
    fontSize: 13,
    fontWeight: '600',
  },
  historyHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  historyTitle: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '800',
    color: '#17233B',
  },
  adBlueLink: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  adBlueLinkText: {
    fontWeight: '700',
    color: '#24479C',
    fontSize: 12,
  },
  entryTabs: {
    flexDirection: 'row',
    padding: 3,
    gap: 4,
    borderRadius: 12,
    backgroundColor: '#F0F4FC',
  },
  entryTab: {
    flex: 1,
    minHeight: 43,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 9,
  },
  entryTabActive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#C6D7F4',
  },
  entryTabText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  entryTabTextActive: {
    color: '#24479C',
  },
  entryForm: {
    gap: 12,
    paddingVertical: 8,
  },
  entryHint: {
    fontSize: 13,
    color: '#475569',
  },

  // Cards
  fuelCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
    gap: 10,
    shadowColor: '#000000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  truckBlock: {
    gap: 3,
  },
  plateWrap: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  plateText: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontWeight: '800',
    fontSize: 14,
    color: '#0F172A',
  },
  modelText: {
    fontSize: 12,
    color: '#64748B',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateText: {
    fontSize: 12,
    color: '#64748B',
  },
  fillingTypeBadge: {
    marginLeft: 6,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  fillingTypeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
  },

  // Metrics
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
  },
  metricDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748B',
    marginBottom: 2,
    textTransform: 'uppercase',
  },
  metricValueGreen: {
    fontSize: 15,
    fontWeight: '800',
    color: '#059669',
  },
  metricValueDark: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  metricValueMuted: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },

  // Sensor strip
  sensorStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  sensorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sensorText: {
    fontSize: 12,
    color: '#475569',
  },
  sensorVal: {
    fontWeight: '700',
    color: '#0F172A',
  },
  variancePill: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  varianceLabel: {
    fontSize: 11,
    color: '#64748B',
  },
  varianceVal: {
    fontSize: 12,
    fontWeight: '800',
  },

  // Location
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  locationText: {
    flex: 1,
    fontSize: 12,
    color: '#334155',
    fontWeight: '500',
  },

  // Footer info
  footerInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  driverWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  driverText: {
    fontSize: 12,
    color: '#475569',
  },
  odoWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  odoText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },

  // Card Footer Actions
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
    marginTop: 2,
  },
  receiptThumbnailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  thumbnailImg: {
    width: 26,
    height: 26,
    borderRadius: 4,
    backgroundColor: '#E2E8F0',
  },
  receiptBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1A56DB',
  },
  noReceiptBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  noReceiptText: {
    fontSize: 11,
    color: '#94A3B8',
  },
  inspectDetailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 12,
    minHeight: 34,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
  },
  inspectDetailText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1A56DB',
  },

  // Loading & Empty
  loadingContainer: {
    paddingVertical: 60,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    color: '#64748B',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 32,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  resetFilterBtn: {
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: '#EFF6FF',
    borderRadius: 8,
  },
  resetFilterText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1A56DB',
  },

  // Inspector Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
    margin: 0,
    padding: 0,
  },
  bottomSheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
    margin: 0,
    padding: 0,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    marginBottom: 0,
    width: '100%',
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalPlate: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
  },
  closeModalBtn: {
    padding: 4,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  modalScroll: {
    paddingTop: 16,
    gap: 16,
  },
  inspectorSection: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  inspectorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  inspectorItem: {
    width: (SCREEN_WIDTH - 84) / 2,
    gap: 2,
  },
  inspectorItemFull: {
    width: '100%',
    gap: 2,
  },
  inspectorLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  inspectorVal: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalReceiptImage: {
    width: '100%',
    height: 180,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
  },
  zoomHintBar: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  zoomHintText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },

  // Lightbox
  lightboxOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
  },
  lightboxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  lightboxTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  lightboxCloseBtn: {
    padding: 6,
  },
  lightboxImageContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
  },
  lightboxImage: {
    width: SCREEN_WIDTH - 20,
    height: '90%',
  },

  // Action Modals & Bottom Sheets
  actionModalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    marginBottom: 0,
    width: '100%',
    padding: 20,
    gap: 12,
  },
  modalHeading: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalSub: {
    fontSize: 12,
    color: '#64748B',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 4,
  },
  pillBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  pillBtnActive: {
    backgroundColor: '#1A56DB',
    borderColor: '#1A56DB',
  },
  pillBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  pillBtnTextActive: {
    color: '#FFFFFF',
  },
  segmentedRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  segmentBtnActive: {
    backgroundColor: '#1A56DB',
    borderColor: '#1A56DB',
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  segmentTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  uploadTileRow: {
    flexDirection: 'row',
    gap: 10,
    marginVertical: 4,
  },
  uploadTile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 10,
    minHeight: 74,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#93C5FD',
    gap: 4,
  },
  uploadTileText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#1A56DB',
    textAlign: 'center',
    flexShrink: 1,
  },
  filesPreviewBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  filesPreviewTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  fileThumbBox: {
    width: 60,
    height: 60,
    borderRadius: 6,
    overflow: 'hidden',
    marginRight: 8,
    position: 'relative',
  },
  fileThumbImg: {
    width: '100%',
    height: '100%',
  },
  fileRemoveBtn: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 10,
    padding: 2,
  },
  primarySubmitBtn: {
    backgroundColor: '#1A56DB',
    paddingVertical: 13,
    paddingHorizontal: 16,
    minHeight: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  primarySubmitText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  formInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 40,
    fontSize: 13,
    color: '#0F172A',
  },
  formRow: {
    flexDirection: 'row',
    gap: 10,
  },
  errorText: {
    fontSize: 12,
    color: '#DC2626',
    fontWeight: '600',
  },
  successText: {
    fontSize: 12,
    color: '#16A34A',
    fontWeight: '600',
  },
});
