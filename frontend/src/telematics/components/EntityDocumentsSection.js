import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { R, cardShadow } from '../theme/redesignTheme';

const API_BASE = (
  process.env.EXPO_PUBLIC_API_URL || 'https://api.app.gnbedge.in/v1'
).replace(/\/+$/, '');

export const VEHICLE_DOC_TYPES = [
  { key: 'RC', label: 'Registration (RC)', icon: 'card-outline', desc: 'RTO Registration Certificate' },
  { key: 'INSURANCE', label: 'Insurance Policy', icon: 'shield-checkmark-outline', desc: 'Commercial Vehicle Insurance' },
  { key: 'FITNESS', label: 'Fitness Certificate', icon: 'speedometer-outline', desc: 'Roadworthiness Fitness' },
  { key: 'POLLUTION', label: 'Pollution / PUC', icon: 'leaf-outline', desc: 'Pollution Under Control' },
  { key: 'PERMIT', label: 'Permit', icon: 'document-text-outline', desc: 'National / State Goods Permit' },
  { key: 'ROAD_TAX', label: 'Road Tax', icon: 'cash-outline', desc: 'Motor Vehicle Tax Receipt' },
];

export const DRIVER_DOC_TYPES = [
  { key: 'DRIVER_LICENSE', label: 'Driving License', icon: 'card-outline', desc: 'Commercial Driving License' },
  { key: 'AADHAAR', label: 'Aadhaar Card', icon: 'person-circle-outline', desc: 'Government ID Proof' },
  { key: 'PAN', label: 'PAN Card', icon: 'document-text-outline', desc: 'Permanent Account Number' },
];

export function normalizeDocType(type) {
  const t = String(type || '').toUpperCase().trim();
  if (t === 'PUC') return 'POLLUTION';
  if (t === 'TAX') return 'ROAD_TAX';
  if (t === 'NATIONAL_PERMIT' || t === 'STATE_PERMIT') return 'PERMIT';
  if (t === 'DL' || t === 'LICENSE') return 'DRIVER_LICENSE';
  return t;
}

export function resolveDocUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const clean = url.trim();
  if (!clean) return null;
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

export function extractDocFiles(doc) {
  if (!doc) return [];
  const files = [];
  if (Array.isArray(doc.files) && doc.files.length > 0) {
    doc.files.forEach((f) => {
      const url = f?.publicUrl || f?.url || f?.fileUrl;
      if (url) {
        files.push({
          side: f.side || (files.length === 0 ? 'FRONT' : 'BACK'),
          url,
          mimeType: f.mimeType,
          name: f.name || f.fileName || `${doc.docType || 'Document'} (${f.side || 'File'})`,
        });
      }
    });
  }
  if (files.length === 0 && (doc.publicUrl || doc.fileUrl || doc.url)) {
    files.push({
      side: 'SINGLE',
      url: doc.publicUrl || doc.fileUrl || doc.url,
      mimeType: doc.mimeType,
      name: doc.title || doc.docType || 'Document',
    });
  }
  return files;
}

export function evaluateDocStatus(doc) {
  if (!doc) return { status: 'NOT_UPLOADED', label: 'Not uploaded' };
  const exp = doc.expiryDate ? new Date(doc.expiryDate).getTime() : null;
  if (!exp || Number.isNaN(exp)) return { status: 'VALID', label: 'Uploaded' };
  const now = Date.now();
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  if (exp < now) return { status: 'EXPIRED', label: 'Expired', expiryDate: doc.expiryDate };
  if (exp - now < thirtyDaysMs) {
    const daysLeft = Math.max(1, Math.ceil((exp - now) / (24 * 60 * 60 * 1000)));
    return {
      status: 'EXPIRING_SOON',
      label: `${daysLeft}d left`,
      expiryDate: doc.expiryDate,
    };
  }
  return {
    status: 'VALID',
    label: `Valid till ${new Date(exp).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' })}`,
    expiryDate: doc.expiryDate,
  };
}

function isPdfAsset(file, resolvedUrl) {
  const mime = String(file?.mimeType || '').toLowerCase();
  const url = String(resolvedUrl || file?.url || '').toLowerCase();
  return mime.includes('pdf') || url.endsWith('.pdf') || url.includes('.pdf?');
}

export function DocumentPreviewModal({ visible, doc, title, token, onClose }) {
  const insets = useSafeAreaInsets();
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
  }, [doc]);

  const files = useMemo(() => extractDocFiles(doc), [doc]);
  const activeFile = files[activeIndex] || files[0] || null;
  const resolvedUrl = resolveDocUrl(activeFile?.url || doc?.publicUrl || doc?.fileUrl || doc?.url);
  const pdf = isPdfAsset(activeFile, resolvedUrl);

  const openExternal = () => {
    if (!resolvedUrl) return;
    Linking.openURL(resolvedUrl).catch(() => {
      Alert.alert('Cannot open file', 'Unable to launch viewer for this document.');
    });
  };

  return (
    <Modal visible={Boolean(visible && doc)} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={s.lightboxOverlay}>
        <View style={[s.lightboxTopBar, { paddingTop: Math.max(insets.top, 14) }]}>
          <View style={s.flex1}>
            <Text style={s.lightboxTitle} numberOfLines={1}>
              {doc?.label || doc?.docType || 'Document'}
              {title ? ` · ${title}` : ''}
            </Text>
            {doc?.documentNumber ? (
              <Text style={s.lightboxSub}>No: {doc.documentNumber}</Text>
            ) : doc?.expiryDate ? (
              <Text style={s.lightboxSub}>
                Expiry: {new Date(doc.expiryDate).toLocaleDateString('en-IN')}
              </Text>
            ) : null}
          </View>

          {files.length > 1 ? (
            <View style={s.sideToggleWrap}>
              {files.map((f, idx) => (
                <Pressable
                  key={`${f.side}-${idx}`}
                  onPress={() => setActiveIndex(idx)}
                  style={[s.sideToggleBtn, activeIndex === idx && s.sideToggleBtnActive]}
                >
                  <Text style={[s.sideToggleText, activeIndex === idx && s.sideToggleTextActive]}>
                    {f.side === 'FRONT' ? 'Front' : f.side === 'BACK' ? 'Back' : `${idx + 1}`}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <Pressable onPress={onClose} style={s.lightboxCloseBtn} accessibilityLabel="Close preview">
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </Pressable>
        </View>

        <View style={s.lightboxBody}>
          {resolvedUrl && !pdf ? (
            <Image
              source={{
                uri: resolvedUrl,
                headers: token ? { Authorization: `Bearer ${token}` } : undefined,
              }}
              style={s.lightboxImage}
              resizeMode="contain"
            />
          ) : (
            <View style={s.pdfFallbackBox}>
              <View style={s.pdfIconCircle}>
                <Ionicons name="document-text-outline" size={40} color="#FFFFFF" />
              </View>
              <Text style={s.pdfFallbackTitle}>
                {pdf ? 'PDF Document Ready' : 'Preview Unavailable'}
              </Text>
              <Text style={s.pdfFallbackSub}>
                {activeFile?.name || doc?.docType || 'Tap below to open full document'}
              </Text>
              {resolvedUrl ? (
                <Pressable onPress={openExternal} style={s.pdfOpenBtn}>
                  <Ionicons name="open-outline" size={18} color="#FFFFFF" />
                  <Text style={s.pdfOpenText}>Open Document</Text>
                </Pressable>
              ) : null}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

export function DocumentUploadModal({
  visible,
  title,
  docTypes,
  initialDocType,
  uploading,
  error,
  onClose,
  onSubmit,
}) {
  const insets = useSafeAreaInsets();
  const [docType, setDocType] = useState(initialDocType || docTypes?.[0]?.key || 'RC');
  const [expiryDate, setExpiryDate] = useState('');
  const [file, setFile] = useState(null);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (visible) {
      setDocType(initialDocType || docTypes?.[0]?.key || 'RC');
      setExpiryDate('');
      setFile(null);
      setLocalError('');
    }
  }, [visible, initialDocType, docTypes]);

  const pickCamera = async () => {
    try {
      const res = await ImagePicker.launchCameraAsync({ quality: 0.85, mediaTypes: ['images'] });
      if (!res.canceled && res.assets?.length) {
        setFile(res.assets[0]);
        setLocalError('');
      }
    } catch {
      Alert.alert('Camera Error', 'Could not open camera.');
    }
  };

  const pickGallery = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({ quality: 0.85, mediaTypes: ['images'] });
      if (!res.canceled && res.assets?.length) {
        setFile(res.assets[0]);
        setLocalError('');
      }
    } catch {
      Alert.alert('Gallery Error', 'Could not open photo library.');
    }
  };

  const pickPdfOrFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'application/pdf'],
        copyToCacheDirectory: true,
      });
      if (!res.canceled && res.assets?.length) {
        setFile(res.assets[0]);
        setLocalError('');
      }
    } catch {
      Alert.alert('File Error', 'Could not select file.');
    }
  };

  const handleSave = () => {
    if (!file) {
      setLocalError('Select a photo or PDF first.');
      return;
    }
    const trimmedExpiry = expiryDate.trim();
    if (trimmedExpiry && !/^\d{4}-\d{2}-\d{2}$/.test(trimmedExpiry)) {
      setLocalError('Use YYYY-MM-DD format for expiry date.');
      return;
    }
    onSubmit?.({ docType, expiryDate: trimmedExpiry || undefined, file });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={() => !uploading && onClose?.()}>
      <View style={s.sheetBackdrop}>
        <View style={[s.uploadSheetCard, { paddingBottom: Math.max(insets.bottom, 20) }]}>
          <View style={s.sheetHandle} />
          <View style={s.sheetHeaderRow}>
            <View style={s.flex1}>
              <Text style={s.sheetTitle}>Upload Document</Text>
              {title ? <Text style={s.sheetSub}>{title}</Text> : null}
            </View>
            <Pressable
              onPress={() => !uploading && onClose?.()}
              style={s.sheetCloseBtn}
              accessibilityLabel="Close upload sheet"
            >
              <Ionicons name="close" size={20} color={R.ink} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.uploadScrollBody}>
            <Text style={s.fieldLabel}>Document Type</Text>
            <View style={s.typeChipsWrap}>
              {(docTypes || []).map((t) => {
                const active = docType === t.key;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => setDocType(t.key)}
                    style={[s.typeChip, active ? s.typeChipActive : null]}
                  >
                    <Text style={[s.typeChipText, active ? s.typeChipTextActive : null]}>
                      {t.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={s.fieldLabel}>Expiry Date (optional)</Text>
            <TextInput
              value={expiryDate}
              onChangeText={setExpiryDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={R.subtle}
              style={s.dateInput}
              autoCapitalize="none"
            />

            <Text style={s.fieldLabel}>Attach Photo or PDF</Text>
            <View style={s.pickersRow}>
              <Pressable onPress={pickCamera} style={s.pickerTile}>
                <Ionicons name="camera-outline" size={20} color={R.blue} />
                <Text style={s.pickerLabel}>Camera</Text>
              </Pressable>
              <Pressable onPress={pickGallery} style={s.pickerTile}>
                <Ionicons name="images-outline" size={20} color={R.blue} />
                <Text style={s.pickerLabel}>Gallery</Text>
              </Pressable>
              <Pressable onPress={pickPdfOrFile} style={s.pickerTile}>
                <Ionicons name="document-attach-outline" size={20} color={R.blue} />
                <Text style={s.pickerLabel}>PDF / File</Text>
              </Pressable>
            </View>

            {file ? (
              <View style={s.selectedFileRow}>
                <Ionicons name="checkmark-circle" size={18} color={R.blue} />
                <Text style={s.selectedFileName} numberOfLines={1}>
                  {file.name || file.fileName || 'Document selected'}
                </Text>
                <Pressable onPress={() => setFile(null)}>
                  <Ionicons name="close-circle" size={18} color={R.subtle} />
                </Pressable>
              </View>
            ) : null}

            {localError || error ? (
              <Text style={s.errorText}>{localError || error}</Text>
            ) : null}

            <Pressable
              onPress={handleSave}
              disabled={uploading}
              style={[s.primaryBtn, uploading && s.primaryBtnDisabled]}
            >
              {uploading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="cloud-upload-outline" size={18} color="#FFFFFF" />
                  <Text style={s.primaryBtnText}>Save Document</Text>
                </>
              )}
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function EntityDocumentsSection({
  entityType = 'USER',
  entityId,
  entityLabel = '',
  service,
  branchId,
  token,
  initialDocs,
  onUpdated,
  title = 'Documents',
}) {
  const docTypes = entityType === 'VEHICLE' ? VEHICLE_DOC_TYPES : DRIVER_DOC_TYPES;
  const [docs, setDocs] = useState(Array.isArray(initialDocs) ? initialDocs : []);
  const [loading, setLoading] = useState(true);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [uploadState, setUploadState] = useState({
    open: false,
    docType: docTypes[0].key,
    uploading: false,
    error: '',
  });

  const loadDocs = useCallback(async () => {
    if (!service || !entityId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const bId = branchId === 'all' ? undefined : branchId;
      const raw =
        entityType === 'VEHICLE'
          ? await service.getVehicleDocuments(entityId, bId)
          : await service.employeeDocuments(entityId, bId);
      const list = Array.isArray(raw)
        ? raw
        : raw?.documents || raw?.items || raw?.data || [];
      setDocs(Array.isArray(list) ? list : []);
    } catch {
      if (Array.isArray(initialDocs)) setDocs(initialDocs);
    } finally {
      setLoading(false);
    }
  }, [service, entityType, entityId, branchId, initialDocs]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const rows = useMemo(() => {
    const byType = new Map();
    (Array.isArray(docs) ? docs : []).forEach((d) => {
      const key = normalizeDocType(d?.docType);
      if (key) byType.set(key, d);
    });
    const standardRows = docTypes.map((t) => {
      const found = byType.get(t.key) || null;
      byType.delete(t.key);
      return {
        ...t,
        doc: found,
        evalState: evaluateDocStatus(found),
        files: extractDocFiles(found),
      };
    });
    // Include any extra uploaded types returned by the server
    byType.forEach((doc, key) => {
      standardRows.push({
        key,
        label: doc?.title || key.replace(/_/g, ' '),
        icon: 'document-outline',
        desc: 'Uploaded document',
        doc,
        evalState: evaluateDocStatus(doc),
        files: extractDocFiles(doc),
      });
    });
    return standardRows;
  }, [docs, docTypes]);

  const uploadedCount = useMemo(
    () => rows.filter((r) => r.doc).length,
    [rows],
  );

  const handleUploadSubmit = async ({ docType, expiryDate, file }) => {
    if (!service || !entityId) return;
    setUploadState((prev) => ({ ...prev, uploading: true, error: '' }));
    try {
      const bId = branchId === 'all' ? undefined : branchId;
      if (entityType === 'VEHICLE') {
        await service.uploadVehicleDocument(entityId, file, docType, expiryDate, bId);
      } else {
        await service.uploadEmployeeDocument(entityId, file, docType, expiryDate, bId);
      }
      setUploadState((prev) => ({ ...prev, open: false, uploading: false, error: '' }));
      await loadDocs();
      onUpdated?.();
    } catch (err) {
      setUploadState((prev) => ({
        ...prev,
        uploading: false,
        error: err?.message || 'Upload failed. Please try again.',
      }));
    }
  };

  return (
    <View style={s.sectionWrap}>
      <View style={s.sectionHeader}>
        <View style={s.flex1}>
          <Text style={s.sectionTitle}>{title}</Text>
          <Text style={s.sectionSubtitle}>
            {uploadedCount} of {rows.length} uploaded
          </Text>
        </View>
        <Pressable
          onPress={() =>
            setUploadState({
              open: true,
              docType: docTypes[0].key,
              uploading: false,
              error: '',
            })
          }
          style={s.addHeaderBtn}
        >
          <Ionicons name="add" size={16} color="#FFFFFF" />
          <Text style={s.addHeaderBtnText}>Add Doc</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={s.loadingRow}>
          <ActivityIndicator size="small" color={R.blue} />
          <Text style={s.loadingText}>Loading documents...</Text>
        </View>
      ) : (
        <View style={s.docsList}>
          {rows.map((item) => {
            const hasDoc = Boolean(item.doc);
            const hasFiles = item.files.length > 0;
            const isExpired = item.evalState.status === 'EXPIRED';
            return (
              <TouchableOpacity
                key={item.key}
                activeOpacity={0.85}
                onPress={() => {
                  if (hasDoc && hasFiles) {
                    setPreviewDoc({ ...item.doc, label: item.label });
                  } else {
                    setUploadState({
                      open: true,
                      docType: item.key,
                      uploading: false,
                      error: '',
                    });
                  }
                }}
                style={[
                  s.docCard,
                  hasDoc ? s.docCardActive : s.docCardMuted,
                ]}
              >
                <View style={[s.docIconBox, hasDoc ? s.docIconBoxActive : s.docIconBoxMuted]}>
                  <Ionicons
                    name={item.icon || 'document-text-outline'}
                    size={18}
                    color={hasDoc ? R.blue : R.muted}
                  />
                </View>

                <View style={s.flex1}>
                  <Text style={s.docName} numberOfLines={1}>
                    {item.label}
                  </Text>
                  <Text
                    style={[
                      s.docStatus,
                      hasDoc && !isExpired ? s.docStatusActive : s.docStatusMuted,
                    ]}
                    numberOfLines={1}
                  >
                    {item.evalState.label}
                    {item.doc?.documentNumber ? ` · ${item.doc.documentNumber}` : ''}
                  </Text>
                </View>

                <View style={s.docActions}>
                  {hasDoc && hasFiles ? (
                    <Pressable
                      onPress={() => setPreviewDoc({ ...item.doc, label: item.label })}
                      style={s.viewPill}
                    >
                      <Text style={s.viewPillText}>View</Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={() =>
                      setUploadState({
                        open: true,
                        docType: item.key,
                        uploading: false,
                        error: '',
                      })
                    }
                    style={[s.uploadPill, !hasDoc && s.uploadPillPrimary]}
                  >
                    <Ionicons
                      name={hasDoc ? 'refresh-outline' : 'cloud-upload-outline'}
                      size={14}
                      color={hasDoc ? R.ink : '#FFFFFF'}
                    />
                    <Text style={[s.uploadPillText, !hasDoc && s.uploadPillTextPrimary]}>
                      {hasDoc ? 'Update' : 'Add'}
                    </Text>
                  </Pressable>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <DocumentPreviewModal
        visible={Boolean(previewDoc)}
        doc={previewDoc}
        title={entityLabel}
        token={token}
        onClose={() => setPreviewDoc(null)}
      />

      <DocumentUploadModal
        visible={uploadState.open}
        title={entityLabel}
        docTypes={docTypes}
        initialDocType={uploadState.docType}
        uploading={uploadState.uploading}
        error={uploadState.error}
        onClose={() => setUploadState((prev) => ({ ...prev, open: false, error: '' }))}
        onSubmit={handleUploadSubmit}
      />
    </View>
  );
}

export function TruckPapersBottomSheet({
  visible,
  vehicle,
  service,
  branchId,
  token,
  onClose,
  onUpdated,
}) {
  const insets = useSafeAreaInsets();
  const vehicleId = vehicle?.id || vehicle?._id;
  const plate = vehicle?.plate || vehicle?.registrationNumber || 'Truck';

  return (
    <Modal
      visible={Boolean(visible && vehicleId)}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={s.sheetBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[s.papersSheetCard, { paddingBottom: Math.max(insets.bottom, 20) }]}>
          <View style={s.sheetHandle} />
          <View style={s.sheetHeaderRow}>
            <View style={s.flex1}>
              <Text style={s.sheetTitle}>Truck Papers</Text>
              <Text style={s.sheetSub}>{plate} · Tap any document to view full copy</Text>
            </View>
            <Pressable onPress={onClose} style={s.sheetCloseBtn} accessibilityLabel="Close truck papers">
              <Ionicons name="close" size={20} color={R.ink} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.papersScrollContent}>
            <EntityDocumentsSection
              entityType="VEHICLE"
              entityId={vehicleId}
              entityLabel={plate}
              service={service}
              branchId={branchId}
              token={token}
              initialDocs={vehicle?.documents}
              onUpdated={onUpdated}
              title="Vehicle Compliance Papers"
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  flex1: { flex: 1 },
  sectionWrap: { gap: 10 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: R.ink,
  },
  sectionSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: R.muted,
    marginTop: 1,
  },
  addHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 9,
    backgroundColor: R.blue,
  },
  addHeaderBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  loadingText: {
    fontSize: 13,
    color: R.muted,
  },
  docsList: { gap: 8 },
  docCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
    ...cardShadow,
  },
  docCardActive: {
    backgroundColor: R.card,
    borderColor: R.border,
  },
  docCardMuted: {
    backgroundColor: R.neutralTint,
    borderColor: R.border,
  },
  docIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docIconBoxActive: {
    backgroundColor: R.blueTint,
  },
  docIconBoxMuted: {
    backgroundColor: '#E1E5ED',
  },
  docName: {
    fontSize: 14,
    fontWeight: '700',
    color: R.ink,
  },
  docStatus: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  docStatusActive: {
    color: R.blueDark,
  },
  docStatusMuted: {
    color: R.muted,
  },
  docActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  viewPill: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: R.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: R.blue,
  },
  uploadPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: R.neutralTint,
    borderWidth: 1,
    borderColor: R.border,
  },
  uploadPillPrimary: {
    backgroundColor: R.blue,
    borderColor: R.blue,
  },
  uploadPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: R.ink,
  },
  uploadPillTextPrimary: {
    color: '#FFFFFF',
  },

  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  papersSheetCard: {
    backgroundColor: R.card,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 10,
    maxHeight: '84%',
  },
  uploadSheetCard: {
    backgroundColor: R.card,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 10,
    maxHeight: '86%',
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: R.ink,
  },
  sheetSub: {
    fontSize: 12,
    fontWeight: '500',
    color: R.muted,
    marginTop: 2,
  },
  sheetCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: R.neutralTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  papersScrollContent: {
    paddingBottom: 12,
  },
  uploadScrollBody: {
    gap: 10,
    paddingBottom: 12,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: R.muted,
    marginTop: 4,
  },
  typeChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  typeChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: R.neutralTint,
    borderWidth: 1,
    borderColor: R.border,
  },
  typeChipActive: {
    backgroundColor: R.blueTint,
    borderColor: R.blue,
  },
  typeChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: R.muted,
  },
  typeChipTextActive: {
    color: R.blueDark,
    fontWeight: '700',
  },
  dateInput: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: R.border,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    fontSize: 14,
    color: R.ink,
  },
  pickersRow: {
    flexDirection: 'row',
    gap: 8,
  },
  pickerTile: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: R.border,
    backgroundColor: R.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  pickerLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: R.blueDark,
  },
  selectedFileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: R.blueTint,
  },
  selectedFileName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: R.ink,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#B91C1C',
  },
  primaryBtn: {
    marginTop: 6,
    height: 46,
    borderRadius: 10,
    backgroundColor: R.blue,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnDisabled: {
    opacity: 0.65,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  lightboxOverlay: {
    flex: 1,
    backgroundColor: '#0B1120',
  },
  lightboxTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  lightboxTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  lightboxSub: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 2,
  },
  sideToggleWrap: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 8,
    padding: 2,
    gap: 2,
  },
  sideToggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  sideToggleBtnActive: {
    backgroundColor: R.blue,
  },
  sideToggleText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#CBD5E1',
  },
  sideToggleTextActive: {
    color: '#FFFFFF',
  },
  lightboxCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  lightboxImage: {
    width: '100%',
    height: '100%',
    ...(Platform.OS === 'web' ? { maxHeight: '85vh' } : null),
  },
  pdfFallbackBox: {
    alignItems: 'center',
    gap: 10,
    padding: 24,
  },
  pdfIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: R.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfFallbackTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pdfFallbackSub: {
    fontSize: 13,
    color: '#94A3B8',
    textAlign: 'center',
  },
  pdfOpenBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    height: 44,
    borderRadius: 10,
    backgroundColor: R.blue,
  },
  pdfOpenText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

export default EntityDocumentsSection;
