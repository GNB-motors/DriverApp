import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Pressable,
  ActivityIndicator,
  Modal,
  TextInput,
  Image,
  Alert,
  Platform,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackHeader } from '../../components/ui';
import { Skeleton } from '../../components/ui/Skeleton';
import { QuickEmptyActions } from '../components/OnboardingEmptyCard';
import { SearchableTruckPicker } from '../components/SearchableTruckPicker';
import { useManagerData } from '../context/ManagerDataContext';
import { useAuth } from '../../context/AuthContext';

const FILTER_OPTIONS = [
  { key: 'ALL', label: 'All Approvals', icon: 'layers-outline' },
  { key: 'DRIVER', label: 'Driver Bills & WhatsApp', icon: 'person-outline' },
  { key: 'OFFICE', label: 'Manager & Office', icon: 'briefcase-outline' },
  { key: 'FIELD_AGENT', label: 'Field Agent', icon: 'shield-checkmark-outline' },
  { key: 'TRIPS', label: 'Trip Authorizations', icon: 'navigate-outline' },
];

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
  const path = clean.startsWith('/') ? clean : `/${clean}`;
  const origin = API_BASE
    .replace(/\/app\/v\d+$/, '')
    .replace(/\/api$/, '')
    .replace(/\/v\d+$/, '');
  const root = path.startsWith('/api/') ? origin : API_BASE.replace(/\/v1$/, '');
  return `${root}${path}`;
}

/**
 * Extracts and normalizes all available photos (Fuel Bill, Odometer, Pump, Slip)
 * from any approval item schema (WhatsApp, Field Agent, Owner/Manager captures).
 */
function extractPhotos(item) {
  const photos = [];
  const add = (url, label, type) => {
    if (!url || typeof url !== 'string') return;
    const resolved = resolveImageUrl(url);
    if (resolved && !photos.some((p) => p.url === resolved)) {
      photos.push({ url: resolved, label, type });
    }
  };

  // 1. Direct explicit fields
  if (item.fuelImageUrl) add(item.fuelImageUrl, 'Fuel Bill', 'BILL');
  if (item.receiptPhotoUrl) add(item.receiptPhotoUrl, 'Fuel Bill', 'BILL');
  if (item.fuelSlipUrl) add(item.fuelSlipUrl, 'Fuel Slip', 'BILL');
  if (item.imageUrl) add(item.imageUrl, 'Fuel Bill', 'BILL');
  if (item.photoUrl) add(item.photoUrl, 'Fuel Bill', 'BILL');

  if (item.odometerImageUrl) add(item.odometerImageUrl, 'Odometer Photo', 'ODOMETER');
  if (item.meterPhotoUrl) add(item.meterPhotoUrl, 'Odometer Photo', 'ODOMETER');
  if (item.odometerUrl) add(item.odometerUrl, 'Odometer Photo', 'ODOMETER');
  if (item.odometerPhotoUrl) add(item.odometerPhotoUrl, 'Odometer Photo', 'ODOMETER');

  // 2. Photos Array (WhatsApp pipeline / general schema)
  if (Array.isArray(item.photos)) {
    item.photos.forEach((p, idx) => {
      const pUrl = typeof p === 'string' ? p : p?.url || p?.path;
      const kind = String(p?.kind || '').toLowerCase();
      const isOdo = kind === 'odometer' || kind === 'meter' || kind === 'dashboard';
      const label = isOdo
        ? 'Odometer Photo'
        : kind === 'pump'
        ? 'Pump Photo'
        : kind === 'bill'
        ? 'Bill Photo'
        : `Photo ${idx + 1}`;
      add(pUrl, label, isOdo ? 'ODOMETER' : 'BILL');
    });
  }

  // 3. Images Array
  if (Array.isArray(item.images)) {
    item.images.forEach((img, idx) => {
      const iUrl = typeof img === 'string' ? img : img?.url || img?.path;
      add(iUrl, `Photo ${idx + 1}`, 'BILL');
    });
  }

  // 4. Pages Array (Office bill captures)
  if (Array.isArray(item.pages)) {
    item.pages.forEach((page, idx) => {
      const pUrl = typeof page === 'string' ? page : page?.url || page?.path;
      add(pUrl, `Bill Page ${idx + 1}`, 'BILL');
    });
  }

  // 5. Office Capture thumbnail / endpoint fallback
  if (item.thumbnailUrl) {
    add(item.thumbnailUrl, 'Bill Photo', 'BILL');
  }
  if (item.approvalCategory === 'OFFICE' && photos.length === 0 && (item.id || item._id)) {
    add(`/api/fleet-view/bills/${encodeURIComponent(item.id || item._id)}/pages/0`, 'Bill Photo', 'BILL');
  }

  return photos;
}

function formatApprovalDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }) : null;
}

function ApprovalSkeleton({ deckMode }) {
  return (
    <View accessible accessibilityLabel="Loading approvals" accessibilityState={{ busy: true }} style={s.queue}>
      {Array.from({ length: deckMode ? 1 : 3 }, (_, index) => (
        <View key={index} style={[s.approvalCard, deckMode && s.deckCard]}>
          <View style={s.approvalHeading}>
            <Skeleton width={36} height={36} borderRadius={11} />
            <View style={s.approvalIdentity}>
              <Skeleton width="58%" height={18} />
              <Skeleton width="40%" height={12} />
            </View>
            <Skeleton width={72} height={22} />
          </View>
          <Skeleton width="54%" height={20} />
          {deckMode && <Skeleton style={s.receipt} borderRadius={12} />}
          <View style={s.factsStrip}>
            <Skeleton width="27%" height={30} />
            <Skeleton width="27%" height={30} />
          </View>
          {deckMode && (
            <View style={s.details}>
              <Skeleton width="74%" height={13} />
              <Skeleton width="62%" height={13} />
            </View>
          )}
          <Skeleton width={104} height={42} />
          <View style={s.actionsRow}>
            <Skeleton width="32%" height={46} borderRadius={10} />
            <Skeleton style={s.buttonGrow} height={46} borderRadius={10} />
          </View>
        </View>
      ))}
      {deckMode && <Skeleton height={48} borderRadius={12} />}
    </View>
  );
}

function ApprovalButton({ label, icon, onPress, variant = 'secondary', busy = false, disabled = false, expanded, style }) {
  const primary = variant === 'primary';
  const reject = variant === 'reject';
  const color = primary ? '#FFFFFF' : reject ? '#B42332' : '#24479C';
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, busy, expanded }}
      disabled={disabled || busy}
      onPress={onPress}
      activeOpacity={0.8}
      style={[s.approvalButton, primary && s.primaryButton, reject && s.rejectButton, (disabled || busy) && s.disabledButton, style]}
    >
      {busy ? <ActivityIndicator color={color} size="small" /> : (
        <>
          <Ionicons name={icon} size={16} color={color} />
          <Text style={[s.approvalButtonText, { color }]}>{label}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

function ApprovalCard({ item, deckMode, token, busy, onPhoto, onApprove, onReject, onLink, onRevoke }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const isTrip = item.approvalCategory === 'TRIPS';
  const isOffice = item.approvalCategory === 'OFFICE';
  const canApprove = item.approvalCategory === 'WHATSAPP' || item.approvalCategory === 'FIELD_AGENT';
  const showReceipt = deckMode && !isTrip;
  const date = formatApprovalDate(item.date);
  const station = typeof item.stationText === 'object' ? item.stationText?.name : item.stationText;
  const showBillButton = !isTrip && !deckMode && (Boolean(item.billPhoto) || !item.photos.length);
  const facts = [
    item.litres != null && ['Volume', `${Number(item.litres).toLocaleString('en-IN', { maximumFractionDigits: 1 })} L`],
    item.rate != null && ['Rate', `₹${item.rate}/L`],
    item.litres != null && item.fuelType && ['Fuel', item.fuelType],
  ].filter(Boolean);
  const details = [
    ['Uploaded by', item.uploaderText],
    ['Driver', item.driverText],
    ['Odometer', item.odometer != null && `${Number(item.odometer).toLocaleString('en-IN')} km${item.odoSource ? ` (${item.odoSource})` : ''}`],
    ['Date and time', date],
  ].filter(([, value]) => value);

  return (
    <View style={[s.approvalCard, deckMode && s.deckCard]}>
      <View style={s.approvalHeading}>
        <View style={s.approvalIcon}>
          <Ionicons name={item.categoryIcon} size={18} color="#3156A3" />
        </View>
        <View style={s.approvalIdentity}>
          <Text style={s.plateText}>{item.plate}</Text>
          <Text style={s.approvalSource}>{item.categoryLabel}</Text>
        </View>
        {item.amount != null && (
          <Text style={s.approvalAmount}>₹{Number(item.amount).toLocaleString('en-IN')}</Text>
        )}
      </View>

      {(item.certaintyLabel || station) && (
        <View style={s.contextRow}>
          {item.certaintyLabel && (
            <View style={s.certaintyChip}>
              <Text style={s.certaintyText}>{item.certaintyLabel}</Text>
            </View>
          )}
          {station && (
            <View style={s.station}>
              <Ionicons name="location-outline" size={15} color="#4C6289" />
              <Text style={s.stationText}>{station}</Text>
            </View>
          )}
        </View>
      )}

      {showReceipt && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={item.billPhoto?.url ? 'Open bill photo' : 'Open attachments'}
          onPress={() => onPhoto(item, 'BILL')}
          style={s.receipt}
          activeOpacity={0.85}
        >
          {item.billPhoto?.url ? (
            <>
              <Image
                source={{ uri: item.billPhoto.url, headers: token ? { Authorization: `Bearer ${token}` } : undefined }}
                style={s.receiptImage}
                resizeMode="contain"
              />
              <View style={s.receiptExpand}>
                <Ionicons name="expand-outline" color="#24479C" size={17} />
              </View>
            </>
          ) : (
            <View style={s.receiptEmpty}>
              <Ionicons name="receipt-outline" color="#54709E" size={30} />
              <Text style={s.approvalButtonText}>Open attachments</Text>
            </View>
          )}
        </TouchableOpacity>
      )}

      {facts.length > 0 && (
        <View style={s.factsStrip}>
          {facts.map(([label, value]) => (
            <View key={label} style={s.fact}>
              <Text style={s.factLabel}>{label}</Text>
              <Text style={s.factValue}>{value}</Text>
            </View>
          ))}
        </View>
      )}

      {item.reviewReasons && (
        <View style={s.reviewNote}>
          <Ionicons name="information-circle-outline" size={18} color="#3156A3" />
          <View style={s.noteCopy}>
            <Text style={s.noteTitle}>Review note</Text>
            <Text style={s.noteText}>{item.reviewReasons}</Text>
          </View>
        </View>
      )}

      {((deckMode || detailsOpen) && details.length > 0) && (
        <View style={s.details}>
          {details.map(([label, value]) => (
            <View key={label} style={s.detailRow}>
              <Text style={s.detailLabel}>{label}</Text>
              <Text style={s.detailValue}>{value}</Text>
            </View>
          ))}
        </View>
      )}

      {(showBillButton || item.odometerPhoto || (!deckMode && details.length > 0)) && (
        <View style={s.toolsRow}>
          {showBillButton && (
            <ApprovalButton label={item.billPhoto ? 'Bill photo' : 'Attachments'} icon="receipt-outline" onPress={() => onPhoto(item, 'BILL')} />
          )}
          {item.odometerPhoto && (
            <ApprovalButton label="Odometer photo" icon="speedometer-outline" onPress={() => onPhoto(item, 'ODOMETER')} />
          )}
          {!deckMode && details.length > 0 && (
            <ApprovalButton label={detailsOpen ? 'Hide details' : 'Details'} icon={detailsOpen ? 'chevron-up' : 'chevron-down'} expanded={detailsOpen} onPress={() => setDetailsOpen((open) => !open)} />
          )}
        </View>
      )}

      <View style={s.actionsRow}>
        {canApprove && (
          <>
            <ApprovalButton label="Reject" icon="close" variant="reject" disabled={busy} onPress={() => onReject(item)} />
            <ApprovalButton
              label={item.approvalCategory === 'WHATSAPP' ? 'Approve & Save' : 'Approve'}
              icon="checkmark"
              variant="primary"
              busy={busy}
              onPress={() => onApprove(item)}
              style={s.buttonGrow}
            />
          </>
        )}
        {isOffice && <ApprovalButton label="Confirm & Link Truck" icon="link-outline" variant="primary" busy={busy} onPress={() => onLink(item)} style={s.buttonGrow} />}
        {isTrip && <ApprovalButton label="Revoke Approval" icon="arrow-undo-outline" busy={busy} onPress={() => onRevoke(item)} style={s.buttonGrow} />}
      </View>
    </View>
  );
}

export default function ApprovalsScreen({ navigation, route = {} }) {
  const insets = useSafeAreaInsets();
  const { token } = useAuth();
  const { service, branchId, data: managerData } = useManagerData();

  // Active filter & Triage deck index (R09)
  const [filter, setFilter] = useState(route?.params?.filter || 'ALL');
  const [showFilterPicker, setShowFilterPicker] = useState(false);
  const [deckMode, setDeckMode] = useState(true);
  const [deckIndex, setDeckIndex] = useState(0);
  const queueScroll = useRef(null);

  useEffect(() => setDeckIndex(0), [filter, branchId]);

  useEffect(() => {
    if (route?.params?.filter) {
      setFilter(route.params.filter);
    }
  }, [route?.params?.filter]);

  // Data states
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionBusyId, setActionBusyId] = useState(null);

  // Queues
  const [whatsappItems, setWhatsappItems] = useState([]);
  const [officeItems, setOfficeItems] = useState([]);
  const [fieldAgentItems, setFieldAgentItems] = useState([]);
  const [tripItems, setTripItems] = useState([]);
  const [counts, setCounts] = useState({
    whatsapp: 0,
    office: 0,
    fieldAgent: 0,
    trips: 0,
    total: 0,
  });

  // Photo Viewer Lightbox state
  const [photoViewer, setPhotoViewer] = useState({
    open: false,
    loading: false,
    item: null,
    photos: [],
    activeIndex: 0,
  });

  // Modals
  const [rejectModal, setRejectModal] = useState({ open: false, type: null, id: null, reason: '' });
  const [linkTruckModal, setLinkTruckModal] = useState({ open: false, captureId: null, vehicleId: '', currentTruck: '' });
  const [uploadBillModal, setUploadBillModal] = useState(false);
  const [whatsappChatModal, setWhatsappChatModal] = useState(false);

  // Upload Fuel Bill state
  const [uploadFiles, setUploadFiles] = useState([]);
  const [selectedTruckId, setSelectedTruckId] = useState('');
  const [fuelType, setFuelType] = useState('DIESEL');
  const [fillingType, setFillingType] = useState('FULL_TANK');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState('');

  // Bulk WhatsApp Chat Upload state
  const [chatZipFile, setChatZipFile] = useState(null);
  const [chatUploading, setChatUploading] = useState(false);
  const [chatUploadPercent, setChatUploadPercent] = useState(0);
  const [chatJobStatus, setChatJobStatus] = useState(null);
  const chatPollTimer = useRef(null);

  // Vehicles for selection
  const vehicles = useMemo(() => {
    return Array.isArray(managerData?.vehicles) ? managerData.vehicles : [];
  }, [managerData]);

  // Load approvals from all 4 queues
  const loadApprovals = useCallback(async (isRefresh = false) => {
    if (!service) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    const bId = branchId === 'all' ? undefined : branchId;

    try {
      const [
        waRes,
        waCountsRes,
        officeRes,
        faRes,
        faCountsRes,
        tripRes,
      ] = await Promise.allSettled([
        service.whatsappDrafts({ status: 'READY', limit: 50 }, bId),
        service.whatsappDraftCounts(bId),
        service.officeBillCaptures({ status: 'pending', limit: 50 }, bId),
        service.fieldAgentApprovals({ status: 'PENDING', limit: 50 }, bId),
        service.fieldAgentApprovalCounts(bId),
        service.tripApprovals({ limit: 50 }, bId),
      ]);

      // 1. WhatsApp Drafts
      let waList = waRes.status === 'fulfilled' ? (waRes.value?.items || waRes.value?.data || []) : [];
      const waCount = waCountsRes.status === 'fulfilled' ? (waCountsRes.value?.READY ?? waList.length) : waList.length;

      // Prefetch presigned image URLs for WhatsApp drafts that lack fuelImageUrl in the list
      if (Array.isArray(waList) && waList.length > 0) {
        const needsHydration = waList.filter(
          (d) => (d._id || d.id) && !d.fuelImageUrl && (d.documentId || !d.photos || d.photos.length === 0)
        );
        if (needsHydration.length > 0) {
          try {
            const hydrationResults = await Promise.allSettled(
              needsHydration.slice(0, 15).map((d) => service.whatsappDraft(d._id || d.id, bId))
            );
            hydrationResults.forEach((hRes, idx) => {
              if (hRes.status === 'fulfilled' && hRes.value) {
                const detailed = hRes.value?.data || hRes.value;
                const targetId = String(needsHydration[idx]._id || needsHydration[idx].id);
                const itemIdx = waList.findIndex((it) => String(it._id || it.id) === targetId);
                if (itemIdx >= 0) {
                  waList[itemIdx] = { ...waList[itemIdx], ...detailed };
                }
              }
            });
          } catch {
            // non-fatal prefetch error
          }
        }
      }
      setWhatsappItems(Array.isArray(waList) ? waList : []);

      // 2. Owner & Manager (Office bills)
      const officeList = officeRes.status === 'fulfilled' ? (officeRes.value?.captures || officeRes.value?.data || []) : [];
      const officeCount = officeRes.status === 'fulfilled' ? (officeRes.value?.total ?? officeList.length) : officeList.length;
      setOfficeItems(Array.isArray(officeList) ? officeList : []);

      // 3. Field Agent
      const faList = faRes.status === 'fulfilled' ? (faRes.value?.data || faRes.value?.items || []) : [];
      const faCount = faCountsRes.status === 'fulfilled' ? (faCountsRes.value?.PENDING ?? faList.length) : faList.length;
      setFieldAgentItems(Array.isArray(faList) ? faList : []);

      // 4. Trip Approvals
      const tripList = tripRes.status === 'fulfilled' ? (tripRes.value?.items || tripRes.value?.data || []) : [];
      const tripCount = tripRes.status === 'fulfilled' ? (tripRes.value?.total ?? tripList.length) : tripList.length;
      setTripItems(Array.isArray(tripList) ? tripList : []);

      const driverOfficeCount = officeList.filter((it) => {
        const role = String(it.uploadedBy?.role || it.uploaderRole || it.uploadedByRole || '').toUpperCase();
        return role === 'DRIVER';
      }).length;
      const driverCount = waCount + driverOfficeCount;

      setCounts({
        driver: driverCount,
        whatsapp: waCount,
        office: officeCount,
        fieldAgent: faCount,
        trips: tripCount,
        total: waCount + officeCount + faCount + tripCount,
      });
    } catch {
      // keep fallback
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [service, branchId]);

  useEffect(() => {
    loadApprovals();
  }, [loadApprovals]);

  // Combined and sorted list with FULL dynamic metadata extraction matching the website
  const displayItems = useMemo(() => {
    const list = [];

    // ── 1. WHATSAPP & DRIVER DRAFTS ──
    if (filter === 'ALL' || filter === 'DRIVER' || filter === 'WHATSAPP') {
      whatsappItems.forEach((item) => {
        const photos = extractPhotos({ ...item, approvalCategory: 'WHATSAPP' });

        // Plate extraction (website parity: vehicleId.registrationNumber, vehicleReg, truck.plate, plateText, fuelOcr)
        const plate =
          item.vehicleId?.registrationNumber ||
          item.vehicleReg ||
          item.truck?.plate ||
          item.plateText ||
          item.fuelOcr?.data?.vehicleNumber ||
          item.vehicleNumber ||
          item.registrationNumber ||
          item.truck?.candidates?.[0]?.registrationNumber ||
          item.truck?.candidates?.[0]?.plate ||
          'Unidentified Truck';

        // Certainty chip
        let certaintyLabel = null;
        if (item.market === true || item.truck?.status === 'MARKET') {
          certaintyLabel = 'Market Truck';
        } else if (item.truck?.bucket === 'EXACT' || item.truck?.status === 'EXACT') {
          certaintyLabel = 'Plate Verified';
        } else if (item.truck?.status === 'PREDICTED_LIKELY' || item.truck?.level === 'likely') {
          certaintyLabel = 'Likely Match';
        } else if (item.truck?.candidates?.length > 0) {
          certaintyLabel = 'Possible Match';
        } else if (plate === 'Unidentified Truck') {
          certaintyLabel = 'Truck Not Found';
        }

        // Uploaded by / Sender
        const senderObj = item.sender || item.userId;
        const senderName = typeof senderObj === 'object' && senderObj
          ? [senderObj.firstName, senderObj.lastName].filter(Boolean).join(' ') || senderObj.name
          : (typeof senderObj === 'string' ? senderObj : null);
        const senderPhone = item.phoneE164 || item.waId || (typeof senderObj === 'object' ? senderObj?.phone : null);
        const uploaderText = senderName
          ? `${senderName}${senderPhone ? ` (${senderPhone})` : ''}`
          : (senderPhone ? `WhatsApp: ${senderPhone}` : 'Driver via WhatsApp');

        // Driver (Assigned or reported)
        const assigned = item.driverAssigned?.name;
        const driverText = assigned
          ? `${assigned} · Assigned Driver`
          : (item.driver?.name || [item.driver?.firstName, item.driver?.lastName].filter(Boolean).join(' ') || item.driverName || null);

        // Station / Pump
        const stationText = item.pump?.name || item.stationName || item.fuelOcr?.data?.location || null;

        // Litres & Amount & Rate
        const litres = item.litres ?? item.litresRead?.pump ?? item.litresRead?.captionGiven ?? item.litresRead?.reply ?? null;
        const amount = item.amount ?? null;
        const rate = item.rate ?? (amount && litres ? (amount / litres).toFixed(2) : null);

        // Odometer
        const odometer = item.odometerReading ?? item.odometerKm ?? item.kmSinceLastFill?.odometer ?? null;
        const odoSource = item.odometerSource || (item.odometerPhotoProvided ? 'PHOTO' : null);

        // Date & Review reasons
        const date = item.billDatetime || item.time?.value || item.createdAt;
        const reviewReasons = Array.isArray(item.pipelineReasons) && item.pipelineReasons.length > 0
          ? item.pipelineReasons.join('; ')
          : (item.pipelineReason || item.rejectReason || null);

        list.push({
          ...item,
          approvalCategory: 'WHATSAPP',
          categoryLabel: 'WhatsApp',
          categoryIcon: 'chatbubbles-outline',
          id: item._id || item.id,
          plate,
          certaintyLabel,
          uploaderText,
          driverText,
          stationText,
          litres,
          amount,
          rate,
          fuelType: item.fuelType || 'DIESEL',
          odometer,
          odoSource,
          date,
          reviewReasons,
          photos,
          billPhoto: photos.find((p) => p.type === 'BILL') || null,
          odometerPhoto: photos.find((p) => p.type === 'ODOMETER') || null,
        });
      });
    }

    // ── 2. OWNER & MANAGER (OFFICE BILLS) ──
    if (filter === 'ALL' || filter === 'OFFICE' || filter === 'MANAGER' || filter === 'DRIVER') {
      officeItems.forEach((item) => {
        const uploaderObj = item.uploadedBy;
        const uploaderRole = typeof uploaderObj === 'object' && uploaderObj?.role
          ? uploaderObj.role
          : item.uploaderRole || item.uploadedByRole || 'Manager';
        const isDriverUpload = String(uploaderRole).toUpperCase() === 'DRIVER';
        if (filter === 'DRIVER' && !isDriverUpload) return;
        if ((filter === 'OFFICE' || filter === 'MANAGER') && isDriverUpload) return;
        const ocr = item.ocr || {};
        const photos = extractPhotos({ ...item, approvalCategory: 'OFFICE' });

        // Plate extraction (website parity: officeBill.js chosenPlate)
        const chosenPlate =
          item.link?.registrationNumber ||
          item.vehicleHint ||
          item.suggestion?.candidates?.[0]?.registrationNumber ||
          item.suggestion?.candidates?.[0]?.plate ||
          ocr.vehicleNumber ||
          ocr.registrationNumber ||
          ocr.vehicleNo ||
          item.vehicleNumber ||
          item.vehicleReg ||
          item.registrationNumber;
        const plate = chosenPlate || 'Unassigned Truck';

        // Match status chip
        let certaintyLabel = null;
        if (item.link?.registrationNumber) {
          certaintyLabel = 'Confirmed Link';
        } else if (['MARKET_TRUCK', 'NO_TRUCK_WITH_THESE_DIGITS'].includes(item.suggestion?.askReason)) {
          certaintyLabel = 'Market Truck?';
        } else if (item.suggestion?.candidates?.[0]) {
          const score = Number(item.suggestion.candidates[0].score);
          if (score >= 80 || score >= 0.8) {
            certaintyLabel = 'Strong Match';
          } else {
            certaintyLabel = 'Possible Match';
          }
        } else {
          certaintyLabel = 'Needs Truck Link';
        }

        // Uploaded by identity (name and role)
        const roleDisplay = uploaderRole.charAt(0).toUpperCase() + uploaderRole.slice(1).toLowerCase();
        const uploaderName = typeof uploaderObj === 'object' && uploaderObj
          ? [uploaderObj.firstName, uploaderObj.lastName].filter(Boolean).join(' ') || uploaderObj.name || uploaderObj.fullName
          : (typeof uploaderObj === 'string' ? uploaderObj : null);
        const uploaderText = uploaderName
          ? `${uploaderName} · ${roleDisplay}`
          : (item.uploaderName || item.uploadedByName || `${roleDisplay} Upload`);

        // Station & Fuel metrics
        const stationText = ocr.pump ?? ocr.station ?? item.pump ?? item.stationName ?? null;
        const litres = ocr.litres ?? ocr.fuelLitres ?? item.litres ?? null;
        const amount = ocr.amount ?? ocr.totalCost ?? item.amount ?? null;
        const rate = ocr.rate ?? (amount && litres ? (amount / litres).toFixed(2) : null);
        const fuelType = ocr.fuelType || item.fuelType || item.kind || 'DIESEL';
        const odometer = ocr.odometerReading ?? item.odometer ?? null;
        const date = item.suggestion?.photo?.date ?? ocr.printedDate ?? ocr.date ?? item.createdAt;

        list.push({
          ...item,
          approvalCategory: 'OFFICE',
          categoryLabel: 'Owner & Manager',
          categoryIcon: 'briefcase-outline',
          id: item._id || item.id,
          plate,
          certaintyLabel,
          uploaderText,
          driverText: null,
          stationText,
          litres,
          amount,
          rate,
          fuelType,
          odometer,
          odoSource: odometer != null ? 'OCR' : null,
          date,
          reviewReasons: item.suggestion?.askReason ? `Review reason: ${item.suggestion.askReason.replace(/_/g, ' ')}` : null,
          photos,
          billPhoto: photos.find((p) => p.type === 'BILL') || null,
          odometerPhoto: photos.find((p) => p.type === 'ODOMETER') || null,
        });
      });
    }

    // ── 3. FIELD AGENT FUEL LOGS ──
    if (filter === 'ALL' || filter === 'FIELD_AGENT') {
      fieldAgentItems.forEach((item) => {
        const agent = item.loggedBy || item.agentId || {};
        const agentName = typeof agent === 'object'
          ? [agent.firstName, agent.lastName].filter(Boolean).join(' ') || agent.name
          : (typeof agent === 'string' ? agent : 'Field Agent');
        const uploaderText = `${agentName} · Field Agent`;

        const photos = extractPhotos({ ...item, approvalCategory: 'FIELD_AGENT' });
        const plate = item.vehicleId?.registrationNumber || item.registrationNumber || item.vehicleNumber || 'No Plate';

        let certaintyLabel = null;
        if (item.reviewStatus === 'NEEDS_REVIEW') {
          certaintyLabel = 'Check Bill';
        } else {
          certaintyLabel = 'Read OK';
        }

        const litres = item.litres ?? item.quantity ?? null;
        const amount = item.totalAmount ?? item.amount ?? null;
        const rate = amount && litres ? (amount / litres).toFixed(2) : null;
        const stationText = item.location || item.pumpName || item.stationName || null;

        list.push({
          ...item,
          approvalCategory: 'FIELD_AGENT',
          categoryLabel: 'Field Agent',
          categoryIcon: 'person-outline',
          id: item._id || item.id,
          plate,
          certaintyLabel,
          uploaderText,
          driverText: item.driverName ? `Driver: ${item.driverName}` : null,
          stationText,
          litres,
          amount,
          rate,
          fuelType: item.fuelType || 'DIESEL',
          odometer: item.odometerReading ?? null,
          odoSource: item.odometerReading != null ? 'Meter' : null,
          date: item.refuelTime || item.createdAt,
          reviewReasons: Array.isArray(item.reviewReasons) ? item.reviewReasons.join(', ') : null,
          photos,
          billPhoto: photos.find((p) => p.type === 'BILL') || null,
          odometerPhoto: photos.find((p) => p.type === 'ODOMETER') || null,
        });
      });
    }

    // ── 4. TRIP APPROVALS ──
    if (filter === 'ALL' || filter === 'TRIPS') {
      tripItems.forEach((item) => {
        const vReg = item.vehicle?.registrationNumber || item.vehicleNumber || 'Vehicle Detour';
        const dName = item.driver?.name || item.driverName || 'Driver';
        const placeName = item.place?.name || item.placeSpec?.kind || item.type || 'Detour Authorised';

        list.push({
          ...item,
          approvalCategory: 'TRIPS',
          categoryLabel: 'Trip Approval',
          categoryIcon: 'navigate-outline',
          id: item._id || item.id,
          plate: vReg,
          certaintyLabel: item.status || 'Active',
          uploaderText: `Driver Visit: ${dName}`,
          driverText: dName,
          stationText: placeName,
          litres: null,
          amount: null,
          rate: null,
          fuelType: null,
          odometer: null,
          odoSource: null,
          date: item.createdAt || item.window?.from,
          reviewReasons: item.reason || null,
          photos: [],
          billPhoto: null,
          odometerPhoto: null,
        });
      });
    }

    // Sort newest first
    return list.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  }, [filter, whatsappItems, officeItems, fieldAgentItems, tripItems]);

  // Open photo viewer with on-demand fallback fetch if photos are not yet preloaded
  const openPhotoViewer = async (item, preferredTypeOrIndex = 0) => {
    let photos = item.photos || [];

    // If photos are empty, dynamically fetch full detail from backend (WhatsApp or document)
    if (photos.length === 0 && (item.approvalCategory === 'WHATSAPP' || item.documentId)) {
      setPhotoViewer({
        open: true,
        loading: true,
        item,
        photos: [],
        activeIndex: 0,
      });

      try {
        const bId = branchId === 'all' ? undefined : branchId;
        const res = await service.whatsappDraft(item.id, bId);
        const detailed = res?.data || res;
        if (detailed) {
          const fullItem = { ...item, ...detailed };
          photos = extractPhotos({ ...fullItem, approvalCategory: 'WHATSAPP' });
          // Update item in whatsappItems so future taps are instant
          setWhatsappItems((prev) =>
            prev.map((it) => (String(it._id || it.id) === String(item.id) ? { ...it, ...fullItem } : it))
          );
        }
      } catch {
        // non-fatal
      }
    }

    let index = 0;
    if (preferredTypeOrIndex === 'ODOMETER') {
      const odoIdx = photos.findIndex((p) => p.type === 'ODOMETER');
      if (odoIdx >= 0) index = odoIdx;
    } else if (typeof preferredTypeOrIndex === 'number' && preferredTypeOrIndex >= 0 && preferredTypeOrIndex < photos.length) {
      index = preferredTypeOrIndex;
    }

    setPhotoViewer({
      open: true,
      loading: false,
      item,
      photos,
      activeIndex: index,
    });
  };

  // Action handlers
  const handleApprove = async (item) => {
    setActionBusyId(item.id);
    const bId = branchId === 'all' ? undefined : branchId;
    try {
      if (item.approvalCategory === 'WHATSAPP') {
        await service.whatsappPublishDraft(item.id, {}, bId);
        Alert.alert('Approved', `WhatsApp fuel bill for ${item.plate} approved.`);
      } else if (item.approvalCategory === 'FIELD_AGENT') {
        await service.fieldAgentApprove([item.id], bId);
        Alert.alert('Approved', `Field agent fuel log for ${item.plate} approved.`);
      }
      if (photoViewer.open) {
        setPhotoViewer({ open: false, loading: false, item: null, photos: [], activeIndex: 0 });
      }
      loadApprovals(true);
    } catch (e) {
      Alert.alert('Error', e?.message || 'Could not approve item.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleOpenReject = (item) => {
    if (photoViewer.open) {
      setPhotoViewer({ open: false, loading: false, item: null, photos: [], activeIndex: 0 });
    }
    setRejectModal({
      open: true,
      type: item.approvalCategory,
      id: item.id,
      reason: '',
    });
  };

  const submitReject = async () => {
    const { type, id, reason } = rejectModal;
    if (!id) return;
    setRejectModal({ open: false, type: null, id: null, reason: '' });
    setActionBusyId(id);
    const bId = branchId === 'all' ? undefined : branchId;
    try {
      if (type === 'WHATSAPP') {
        await service.whatsappRejectDraft(id, reason.trim() || 'Rejected by manager', bId);
        Alert.alert('Rejected', 'WhatsApp bill rejected.');
      } else if (type === 'FIELD_AGENT') {
        await service.fieldAgentReject([id], reason.trim() || 'Rejected by manager', bId);
        Alert.alert('Rejected', 'Field agent fuel upload rejected.');
      }
      loadApprovals(true);
    } catch (e) {
      Alert.alert('Error', e?.message || 'Could not reject item.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleOpenLinkTruck = (item) => {
    if (photoViewer.open) {
      setPhotoViewer({ open: false, loading: false, item: null, photos: [], activeIndex: 0 });
    }
    setLinkTruckModal({
      open: true,
      captureId: item.id,
      vehicleId: '',
      currentTruck: item.plate,
    });
  };

  const submitLinkTruck = async () => {
    const { captureId, vehicleId } = linkTruckModal;
    if (!captureId || !vehicleId) {
      Alert.alert('Select Truck', 'Please choose a vehicle to link this bill.');
      return;
    }
    setLinkTruckModal({ open: false, captureId: null, vehicleId: '', currentTruck: '' });
    setActionBusyId(captureId);
    const bId = branchId === 'all' ? undefined : branchId;
    try {
      await service.officeBillConfirm([{ captureId, vehicleId }], bId);
      Alert.alert('Success', 'Bill linked to vehicle successfully.');
      loadApprovals(true);
    } catch (e) {
      Alert.alert('Error', e?.message || 'Could not link vehicle to bill.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRevokeTrip = (item) => {
    Alert.alert('Revoke Trip Approval', `Are you sure you want to revoke approval for ${item.plate}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Revoke',
        onPress: async () => {
          setActionBusyId(item.id);
          const bId = branchId === 'all' ? undefined : branchId;
          try {
            await service.tripApprovalRevoke(item.id, bId);
            Alert.alert('Revoked', 'Trip approval revoked.');
            loadApprovals(true);
          } catch (e) {
            Alert.alert('Error', e?.message || 'Could not revoke trip approval.');
          } finally {
            setActionBusyId(null);
          }
        },
      },
    ]);
  };

  // Upload Fuel Bill Picker actions
  const pickCameraPhoto = async () => {
    try {
      const res = await ImagePicker.launchCameraAsync({
        quality: 0.85,
        mediaTypes: ['images'],
      });
      if (!res.canceled && res.assets && res.assets.length > 0) {
        setUploadFiles((prev) => [...prev, ...res.assets]);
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
        setUploadFiles((prev) => [...prev, ...res.assets]);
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
        setUploadFiles((prev) => [...prev, ...res.assets]);
      }
    } catch {
      Alert.alert('File Error', 'Could not pick files.');
    }
  };

  const submitManagerBillUpload = async () => {
    if (!uploadFiles.length) {
      setUploadError('Please take a photo or select at least one bill image.');
      return;
    }
    setUploading(true);
    setUploadError('');
    setUploadSuccess('');
    const bId = branchId === 'all' ? undefined : branchId;

    try {
      if (uploadFiles.length === 1 && selectedTruckId) {
        // Single confirmed bill upload
        await service.uploadBillPhoto(
          uploadFiles[0],
          {
            vehicleId: selectedTruckId,
            fuelType,
            fillingType,
          },
          bId
        );
        setUploadSuccess('Bill uploaded & saved successfully!');
      } else {
        // Bulk or multiple captures to office queue
        const vehicle = vehicles.find((v) => (v.id || v._id) === selectedTruckId);
        const truckPlate = vehicle?.registrationNumber || '';
        for (let i = 0; i < uploadFiles.length; i++) {
          const clientId = `upload-${Date.now()}-${i}`;
          await service.uploadBillCapture(uploadFiles[i], clientId, { truck: truckPlate, kind: fuelType }, bId);
        }
        setUploadSuccess(`${uploadFiles.length} bill(s) uploaded to Owner & Manager queue!`);
      }
      setUploadFiles([]);
      loadApprovals(true);
      setTimeout(() => {
        setUploadBillModal(false);
        setUploadSuccess('');
      }, 1500);
    } catch (err) {
      setUploadError(err?.message || 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  // Bulk WhatsApp Chat Export Picker
  const pickZipFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'],
        copyToCacheDirectory: true,
      });
      if (!res.canceled && res.assets && res.assets.length > 0) {
        setChatZipFile(res.assets[0]);
      }
    } catch {
      Alert.alert('Error', 'Could not select zip file.');
    }
  };

  const submitWhatsappChatUpload = async () => {
    if (!chatZipFile) {
      Alert.alert('Select File', 'Please select a WhatsApp chat export .zip file first.');
      return;
    }
    setChatUploading(true);
    setChatUploadPercent(0);
    setChatJobStatus('Uploading chat archive to server…');

    try {
      const res = await service.uploadWhatsappExport(chatZipFile, (progressEvent) => {
        if (progressEvent.total) {
          const pct = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setChatUploadPercent(pct);
        }
      });

      const jobId = res?.jobId || res?.data?.jobId;
      if (jobId) {
        setChatJobStatus('Chat uploaded! Processing media and fuel receipts on server…');
        let pollCount = 0;
        chatPollTimer.current = setInterval(async () => {
          pollCount += 1;
          try {
            const job = await service.getChatExportJob(jobId);
            if (job?.status === 'completed' || job?.completed || pollCount > 30) {
              clearInterval(chatPollTimer.current);
              setChatUploading(false);
              setChatJobStatus(`Completed! ${job?.photosTotal || 0} photos processed.`);
              loadApprovals(true);
              Alert.alert('Import Complete', 'WhatsApp chat imported successfully! Check WhatsApp Approvals tab.');
            } else if (job?.status === 'failed') {
              clearInterval(chatPollTimer.current);
              setChatUploading(false);
              setChatJobStatus('Import completed with partial logs.');
              loadApprovals(true);
            }
          } catch {
            if (pollCount > 10) {
              clearInterval(chatPollTimer.current);
              setChatUploading(false);
              loadApprovals(true);
            }
          }
        }, 3000);
      } else {
        setChatUploading(false);
        setChatJobStatus('Chat uploaded successfully!');
        loadApprovals(true);
        Alert.alert('Success', 'WhatsApp chat archive uploaded for background processing.');
      }
    } catch (err) {
      setChatUploading(false);
      setChatJobStatus('');
      Alert.alert('Upload Failed', err?.message || 'Could not upload WhatsApp chat export.');
    }
  };

  const activePhoto = photoViewer.photos[photoViewer.activeIndex] || null;
  const activeFilter = FILTER_OPTIONS.find((option) => option.key === filter)
    || FILTER_OPTIONS.find((option) => option.key === ({ WHATSAPP: 'DRIVER', MANAGER: 'OFFICE' })[filter])
    || FILTER_OPTIONS[0];
  const deckItem = displayItems[deckIndex];
  const queueEnded = deckMode && displayItems.length > 0 && !deckItem;
  const renderApproval = (item) => (
    <ApprovalCard
      key={`${item.approvalCategory}-${item.id}`}
      item={item}
      deckMode={deckMode}
      token={token}
      busy={actionBusyId === item.id}
      onPhoto={openPhotoViewer}
      onApprove={handleApprove}
      onReject={handleOpenReject}
      onLink={handleOpenLinkTruck}
      onRevoke={handleRevokeTrip}
    />
  );

  return (
    <View style={s.container}>
      <BackHeader
        title="Approvals"
        onBack={() => navigation?.goBack?.()}
        right={
          <View style={s.viewSwitchTrack} accessibilityRole="tablist" accessibilityLabel="Approval view">
            {[
              { label: 'Cards', icon: 'albums-outline', cards: true },
              { label: 'List', icon: 'list-outline', cards: false },
            ].map((view) => {
              const selected = deckMode === view.cards;
              return (
                <TouchableOpacity
                  key={view.label}
                  onPress={() => {
                    if (selected) return;
                    setDeckMode(view.cards);
                    queueScroll.current?.scrollTo({ y: 0, animated: false });
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  style={[s.viewSwitchOption, selected && s.viewSwitchOptionActive]}
                >
                  <Ionicons name={view.icon} size={14} color={selected ? '#FFFFFF' : '#24479C'} />
                  <Text style={[s.viewSwitchText, selected && s.viewSwitchTextActive]}>{view.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        }
      />

      <ScrollView
        ref={queueScroll}
        contentContainerStyle={[s.scrollContent, { paddingBottom: insets.bottom + 24 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadApprovals(true)} />}
      >
        {!deckMode && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Filter queue: ${activeFilter.label}`}
            style={s.filterContainer}
            onPress={() => setShowFilterPicker(true)}
          >
            <View style={s.filterBtnInner}>
              <Ionicons name="options-outline" size={17} color="#3156A3" />
              <Text numberOfLines={1} style={s.filterBtnText}>{activeFilter.label}</Text>
            </View>
            {loading ? <Skeleton width={46} height={13} /> : <Text style={s.queueCount}>{displayItems.length} shown</Text>}
            <Ionicons name="chevron-down" size={16} color="#4C6289" />
          </TouchableOpacity>
        )}

        {deckMode && (loading || deckItem) && (
          <View style={s.deckProgress}>
            {loading ? <Skeleton width={82} height={14} /> : (
              <>
                <Text style={s.queueCount}>Card {deckIndex + 1} of {displayItems.length}</Text>
                <View style={s.progressTrack}>
                  <View style={[s.progressFill, { width: `${(deckIndex + 1) * 100 / displayItems.length}%` }]} />
                </View>
              </>
            )}
          </View>
        )}

        {loading ? (
          <ApprovalSkeleton deckMode={deckMode} />
        ) : queueEnded || !displayItems.length ? (
          <View style={s.emptyBox}>
            <View style={s.emptyIcon}>
              <Ionicons name={queueEnded ? 'albums-outline' : 'checkmark'} size={25} color="#24479C" />
            </View>
            <Text style={s.emptyTitle}>{queueEnded ? 'End of queue' : 'All caught up'}</Text>
            <Text style={s.emptySubtitle}>{queueEnded ? 'You can go back to the cards you skipped.' : 'No approvals waiting in this view.'}</Text>
            {queueEnded ? (
              <ApprovalButton label="Review from start" icon="refresh-outline" onPress={() => setDeckIndex(0)} />
            ) : (
              <QuickEmptyActions navigation={navigation} onAddFuel={() => setUploadBillModal(true)} style={s.emptyActions} />
            )}
          </View>
        ) : deckMode ? (
          <View style={s.queue}>
            {renderApproval(deckItem)}
            <ApprovalButton
              label="Skip for now"
              icon="arrow-forward"
              onPress={() => {
                setDeckIndex((index) => index + 1);
                queueScroll.current?.scrollTo({ y: 0, animated: false });
              }}
              disabled={actionBusyId === deckItem.id}
              style={s.skipButton}
            />
          </View>
        ) : (
          <View style={s.queue}>{displayItems.map(renderApproval)}</View>
        )}
      </ScrollView>

      {/* FILTER PICKER MODAL */}
      <Modal visible={showFilterPicker} transparent animationType="fade" statusBarTranslucent>
        <Pressable style={s.modalOverlay} onPress={() => setShowFilterPicker(false)}>
          <View style={s.pickerCard}>
            <Text style={s.pickerTitle}>Filter Approval Queue</Text>
            {FILTER_OPTIONS.map((opt) => {
              const optCount =
                opt.key === 'ALL'
                  ? counts.total
                  : opt.key === 'DRIVER' || opt.key === 'WHATSAPP'
                  ? (counts.driver ?? counts.whatsapp)
                  : opt.key === 'OFFICE' || opt.key === 'MANAGER'
                  ? counts.office
                  : opt.key === 'FIELD_AGENT'
                  ? counts.fieldAgent
                  : counts.trips;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[s.pickerOption, filter === opt.key && s.pickerOptionActive]}
                  onPress={() => {
                    setFilter(opt.key);
                    setShowFilterPicker(false);
                  }}
                >
                  <View style={s.pickerOptionLeft}>
                    <Ionicons name={opt.icon} size={18} color={filter === opt.key ? '#1A56DB' : '#64748B'} />
                    <Text style={[s.pickerOptionText, filter === opt.key && s.pickerOptionTextActive]}>
                      {opt.label} ({optCount})
                    </Text>
                  </View>
                  {filter === opt.key && <Ionicons name="checkmark-circle" size={18} color="#1A56DB" />}
                </TouchableOpacity>
              );
            })}
          </View>
        </Pressable>
      </Modal>

      {/* FULLSCREEN PHOTO INSPECTION LIGHTBOX MODAL */}
      <Modal visible={photoViewer.open} transparent animationType="slide" statusBarTranslucent>
        <View style={s.lightboxOverlay}>
          {/* Top Bar */}
          <View style={[s.viewerTopBar, { paddingTop: Math.max(insets.top, 16) }]}>
            <TouchableOpacity
              style={s.viewerCloseBtn}
              onPress={() => setPhotoViewer({ open: false, loading: false, item: null, photos: [], activeIndex: 0 })}
            >
              <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
            </TouchableOpacity>

            <View style={s.viewerHeaderCenter}>
              <Text style={s.viewerHeaderTitle}>
                {activePhoto?.label || 'Attached Photo'} {photoViewer.photos.length > 1 ? `(${photoViewer.activeIndex + 1}/${photoViewer.photos.length})` : ''}
              </Text>
              {photoViewer.item && (
                <Text style={s.viewerHeaderPlate}>{photoViewer.item.plate}</Text>
              )}
            </View>

            <TouchableOpacity
              style={s.viewerCloseBtn}
              onPress={() => setPhotoViewer({ open: false, loading: false, item: null, photos: [], activeIndex: 0 })}
            >
              <Ionicons name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          {/* Switcher Tabs Bar (if multiple photos attached) */}
          {photoViewer.photos.length > 1 && (
            <View style={s.viewerTabsRow}>
              {photoViewer.photos.map((p, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={[s.viewerTab, photoViewer.activeIndex === idx && s.viewerTabActive]}
                  onPress={() => setPhotoViewer((prev) => ({ ...prev, activeIndex: idx }))}
                >
                  <Ionicons
                    name={p.type === 'ODOMETER' ? 'speedometer-outline' : 'receipt-outline'}
                    size={14}
                    color={photoViewer.activeIndex === idx ? '#FFFFFF' : '#94A3B8'}
                  />
                  <Text style={[s.viewerTabText, photoViewer.activeIndex === idx && s.viewerTabTextActive]}>
                    {p.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Main Photo Area */}
          <View style={s.viewerImageContainer}>
            {photoViewer.loading ? (
              <View style={s.viewerLoadingBox}>
                <ActivityIndicator size="large" color="#FFFFFF" />
                <Text style={s.viewerLoadingText}>Loading high-resolution bill from server…</Text>
              </View>
            ) : activePhoto ? (
              <Image
                source={{
                  uri: activePhoto.url,
                  headers: token ? { Authorization: `Bearer ${token}` } : undefined,
                }}
                style={s.viewerImage}
                resizeMode="contain"
              />
            ) : (
              <View style={s.viewerEmptyBox}>
                <Ionicons name="image-outline" size={48} color="#64748B" />
                <Text style={s.viewerEmptyText}>No photo preview available for this entry.</Text>
              </View>
            )}
          </View>

          {/* Bottom Inspection Card & Decision Buttons */}
          {photoViewer.item && (
            <View style={[s.viewerBottomPanel, { paddingBottom: Math.max(insets.bottom, 16) }]}>
              {/* Metrics summary */}
              <View style={s.viewerMetricsBar}>
                <View style={s.viewerMetricItem}>
                  <Text style={s.viewerMetricLabel}>PLATE</Text>
                  <Text style={s.viewerMetricVal}>{photoViewer.item.plate}</Text>
                </View>
                {photoViewer.item.amount != null && (
                  <View style={s.viewerMetricItem}>
                    <Text style={s.viewerMetricLabel}>AMOUNT</Text>
                    <Text style={[s.viewerMetricVal, { color: '#D9E7FF' }]}>
                      ₹{Number(photoViewer.item.amount).toLocaleString('en-IN')}
                    </Text>
                  </View>
                )}
                {photoViewer.item.litres != null && (
                  <View style={s.viewerMetricItem}>
                    <Text style={s.viewerMetricLabel}>LITRES</Text>
                    <Text style={s.viewerMetricVal}>{photoViewer.item.litres} L</Text>
                  </View>
                )}
                {photoViewer.item.odometer != null && (
                  <View style={s.viewerMetricItem}>
                    <Text style={s.viewerMetricLabel}>ODOMETER</Text>
                    <Text style={[s.viewerMetricVal, { color: '#C6D8FC' }]}>
                      {Number(photoViewer.item.odometer).toLocaleString('en-IN')} km
                    </Text>
                  </View>
                )}
              </View>

              {/* Uploaded By line in viewer */}
              {photoViewer.item.uploaderText ? (
                <Text style={s.viewerUploaderText} numberOfLines={1}>
                  👤 Uploaded by: {photoViewer.item.uploaderText}
                </Text>
              ) : null}

              {/* Direct Decision Buttons inside Photo Viewer */}
              <View style={s.viewerActionRow}>
                {(photoViewer.item.approvalCategory === 'WHATSAPP' || photoViewer.item.approvalCategory === 'FIELD_AGENT') && (
                  <>
                    <TouchableOpacity
                      style={[s.viewerActionBtn, s.viewerRejectBtn]}
                      onPress={() => handleOpenReject(photoViewer.item)}
                    >
                      <Ionicons name="close-circle-outline" size={18} color="#EF4444" />
                      <Text style={s.viewerRejectText}>Reject Bill</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[s.viewerActionBtn, s.viewerApproveBtn]}
                      onPress={() => handleApprove(photoViewer.item)}
                    >
                      <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                      <Text style={s.viewerApproveText}>Approve & Save</Text>
                    </TouchableOpacity>
                  </>
                )}

                {photoViewer.item.approvalCategory === 'OFFICE' && (
                  <TouchableOpacity
                    style={[s.viewerActionBtn, s.viewerApproveBtn, { flex: 1 }]}
                    onPress={() => handleOpenLinkTruck(photoViewer.item)}
                  >
                    <Ionicons name="link-outline" size={18} color="#FFFFFF" />
                    <Text style={s.viewerApproveText}>Confirm & Link Truck</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}
        </View>
      </Modal>

      {/* REJECTION REASON MODAL */}
      <Modal visible={rejectModal.open} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent>
        <View style={s.bottomSheetOverlay}>
          <View style={[s.actionModalCard, { paddingBottom: Math.max(insets.bottom, 24) }]}>
            <Text style={s.modalHeading}>Reject Approval</Text>
            <Text style={s.modalSub}>Enter the reason for rejecting this fuel bill:</Text>
            <TextInput
              style={s.reasonInput}
              placeholder="e.g. Duplicate slip, illegible photo, wrong litres…"
              value={rejectModal.reason}
              onChangeText={(text) => setRejectModal((prev) => ({ ...prev, reason: text }))}
              multiline
            />
            <View style={s.modalBtnRow}>
              <TouchableOpacity
                style={[s.mBtn, s.mBtnCancel]}
                onPress={() => setRejectModal({ open: false, type: null, id: null, reason: '' })}
              >
                <Text style={s.mBtnCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.mBtn, s.mBtnReject]} onPress={submitReject}>
                <Text style={s.mBtnRejectText}>Confirm Reject</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* LINK TRUCK CONFIRMATION MODAL */}
      <Modal visible={linkTruckModal.open} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent>
        <View style={s.bottomSheetOverlay}>
          <View style={[s.actionModalCard, { paddingBottom: Math.max(insets.bottom, 24) }]}>
            <Text style={s.modalHeading}>Link Bill to Truck</Text>
            <Text style={s.modalSub}>Select which truck this bill photo belongs to:</Text>
            <View style={{ marginVertical: 10 }}>
              <SearchableTruckPicker
                vehicles={vehicles}
                selectedId={linkTruckModal.vehicleId}
                onSelect={(id) => setLinkTruckModal((prev) => ({ ...prev, vehicleId: id }))}
                placeholder="Select truck to link *"
                defaultOpen
              />
            </View>
            <View style={s.modalBtnRow}>
              <TouchableOpacity
                style={[s.mBtn, s.mBtnCancel]}
                onPress={() => setLinkTruckModal({ open: false, captureId: null, vehicleId: '', currentTruck: '' })}
              >
                <Text style={s.mBtnCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.mBtn, s.mBtnConfirm]} onPress={submitLinkTruck}>
                <Text style={s.mBtnConfirmText}>Save & Link</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MANAGER FUEL BILL UPLOAD MODAL */}
      <Modal visible={uploadBillModal} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent>
        <View style={s.bottomSheetOverlay}>
          <View style={[s.actionModalCard, { maxHeight: '90%', paddingBottom: Math.max(insets.bottom, 24) }]}>
            <View style={s.modalHeaderRow}>
              <Text style={s.modalHeading}>Upload Fuel Bill</Text>
              <TouchableOpacity onPress={() => !uploading && setUploadBillModal(false)}>
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ gap: 12, paddingVertical: 8 }}>
              {/* Vehicle Picker */}
              <SearchableTruckPicker
                vehicles={vehicles}
                selectedId={selectedTruckId}
                onSelect={setSelectedTruckId}
                label="Vehicle / Truck (Optional for multi-bill):"
                placeholder="All / Choose truck (optional)"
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
              {uploadSuccess ? <Text style={s.successText}>{uploadSuccess}</Text> : null}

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
          </View>
        </View>
      </Modal>

      {/* WHATSAPP CHAT BULK UPLOAD MODAL */}
      <Modal visible={whatsappChatModal} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent>
        <View style={s.bottomSheetOverlay}>
          <View style={[s.actionModalCard, { paddingBottom: Math.max(insets.bottom, 24) }]}>
            <View style={s.modalHeaderRow}>
              <Text style={s.modalHeading}>Upload WhatsApp Chat</Text>
              <TouchableOpacity onPress={() => !chatUploading && setWhatsappChatModal(false)}>
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>

            <View style={s.chatInstructionsBox}>
              <Ionicons name="information-circle-outline" size={20} color="#1A56DB" />
              <Text style={s.chatInstructionsText}>
                Export your WhatsApp driver group or individual chat as a <Text style={{ fontWeight: 'bold' }}>.ZIP (Include Media)</Text> to bulk import all fuel slips and odometer photos automatically.
              </Text>
            </View>

            <TouchableOpacity style={s.zipPickerBtn} onPress={pickZipFile}>
              <Ionicons name="archive-outline" size={32} color="#1A56DB" />
              <Text style={s.zipPickerTitle}>
                {chatZipFile ? chatZipFile.name : 'Tap to select .ZIP Chat Export'}
              </Text>
              {chatZipFile?.size ? (
                <Text style={s.zipPickerSize}>
                  {(chatZipFile.size / (1024 * 1024)).toFixed(2)} MB
                </Text>
              ) : null}
            </TouchableOpacity>

            {chatUploading && (
              <View style={s.chatProgressBox}>
                <ActivityIndicator size="small" color="#1A56DB" />
                <Text style={s.chatProgressText}>{chatJobStatus || 'Processing archive…'}</Text>
                {chatUploadPercent > 0 && chatUploadPercent < 100 && (
                  <Text style={s.chatProgressPct}>{chatUploadPercent}%</Text>
                )}
              </View>
            )}

            <View style={s.modalBtnRow}>
              <TouchableOpacity
                style={[s.mBtn, s.mBtnCancel]}
                disabled={chatUploading}
                onPress={() => setWhatsappChatModal(false)}
              >
                <Text style={s.mBtnCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[s.mBtn, s.mBtnConfirm, (!chatZipFile || chatUploading) && { opacity: 0.6 }]}
                disabled={!chatZipFile || chatUploading}
                onPress={submitWhatsappChatUpload}
              >
                <Text style={s.mBtnConfirmText}>Start Import</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F5FA',
  },
  scrollContent: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 720,
    padding: 14,
    gap: 12,
  },
  queue: {
    gap: 12,
  },
  filterContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE4F1',
  },
  filterBtnInner: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterBtnText: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#17233B',
  },
  queueCount: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4C6289',
  },
  deckProgress: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 18,
    gap: 12,
  },
  progressTrack: {
    flex: 1,
    height: 4,
    borderRadius: 4,
    backgroundColor: '#DCE5F5',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: '#456BC3',
  },
  approvalCard: {
    padding: 14,
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE4F1',
    borderRadius: 16,
  },
  deckCard: {
    padding: 16,
    borderRadius: 18,
  },
  approvalHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 9,
  },
  approvalIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EDF3FD',
  },
  approvalIdentity: {
    flex: 1,
    minWidth: 105,
    gap: 3,
  },
  plateText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#17233B',
  },
  approvalSource: {
    fontSize: 12,
    fontWeight: '600',
    color: '#45618E',
  },
  approvalAmount: {
    fontSize: 21,
    fontWeight: '800',
    color: '#17233B',
    fontVariant: ['tabular-nums'],
  },
  contextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  certaintyChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#EEF3FB',
  },
  certaintyText: {
    color: '#36588C',
    fontSize: 11,
    fontWeight: '700',
  },
  station: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minWidth: '38%',
    flexShrink: 1,
  },
  stationText: {
    flexShrink: 1,
    fontSize: 12,
    color: '#44536D',
  },
  receipt: {
    height: 216,
    width: '100%',
    backgroundColor: '#F1F5FB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E0E8F5',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptImage: {
    width: '100%',
    height: '100%',
  },
  receiptExpand: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE4F1',
  },
  receiptEmpty: {
    alignItems: 'center',
    gap: 8,
  },
  factsStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: '#F4F7FC',
  },
  fact: {
    flexGrow: 1,
    minWidth: '23%',
    gap: 3,
  },
  factLabel: {
    fontSize: 11,
    color: '#4C6289',
  },
  factValue: {
    fontSize: 13,
    color: '#17233B',
    fontWeight: '700',
  },
  reviewNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: 9,
    backgroundColor: '#EDF3FF',
    borderLeftWidth: 3,
    borderLeftColor: '#8CA8E0',
  },
  noteCopy: {
    flex: 1,
    gap: 2,
  },
  noteTitle: {
    color: '#24479C',
    fontSize: 12,
    fontWeight: '800',
  },
  noteText: {
    color: '#2D4164',
    fontSize: 13,
    lineHeight: 18,
  },
  details: {
    gap: 7,
  },
  detailRow: {
    flexDirection: 'row',
    gap: 8,
  },
  detailLabel: {
    width: '34%',
    fontSize: 12,
    color: '#4C6289',
  },
  detailValue: {
    flex: 1,
    fontSize: 12,
    color: '#17233B',
    fontWeight: '600',
  },
  toolsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E6EDF7',
  },
  approvalButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    maxWidth: '100%',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    backgroundColor: '#F5F8FE',
    borderWidth: 1,
    borderColor: '#D7E3F7',
  },
  approvalButtonText: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    color: '#24479C',
  },
  buttonGrow: {
    flexGrow: 1,
    flexBasis: 118,
    width: 'auto',
  },
  primaryButton: {
    backgroundColor: '#1E4FBF',
    borderColor: '#1E4FBF',
  },
  rejectButton: {
    backgroundColor: '#FFF2F3',
    borderColor: '#EABCC1',
  },
  disabledButton: {
    opacity: 0.65,
  },
  skipButton: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#C6D5EF',
    backgroundColor: '#FFFFFF',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 10,
  },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E6EEFD',
  },
  emptyTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#17233B',
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: 'center',
    color: '#4C6289',
  },
  emptyActions: {
    width: '100%',
    marginTop: 4,
  },

  // Filter Picker Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  pickerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  pickerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
  },
  pickerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  pickerOptionActive: {
    backgroundColor: '#EFF6FF',
  },
  pickerOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pickerOptionText: {
    fontSize: 14,
    color: '#334155',
    fontWeight: '500',
  },
  pickerOptionTextActive: {
    color: '#1A56DB',
    fontWeight: '700',
  },

  // Lightbox Modal
  lightboxOverlay: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  viewerTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: '#0F172A',
  },
  viewerCloseBtn: {
    padding: 8,
  },
  viewerHeaderCenter: {
    alignItems: 'center',
  },
  viewerHeaderTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  viewerHeaderPlate: {
    color: '#94A3B8',
    fontSize: 12,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontWeight: '700',
  },
  viewerTabsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 8,
  },
  viewerTab: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    gap: 6,
  },
  viewerTabActive: {
    backgroundColor: '#1A56DB',
  },
  viewerTabText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
  },
  viewerTabTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  viewerImageContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#020617',
  },
  viewerLoadingBox: {
    alignItems: 'center',
    gap: 12,
  },
  viewerLoadingText: {
    color: '#E2E8F0',
    fontSize: 13,
  },
  viewerEmptyBox: {
    alignItems: 'center',
    gap: 8,
  },
  viewerEmptyText: {
    color: '#64748B',
    fontSize: 13,
  },
  viewerImage: {
    width: '100%',
    height: '100%',
  },
  viewerBottomPanel: {
    backgroundColor: '#1E293B',
    padding: 16,
    gap: 10,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  viewerMetricsBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: '#0F172A',
    paddingVertical: 8,
    borderRadius: 8,
  },
  viewerMetricItem: {
    alignItems: 'center',
    gap: 2,
  },
  viewerMetricLabel: {
    color: '#94A3B8',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  viewerMetricVal: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  viewerUploaderText: {
    color: '#CBD5E1',
    fontSize: 12,
    textAlign: 'center',
  },
  viewerActionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  viewerActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    gap: 6,
  },
  viewerRejectBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: '#EF4444',
  },
  viewerRejectText: {
    color: '#EF4444',
    fontSize: 14,
    fontWeight: '700',
  },
  viewerApproveBtn: {
    backgroundColor: '#1A56DB',
  },
  viewerApproveText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },

  // Trip Approvals Action Bar
  tripApprovalBar: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  tripApprovalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#1A56DB',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  tripApprovalBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  tripApprovalHint: {
    fontSize: 11.5,
    color: '#475569',
    lineHeight: 16,
  },

  // Action Modals (Reject, Link, Upload)
  bottomSheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
    margin: 0,
    padding: 0,
  },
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
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalSub: {
    fontSize: 13,
    color: '#64748B',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reasonInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    padding: 12,
    minHeight: 80,
    textAlignVertical: 'top',
    fontSize: 14,
    color: '#0F172A',
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  mBtn: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  viewSwitchTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EAEEFF',
    borderRadius: 11,
    padding: 3,
    gap: 2,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  viewSwitchOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  viewSwitchOptionActive: {
    backgroundColor: '#213EA7',
  },
  viewSwitchText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#213EA7',
  },
  viewSwitchTextActive: {
    color: '#FFFFFF',
  },
  mBtnCancel: {
    backgroundColor: '#F1F5F9',
  },
  mBtnCancelText: {
    color: '#475569',
    fontWeight: '700',
    fontSize: 14,
  },
  mBtnReject: {
    backgroundColor: '#DC2626',
  },
  mBtnRejectText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  mBtnConfirm: {
    backgroundColor: '#1A56DB',
  },
  mBtnConfirmText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },

  // Truck Link Modal
  truckSelectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 6,
  },
  truckSelectRowActive: {
    borderColor: '#1A56DB',
    backgroundColor: '#EFF6FF',
  },
  truckSelectText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  truckSelectTextActive: {
    color: '#1A56DB',
    fontWeight: '700',
  },

  // Upload Form
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginTop: 4,
  },
  pillBtn: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginRight: 8,
  },
  pillBtnActive: {
    backgroundColor: '#1A56DB',
  },
  pillBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  pillBtnTextActive: {
    color: '#FFFFFF',
  },
  segmentedRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  segmentBtnActive: {
    backgroundColor: '#1A56DB',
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
    gap: 8,
    marginTop: 4,
  },
  uploadTile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    gap: 6,
  },
  uploadTileText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1A56DB',
  },
  filesPreviewBox: {
    gap: 6,
    marginVertical: 4,
  },
  filesPreviewTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#3156A3',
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
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: 10,
    padding: 2,
  },
  primarySubmitBtn: {
    backgroundColor: '#1A56DB',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8,
  },
  primarySubmitText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
  errorText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '500',
  },
  successText: {
    color: '#3156A3',
    fontSize: 12,
    fontWeight: '700',
  },

  // WhatsApp Chat Modal
  chatInstructionsBox: {
    flexDirection: 'row',
    backgroundColor: '#EFF6FF',
    borderRadius: 8,
    padding: 10,
    gap: 8,
    alignItems: 'center',
  },
  chatInstructionsText: {
    flex: 1,
    fontSize: 12,
    color: '#1E40AF',
    lineHeight: 16,
  },
  zipPickerBtn: {
    borderWidth: 2,
    borderColor: '#BFDBFE',
    borderStyle: 'dashed',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginVertical: 8,
  },
  zipPickerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1A56DB',
  },
  zipPickerSize: {
    fontSize: 11,
    color: '#64748B',
  },
  chatProgressBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    padding: 10,
    borderRadius: 8,
    gap: 8,
  },
  chatProgressText: {
    fontSize: 12,
    color: '#334155',
    flex: 1,
  },
  chatProgressPct: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1A56DB',
  },
  contextBanner: {
    backgroundColor: '#FAF5FF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E9D5FF',
    gap: 12,
  },
  contextBannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  contextBannerIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F3E8FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contextBannerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#6B21A8',
  },
  contextBannerSubtitle: {
    fontSize: 12,
    color: '#9333EA',
    marginTop: 2,
    lineHeight: 16,
  },
  contextBannerKpiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  contextBannerKpiCol: {
    alignItems: 'center',
    flex: 1,
  },
  contextBannerKpiLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 2,
    letterSpacing: 0.5,
  },
  contextBannerKpiVal: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  contextBannerDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
});
