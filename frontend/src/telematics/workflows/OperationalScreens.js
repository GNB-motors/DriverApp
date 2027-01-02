import { captureKindLabel, captureWarnings } from "../services/documentCapture";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Image, Linking, Modal, Pressable, StyleSheet, View, Platform } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";
import Picker from "../../components/ui/SelectField";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as Crypto from "expo-crypto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppText, Button, Card, TextField, colors } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useDriverData } from "../context/DriverDataContext";
import { Page, MenuRow } from "../screens/DriverScreens";
import AttachmentPicker from "./AttachmentPicker";
import { formatLitres } from "../../utils/format";
import DateField from "./DateField";
import FuelLogFormScreen from "../../screens/driver/fuel/FuelLogFormScreen";
import DigiLockerVerifyCard from "../../components/DigiLockerVerifyCard";
import { useLanguage } from "../../context/LanguageContext";
import { SUPPORT_CONTACTS, callSupportContact } from "../../services/supportContacts";
const labels = {
  fuel: "Fuel history",
  bills: "Workshop bills",
  documents: "Documents",
  support: "Support",
  issues: "My issues",
};
const kindFor = (route) =>
  route.params?.kind ||
  {
    "Add fuel": "fuel",
    "Workshop bill": "bills",
    "Report issue": "issues",
    "New support ticket": "support",
    "Upload document": "documents",
    "Reply to support": "reply",
  }[route.name];
const idOf = (row) => row.id || row._id;
const titleOf = (row, kind) =>
  kind === "fuel"
    ? row.location || "Fuel entry"
    : kind === "documents"
      ? row.docType
      : kind === "support"
        ? row.subject
        : kind === "issues"
          ? row.report?.note || row.type
          : "Workshop bill";
const statusOf = (row, kind) =>
  kind === "bills"
    ? `${row.scanStatus} · ${row.reviewedAt ? "Reviewed" : "Awaiting review"}`
    : kind === "documents"
      ? `${row.isVerified ? "Verified" : "Not verified"}${row.expiryDate ? ` · Expires ${new Date(row.expiryDate).toLocaleDateString()}` : ""}`
      : row.status || row.reviewStatus || "Recorded";
export function FileLink({ url, mimeType, label = "Open attached file" }) {
  const [error, setError] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [imgLoading, setImgLoading] = useState(true);
  const [imgFailed, setImgFailed] = useState(false);
  const isPdf =
    String(mimeType || "").toLowerCase().includes("pdf") ||
    /\.pdf($|\?)/i.test(String(url || ""));

  return url ? (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => {
          if (!/^https?:\/\//i.test(url)) {
            setError("File link is unavailable. Refresh this record.");
            return;
          }
          setError("");
          setImgFailed(false);
          setImgLoading(true);
          setPreviewOpen(true);
        }}
        style={({ pressed }) => [detailStyles.openFileBtn, pressed && { opacity: 0.9 }]}
      >
        <Ionicons name="eye-outline" size={20} color="#FFFFFF" />
        <View style={detailStyles.openFileDivider} />
        <AppText style={detailStyles.openFileText}>{label}</AppText>
      </Pressable>
      {error ? <AppText color={colors.error}>{error}</AppText> : null}

      <Modal
        visible={previewOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewOpen(false)}
      >
        <View style={detailStyles.previewBackdrop}>
          <View style={detailStyles.previewHeader}>
            <AppText style={detailStyles.previewTitle}>File preview</AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close preview"
              onPress={() => setPreviewOpen(false)}
              style={detailStyles.previewCloseBtn}
            >
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </Pressable>
          </View>

          <View style={detailStyles.previewBody}>
            {isPdf && Platform.OS === "web" ? (
              <iframe
                src={url}
                title="Document preview"
                style={{ width: "100%", height: "100%", border: "none", borderRadius: 12, backgroundColor: "#FFFFFF" }}
              />
            ) : !isPdf && !imgFailed ? (
              <>
                {imgLoading && (
                  <ActivityIndicator size="large" color="#FFFFFF" style={{ position: "absolute" }} />
                )}
                <Image
                  source={{ uri: url }}
                  resizeMode="contain"
                  style={detailStyles.previewImage}
                  onLoadStart={() => setImgLoading(true)}
                  onLoadEnd={() => setImgLoading(false)}
                  onError={() => {
                    setImgLoading(false);
                    setImgFailed(true);
                  }}
                />
              </>
            ) : (
              <View style={detailStyles.previewFallback}>
                <Ionicons name="document-text-outline" size={48} color="#93C5FD" />
                <AppText style={detailStyles.previewFallbackText}>
                  {isPdf
                    ? "PDF preview is not supported inline on this device."
                    : "Unable to preview this file inline."}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    Linking.openURL(url).catch((failure) => setError(failure.message));
                  }}
                  style={detailStyles.previewExternalBtn}
                >
                  <Ionicons name="open-outline" size={18} color="#FFFFFF" />
                  <AppText style={detailStyles.openFileText}>Open externally</AppText>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </>
  ) : null;
}
function Select({ label, value, onChange, values, disabled }) {
  return (
    <View style={{ gap: 8 }}>
      <AppText variant="label" muted>
        {label}
      </AppText>
      <Picker
        accessibilityLabel={label}
        enabled={!disabled}
        selectedValue={value}
        onValueChange={onChange}
      >
        {values.map(([code, name]) => (
          <Picker.Item key={code} value={code} label={name} />
        ))}
      </Picker>
    </View>
  );
}
export function RecordList({ navigation, route }) {
  const { service } = useDriverData();
  const { language } = useLanguage();
  const kind =
    route.params?.kind ||
    {
      "Fuel history": "fuel",
      "Workshop bills": "bills",
      "My issues": "issues",
      Documents: "documents",
      Support: "support",
    }[route.name];
  const [scope, setScope] = useState(route.params?.scope === "vehicle" ? "vehicle" : "personal");
  useEffect(() => { if (route.params?.digiLockerCallbackUrl) setScope("personal"); }, [route.params?.digiLockerCallbackUrl]);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [revision, setRevision] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setBusy(true);
      setError("");
      setResult(null);
      const job =
        kind === "issues"
          ? service.ownIssues(page)
          : service.workflowList(
            kind,
            page,
            kind === "documents" ? scope : undefined,
          );
      job
        .then((value) => {
          if (active) {
            if (!Array.isArray(value?.items) || !Number.isFinite(value.total))
              throw new Error("Invalid record list response.");
            setResult(value);
          }
        })
        .catch((failure) => {
          if (active) setError(failure.message);
        })
        .finally(() => {
          if (active) setBusy(false);
        });
      return () => {
        active = false;
      };
    }, [service, kind, page, scope, revision]),
  );
  const createRoute = {
    fuel: "Add fuel",
    bills: "Workshop bill",
    issues: "Report issue",
    documents: "Upload document",
    support: "New support ticket",
  }[kind];
  const useModernList = kind === "issues" || kind === "fuel" || kind === "bills";
  if (useModernList) {
    const isIssues = kind === "issues";
    const isBills = kind === "bills";
    const addLabel = isIssues ? "Add Issue" : isBills ? "Add Workshop Bill" : "Add Fuel";
    const hasMorePages = result ? page * 30 < result.total : false;
    const isLastPage = !hasMorePages;
    return (
      <Page navigation={navigation} title={labels[kind]} allowEmpty>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={addLabel}
          onPress={() => navigation.navigate(createRoute, { scope })}
          style={({ pressed }) => [listStyles.primaryCta, pressed && { opacity: 0.9 }]}
        >
          <Ionicons name="add" size={20} color="#FFFFFF" />
          <AppText style={listStyles.primaryCtaText}>
            {addLabel}
          </AppText>
        </Pressable>

        {busy && <AppText muted>Loading records…</AppText>}
        {error && (
          <>
            <AppText color={colors.error}>{error}</AppText>
            <Button
              label="Retry"
              onPress={() => setRevision((value) => value + 1)}
            />
          </>
        )}

        {result && (
          <>
            <View style={listStyles.metaBarRow}>
              <View style={listStyles.recordsPill}>
                <AppText style={listStyles.recordsPillText}>
                  {result.total} Records
                </AppText>
              </View>
              <View style={listStyles.metaBarDivider} />
              <View style={listStyles.pageTag}>
                <AppText style={listStyles.pageTagText}>Page {page}</AppText>
                <Ionicons name="chevron-down" size={14} color="#1E293B" />
              </View>
            </View>

            {result.items.map((row) => (
              <ModernRecordCard
                key={idOf(row)}
                row={row}
                kind={kind}
                onPress={() =>
                  navigation.navigate("Operation detail", { kind, id: idOf(row) })
                }
              />
            ))}

            <View style={listStyles.paginationRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous Page"
                disabled={page === 1}
                onPress={() => setPage((value) => value - 1)}
                style={({ pressed }) => [
                  listStyles.pageBtn,
                  page === 1 && listStyles.pageBtnDisabled,
                  pressed && page !== 1 && { opacity: 0.85 },
                ]}
              >
                <Ionicons
                  name="arrow-back"
                  size={16}
                  color={page === 1 ? "#94A3B8" : "#1D4ED8"}
                />
                <AppText
                  style={[
                    listStyles.pageBtnText,
                    page === 1 && listStyles.pageBtnTextDisabled,
                  ]}
                >
                  Previous Page
                </AppText>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next Page"
                disabled={!hasMorePages}
                onPress={() => setPage((value) => value + 1)}
                style={({ pressed }) => [
                  listStyles.pageBtn,
                  !hasMorePages && listStyles.pageBtnDisabled,
                  pressed && hasMorePages && { opacity: 0.85 },
                ]}
              >
                <AppText
                  style={[
                    listStyles.pageBtnText,
                    !hasMorePages && listStyles.pageBtnTextDisabled,
                  ]}
                >
                  Next Page
                </AppText>
                <Ionicons
                  name="arrow-forward"
                  size={16}
                  color={!hasMorePages ? "#94A3B8" : "#1D4ED8"}
                />
              </Pressable>
            </View>

            {(!result.items.length || isLastPage) && (
              <View style={listStyles.emptyWrap}>
                <EmptyCloudIllustration />
                <AppText style={listStyles.emptyTitle}>
                  {result.items.length === 0
                    ? isIssues
                      ? "No issues to show"
                      : isBills
                        ? "No workshop bills to show"
                        : "No fuel logs to show"
                    : isIssues
                      ? "No more issues to show"
                      : isBills
                        ? "No more workshop bills to show"
                        : "No more fuel logs to show"}
                </AppText>
                <AppText style={listStyles.emptySubtitle}>
                  {isIssues
                    ? "Add a new issue to get started"
                    : isBills
                      ? "Add a new workshop bill to get started"
                      : "Add a new fuel log to get started"}
                </AppText>
              </View>
            )}
          </>
        )}
      </Page>
    );
  }
  return (
    <Page navigation={navigation} title={labels[kind]} allowEmpty>
      {kind === "support" && SUPPORT_CONTACTS.map((contact) => (
        <MenuRow key={contact.phone} title={contact.name} detail={contact.displayPhone} icon="call-outline" onPress={() => callSupportContact(contact)} />
      ))}
      {kind === "documents" && scope === "personal" && <DigiLockerVerifyCard language={language} callbackUrl={route.params?.digiLockerCallbackUrl} onVerified={() => setRevision((value) => value + 1)} />}
      <Button
        label={`Add ${kind === "documents" ? "document" : kind === "support" ? "support ticket" : kind === "issues" ? "issue" : kind === "bills" ? "workshop bill" : "fuel"}`}
        onPress={() => navigation.navigate(createRoute, { scope })}
      />
      {kind === "documents" && (
        <Select
          label="Document owner"
          value={scope}
          onChange={(value) => {
            setScope(value);
            setPage(1);
          }}
          values={[
            ["personal", "My documents"],
            ["vehicle", "Assigned truck"],
          ]}
        />
      )}
      {busy && <AppText muted>Loading records…</AppText>}
      {error && (
        <>
          <AppText color={colors.error}>{error}</AppText>
          <Button
            label="Retry"
            onPress={() => setRevision((value) => value + 1)}
          />
        </>
      )}
      {result && (
        <>
          <AppText muted>
            {result.total} records · Page {page}
          </AppText>
          {result.items.map((row) => (
            kind === "documents" ? (
              <Card key={idOf(row)} style={{ gap: 10 }}>
                <MenuRow
                  title={titleOf(row, kind)}
                  detail={statusOf(row, kind)}
                  onPress={() =>
                    navigation.navigate("Operation detail", { kind, id: idOf(row) })
                  }
                />
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Button
                    label="Edit"
                    variant="secondary"
                    style={{ flex: 1 }}
                    onPress={() =>
                      navigation.navigate("Operation detail", {
                        kind,
                        id: idOf(row),
                        edit: true,
                      })
                    }
                  />
                  <Button
                    label="Delete"
                    variant="danger"
                    style={{ flex: 1 }}
                    onPress={() => {
                      const runDelete = () => {
                        setBusy(true);
                        service
                          .deleteDriverDocument(idOf(row))
                          .then(() => setRevision((value) => value + 1))
                          .catch((failure) => {
                            setError(failure.message);
                            setBusy(false);
                          });
                      };
                      if (Platform.OS === "web") {
                        // eslint-disable-next-line no-undef
                        if (window.confirm("Delete this document?")) runDelete();
                      } else {
                        Alert.alert(
                          "Delete document?",
                          "This document will be permanently removed.",
                          [
                            { text: "Cancel", style: "cancel" },
                            { text: "Delete", style: "destructive", onPress: runDelete },
                          ],
                        );
                      }
                    }}
                  />
                </View>
              </Card>
            ) : (
              <MenuRow
                key={idOf(row)}
                title={titleOf(row, kind)}
                detail={statusOf(row, kind)}
                onPress={() =>
                  navigation.navigate("Operation detail", { kind, id: idOf(row) })
                }
              />
            )
          ))}
          {!result.items.length && (
            <AppText muted>No records in this view.</AppText>
          )}
          <Button
            label="Previous page"
            disabled={page === 1}
            onPress={() => setPage((value) => value - 1)}
          />
          <Button
            label="Next page"
            disabled={page * 30 >= result.total}
            onPress={() => setPage((value) => value + 1)}
          />
        </>
      )}
    </Page>
  );
}
export function RecordDetail({ navigation, route }) {
  const { service, refresh } = useDriverData();
  const kind = route.params?.kind || "documents";
  const id = route.params?.id;
  const [record, setRecord] = useState(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(true);
  const [editing, setEditing] = useState(!!route.params?.edit);
  const [docType, setDocType] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [saving, setSaving] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setBusy(true);
      setRecord(null);
      setError("");
      (kind === "issues"
        ? service.ownIssue(id)
        : service.workflowDetail(kind, id)
      )
        .then((value) => {
          if (active) {
            setRecord(value);
            if (kind === "documents" && value) {
              setDocType(value.docType || "");
              setExpiryDate(value.expiryDate ? String(value.expiryDate).slice(0, 10) : "");
            }
          }
        })
        .catch((failure) => {
          if (active) setError(failure.message);
        })
        .finally(() => {
          if (active) setBusy(false);
        });
      return () => {
        active = false;
      };
    }, [service, kind, id, revision]),
  );
  async function saveDocumentEdit() {
    if (!record || saving) return;
    setSaving(true);
    setError("");
    try {
      const updated = await service.updateDriverDocument(id, {
        ...(docType ? { docType } : {}),
        expiryDate: expiryDate ? expiryDate : null,
      });
      setRecord(updated);
      setEditing(false);
      refresh().catch(() => { });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }
  function confirmDeleteDocument() {
    const runDelete = async () => {
      setSaving(true);
      setError("");
      try {
        await service.deleteDriverDocument(id);
        refresh().catch(() => { });
        navigation.goBack();
      } catch (failure) {
        setError(failure.message);
        setSaving(false);
      }
    };
    if (Platform.OS === "web") {
      // eslint-disable-next-line no-undef
      if (window.confirm("Delete this document?")) runDelete();
    } else {
      Alert.alert(
        "Delete document?",
        "This document will be permanently removed.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Delete", style: "destructive", onPress: runDelete },
        ],
      );
    }
  }
  const detailIconName =
    kind === "documents"
      ? "document-text-outline"
      : kind === "fuel"
        ? "water-outline"
        : kind === "bills"
          ? "receipt-outline"
          : kind === "issues"
            ? "construct-outline"
            : "help-circle-outline";
  const detailTitle = record ? titleOf(record, kind) : "";
  const detailStatus = record ? statusOf(record, kind) : "";
  const isVehicleDoc = record?.entityType === "VEHICLE";
  const docTypeOptions = (
    isVehicleDoc
      ? ["RC", "PUC", "FITNESS_CERTIFICATE"]
      : ["DRIVER_LICENSE", "PAN", "AADHAAR"]
  ).map((value) => [value, value.replaceAll("_", " ")]);
  if (docType && !docTypeOptions.some(([code]) => code === docType)) {
    docTypeOptions.unshift([docType, docType.replaceAll("_", " ")]);
  }
  return (
    <Page navigation={navigation} title="Record details" allowEmpty>
      {busy && <AppText muted>Loading…</AppText>}
      {error && (
        <>
          <AppText color={colors.error}>{error}</AppText>
          <Button
            label="Reload record"
            onPress={() => setRevision((value) => value + 1)}
          />
        </>
      )}
      {record && (
        <>
          <View style={detailStyles.summaryCard}>
            <View style={detailStyles.iconWrap}>
              <View style={detailStyles.raysOverlay} pointerEvents="none">
                <Svg width={22} height={22} viewBox="0 0 22 22" fill="none">
                  <Line x1="14" y1="3" x2="17" y2="8" stroke="#1D4ED8" strokeWidth="2.2" strokeLinecap="round" />
                  <Line x1="6" y1="7" x2="12" y2="11" stroke="#1D4ED8" strokeWidth="2.2" strokeLinecap="round" />
                  <Line x1="3" y1="15" x2="9" y2="15" stroke="#1D4ED8" strokeWidth="2.2" strokeLinecap="round" />
                </Svg>
              </View>
              <View style={detailStyles.iconBox}>
                <Ionicons name={detailIconName} size={26} color="#1D4ED8" />
              </View>
            </View>
            <View style={detailStyles.summaryMain}>
              <AppText style={detailStyles.summaryTitle}>{detailTitle}</AppText>
              <View style={detailStyles.summaryStatusRow}>
                <Ionicons name="checkmark-circle" size={16} color="#16A34A" />
                <AppText style={detailStyles.summaryStatusText}>
                  {detailStatus}
                </AppText>
              </View>
            </View>
          </View>
          {kind === "fuel" && (() => {
            const refuelDate = record.refuelTime ? new Date(record.refuelTime) : null;
            const validDate = refuelDate && Number.isFinite(refuelDate.getTime());
            const dateStr = validDate
              ? refuelDate.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
              : "—";
            const timeStr = validDate
              ? refuelDate.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true })
              : "—";
            return (
              <View style={detailStyles.fuelCard}>
                <View style={detailStyles.fuelGridRow}>
                  <View style={detailStyles.fuelTile}>
                    <View style={detailStyles.fuelCircleIcon}>
                      <MaterialCommunityIcons name="gas-station" size={18} color="#FFFFFF" />
                    </View>
                    <View style={detailStyles.fuelTileText}>
                      <AppText style={detailStyles.fuelValue} numberOfLines={1}>
                        {formatLitres(record.litres)} L
                      </AppText>
                      <AppText style={detailStyles.fuelLabel}>Fuel Quantity</AppText>
                    </View>
                  </View>

                  <View style={detailStyles.fuelTile}>
                    <View style={detailStyles.fuelCircleIcon}>
                      <AppText style={detailStyles.fuelRupeeSymbol}>₹</AppText>
                    </View>
                    <View style={detailStyles.fuelTileText}>
                      <AppText style={detailStyles.fuelValue} numberOfLines={1}>
                        ₹ {record.totalAmount != null ? Number(record.totalAmount) : "—"}
                      </AppText>
                      <AppText style={detailStyles.fuelLabel}>Amount</AppText>
                    </View>
                  </View>
                </View>

                <View style={detailStyles.fuelGridRow}>
                  <View style={detailStyles.fuelTile}>
                    <View style={detailStyles.fuelPlainIcon}>
                      <MaterialCommunityIcons name="gas-station" size={26} color="#2563EB" />
                    </View>
                    <View style={detailStyles.fuelTileText}>
                      <AppText style={detailStyles.fuelValue} numberOfLines={1}>
                        {record.fuelType || "DIESEL"}
                      </AppText>
                      <AppText style={detailStyles.fuelLabel}>Fuel Type</AppText>
                    </View>
                  </View>

                  <View style={detailStyles.fuelTile}>
                    <View style={detailStyles.fuelPlainIcon}>
                      <Ionicons name="calendar-outline" size={24} color="#2563EB" />
                    </View>
                    <View style={detailStyles.fuelTileText}>
                      <AppText style={detailStyles.fuelValue} numberOfLines={1}>
                        {dateStr}
                      </AppText>
                      <AppText style={detailStyles.fuelLabel}>Date</AppText>
                    </View>
                  </View>
                </View>

                <View style={detailStyles.fuelTimeTile}>
                  <Ionicons name="time-outline" size={24} color="#2563EB" />
                  <View style={{ gap: 1 }}>
                    <AppText style={detailStyles.fuelValue}>{timeStr}</AppText>
                    <AppText style={detailStyles.fuelLabel}>Time</AppText>
                  </View>
                </View>

                {record.odometerReading != null && (
                  <View style={detailStyles.fuelTimeTile}>
                    <Ionicons name="speedometer-outline" size={22} color="#2563EB" />
                    <View style={{ gap: 1 }}>
                      <AppText style={detailStyles.fuelValue}>{record.odometerReading} km</AppText>
                      <AppText style={detailStyles.fuelLabel}>Odometer</AppText>
                    </View>
                  </View>
                )}

                <FileLink url={record.receipt?.publicUrl} />
              </View>
            );
          })()}
          {kind === "documents" && (
            <>
              <FileLink url={record.publicUrl} mimeType={record.mimeType} />
              {record.captureReview && (
                <View style={detailStyles.reviewCard}>
                  <View style={detailStyles.reviewTopRow}>
                    <View style={detailStyles.clockCircle}>
                      <Ionicons name="time" size={22} color="#2563EB" />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText style={detailStyles.reviewTitle}>
                        {record.isVerified
                          ? "Verified"
                          : "Saved · Awaiting owner review"}
                      </AppText>
                      <AppText style={detailStyles.reviewDetected}>
                        Detected:{" "}
                        {captureKindLabel(record.captureReview.classifiedKind)}
                      </AppText>
                      {captureWarnings(record.captureReview).filter(
                        (line) =>
                          !record.isVerified || line !== "Awaiting owner review",
                      ).length > 0 ? (
                        <AppText style={detailStyles.reviewDetected}>
                          {captureWarnings(record.captureReview)
                            .filter(
                              (line) =>
                                !record.isVerified ||
                                line !== "Awaiting owner review",
                            )
                            .join(" ")}
                        </AppText>
                      ) : null}
                    </View>
                  </View>
                  <View style={detailStyles.reviewDivider} />
                  <View style={detailStyles.reviewInfoRow}>
                    <Ionicons name="information-circle" size={20} color="#3B82F6" />
                    <AppText style={detailStyles.reviewInfoText}>
                      These are suggestions from the photo. No expense or payment
                      has been created.
                    </AppText>
                  </View>
                </View>
              )}
              {editing ? (
                <Card style={{ gap: 12 }}>
                  <AppText variant="h3">Edit document</AppText>
                  <Select
                    label="Document type"
                    value={docType}
                    onChange={setDocType}
                    disabled={saving}
                    values={docTypeOptions}
                  />
                  <DateField
                    label="Expiry date (optional)"
                    includeTime={false}
                    value={expiryDate}
                    onChange={setExpiryDate}
                    disabled={saving}
                  />
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <Button
                      label="Cancel"
                      variant="secondary"
                      style={{ flex: 1 }}
                      disabled={saving}
                      onPress={() => setEditing(false)}
                    />
                    <Button
                      label="Save changes"
                      style={{ flex: 1 }}
                      loading={saving}
                      onPress={saveDocumentEdit}
                    />
                  </View>
                </Card>
              ) : (
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Button
                    label="Edit document"
                    variant="secondary"
                    style={{ flex: 1 }}
                    disabled={saving}
                    onPress={() => setEditing(true)}
                  />
                  <Button
                    label="Delete document"
                    variant="danger"
                    style={{ flex: 1 }}
                    loading={saving}
                    onPress={confirmDeleteDocument}
                  />
                </View>
              )}
            </>
          )}
          {kind === "bills" && (
            <>
              <FileLink url={record.sourceFile?.publicUrl} />
              {record.scanStatus === "FAILED" && (
                <AppText color={colors.error}>
                  Photo stored; OCR could not read the bill. Fleet review is
                  required.
                </AppText>
              )}
              {record.fields?.map((field) => (
                <MenuRow
                  key={field.field}
                  title={field.label || field.field}
                  detail={`${field.confirmedValue ?? field.value ?? "Not read"} · ${field.status}${field.confidence != null ? ` · ${field.confidence}% confidence` : ""}`}
                />
              ))}
            </>
          )}
          {kind === "issues" && (
            <>
              <AppText>
                {record.pairingHeadline || "Truck pairing unavailable"}
              </AppText>
              {record.dispatch?.resolutionNote && (
                <AppText>{record.dispatch.resolutionNote}</AppText>
              )}
              {record.photos?.map((photo, index) => (
                <FileLink
                  key={photo.fileKey || index}
                  url={photo.url || photo.publicUrl}
                  label={`Open photo ${index + 1}`}
                />
              ))}
            </>
          )}
          {kind === "support" && (
            <>
              <AppText>{record.description}</AppText>
              {record.attachments?.map((file, index) => (
                <FileLink
                  key={file.fileKey || index}
                  url={file.url || file.publicUrl}
                  label={file.originalName || "Open attachment"}
                />
              ))}
              {record.purgedAt && (
                <AppText muted>
                  This conversation has been purged by the support retention
                  policy.
                </AppText>
              )}
              {record.messages?.map((message) => (
                <Card key={idOf(message)}>
                  <AppText weight="bold">
                    {message.author?.name || "Support"}
                  </AppText>
                  <AppText>{message.body}</AppText>
                  {message.attachments?.map((file, index) => (
                    <FileLink
                      key={file.fileKey || index}
                      url={file.url || file.publicUrl}
                      label="Open reply attachment"
                    />
                  ))}
                </Card>
              ))}
              {!record.purgedAt && (
                <Button
                  label="Reply"
                  onPress={() =>
                    navigation.navigate("Reply to support", { ticketId: id })
                  }
                />
              )}
            </>
          )}
        </>
      )}
    </Page>
  );
}
export function OperationalForm({ navigation, route }) {
  if (kindFor(route) === "fuel")
    return <FuelLogFormScreen navigation={navigation} route={route} />;
  return <OtherOperationalForm navigation={navigation} route={route} />;
}
function OtherOperationalForm({ navigation, route }) {
  const { service, data, refresh } = useDriverData();
  const { user } = useAuth();
  const kind = kindFor(route);
  const org = typeof user.orgId === "object" ? user.orgId?._id : user.orgId;
  const fixedDocType = route.params?.docType || null;
  const draftKey = `workflow:${org}:${user._id}:${kind}:${route.params?.tripId || route.params?.ticketId || route.params?.scope || ""}:${fixedDocType || ""}`;
  const [fields, setFields] = useState({
    station: "",
    litres: "",
    amountInr: "",
    fuelType: "DIESEL",
    fillingType: "PARTIAL",
    odometerReading: "",
    refuelTime: new Date().toISOString(),
    scope: route.params?.scope || "personal",
    docType:
      fixedDocType ||
      ((route.params?.scope || "personal") === "vehicle" ? "RC" : "DRIVER_LICENSE"),
    expiryDate: "",
    title: "",
    description: "",
    category: "OTHER",
    priority: "MEDIUM",
  });
  const [asset, setAsset] = useState(null);
  const [saved, setSaved] = useState(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);
  const [warning, setWarning] = useState("");
  const sending = useRef(false);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(draftKey)
      .then((value) => {
        if (!active) return;
        if (value) {
          const draft = JSON.parse(value);
          setSaved(draft);
          setFields(draft.fields);
          setAsset(draft.asset);
        }
        setReady(true);
      })
      .catch(() =>
        setError(
          "Saved submission could not be restored. Check your history before starting a new entry.",
        ),
      );
    return () => {
      active = false;
    };
  }, [draftKey]);
  const locked = !!saved || busy;
  const update = (key, value) => setFields((old) => ({ ...old, [key]: value }));
  async function pick(camera = false, document = false) {
    setError("");
    try {
      let result;
      if (document)
        result = await DocumentPicker.getDocumentAsync({
          type: ["image/*", "application/pdf"],
          copyToCacheDirectory: true,
        });
      else {
        if (
          camera &&
          (await ImagePicker.requestCameraPermissionsAsync()).status !==
          "granted"
        )
          throw new Error("Camera permission is required to take a photo.");
        result = await (
          camera
            ? ImagePicker.launchCameraAsync
            : ImagePicker.launchImageLibraryAsync
        )({ mediaTypes: ["images"], quality: 0.85 });
      }
      if (!result.canceled) {
        const item = result.assets[0];
        if ((item.size || item.fileSize || 0) > 10 * 1024 * 1024)
          throw new Error("Choose a file smaller than 10 MB.");
        const selected = {
          ...item,
          name: item.name || item.fileName || "photo.jpg",
        };
        setAsset(selected);
      }
    } catch (failure) {
      setError(failure.message);
    }
  }
  function payload() {
    const requestId = Crypto.randomUUID();
    if (kind === "documents") {
      if (!asset) throw new Error("Select a document file.");
      return {
        clientRequestId: requestId,
        scope: fields.scope,
        docType: fields.docType,
        ...(fields.expiryDate && { expiryDate: fields.expiryDate }),
      };
    }
    if (kind === "bills") {
      if (!asset || !data?.vehicle)
        throw new Error("Select a bill photo and link a truck.");
      return { clientRequestId: requestId, vehicleId: data.vehicle.id };
    }
    if (kind === "issues") {
      if (fields.description.trim().length < 3)
        throw new Error("Describe the issue.");
      return {
        clientIncidentId: requestId,
        type: "BREAKDOWN",
        note: fields.description.trim(),
        reportedAt: new Date().toISOString(),
      };
    }
    if (kind === "reply") {
      if (!fields.description.trim()) throw new Error("Write your reply.");
      return { clientRequestId: requestId, body: fields.description.trim() };
    }
    if (fields.title.trim().length < 5 || fields.description.trim().length < 10)
      throw new Error(
        "Enter a subject of at least 5 characters and a description of at least 10 characters.",
      );
    return {
      clientRequestId: requestId,
      subject: fields.title.trim(),
      description: fields.description.trim(),
      category: fields.category,
      priority: fields.priority,
    };
  }
  async function submit() {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    setWarning("");
    try {
      const frozen = saved || {
        payload: payload(),
        fields,
        asset: asset
          ? { uri: asset.uri, name: asset.name, mimeType: asset.mimeType }
          : null,
      };
      await AsyncStorage.setItem(draftKey, JSON.stringify(frozen));
      setSaved(frozen);
      const path =
        kind === "issues"
          ? "incident"
          : kind === "reply"
            ? `support/${route.params.ticketId}/messages`
            : kind;
      const response = await service.uploadWorkflow(
        path,
        frozen.payload,
        asset,
        (event) =>
          setProgress(
            event.total ? Math.round((event.loaded / event.total) * 100) : null,
          ),
      );
      setDone(kind === "issues" ? response : response.record);
      setWarning(response.warning || "");
      await AsyncStorage.removeItem(draftKey).catch(() =>
        setWarning(
          "Saved on the server. Local draft cleanup failed; check history before creating another entry.",
        ),
      );
      await refresh().catch(() =>
        setWarning(
          "Saved on the server. Refresh your history to see the entry.",
        ),
      );
    } catch (failure) {
      setError(
        `${failure.message} Retry keeps the same submission ID. Check history before starting another entry.`,
      );
    } finally {
      sending.current = false;
      setBusy(false);
      setProgress(null);
    }
  }
  const fileFirst = ["fuel", "bills", "documents"].includes(kind);
  const attachment = (
    <AttachmentPicker
      title={
        { fuel: "Fuel receipt", bills: "Workshop bill", documents: "Document" }[
        kind
        ] || "Attachment"
      }
      hint={
        {
          fuel: "Take a clear photo of the pump bill or receipt.",
          bills:
            "The original workshop bill. OCR proposes values for your fleet to review.",
          documents: "A clear photo or PDF of the original document.",
        }[kind] || "Optional photo or PDF."
      }
      asset={asset}
      locked={!!saved}
      disabled={busy}
      onCamera={() => pick(true)}
      onGallery={() => pick(false)}
      onFile={() => pick(false, true)}
      onRemove={() => setAsset(null)}
    />
  );
  const text = (key, label, options = {}) => (
    <TextField
      key={key}
      label={label}
      accessibilityLabel={label}
      value={fields[key]}
      onChangeText={(value) => update(key, value)}
      editable={!locked}
      {...options}
    />
  );
  function newEntry() {
    const reset = async () => {
      await AsyncStorage.removeItem(draftKey);
      setSaved(null);
      setDone(null);
      setReady(true);
      setError("");
      setAsset(null);
    };
    const message =
      "Check history first. A timed-out submission may already have been saved.";
    if (Platform.OS === "web") {
      // eslint-disable-next-line no-undef
      if (window.confirm(message))
        reset().catch((failure) => setError(failure.message));
    } else
      Alert.alert("Start a new entry?", message, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Start new entry",
          onPress: () => reset().catch((failure) => setError(failure.message)),
        },
      ]);
  }

  return (
    <Page navigation={navigation} title={route.name} allowEmpty>
      {done ? (
        <>
          <Card>
            <AppText variant="h2">Saved on the server</AppText>
            <AppText>
              {kind === "bills"
                ? `Bill photo stored. OCR status: ${done.scanStatus}. Extracted values need fleet review.`
                : kind === "documents" && done.captureReview
                  ? `Photo saved as ${captureKindLabel(done.captureReview.classifiedKind)}. Awaiting owner review.`
                  : "Your entry was confirmed by the server."}
            </AppText>
            {kind === "documents" &&
              done.captureReview &&
              captureWarnings(done.captureReview).map((line) => (
                <AppText key={line} muted>
                  {line}
                </AppText>
              ))}
            {warning && <AppText color={colors.error}>{warning}</AppText>}
          </Card>
          <Button label="Done" onPress={() => navigation.goBack()} />
        </>
      ) : (
        <>
          {!ready ? (
            <AppText muted>Restoring submission…</AppText>
          ) : (
            <>
              {saved && (
                <AppText muted>
                  Retrying your saved submission. Its content stays fixed to
                  prevent duplicate entries.
                </AppText>
              )}
              {fileFirst && attachment}
              {warning ? <AppText muted>{warning}</AppText> : null}
              {kind === "documents" && (
                <>
                  {fixedDocType ? (
                    <View style={{ gap: 8 }}>
                      <AppText variant="label" muted>
                        Document owner
                      </AppText>
                      <View style={detailStyles.readOnlyField}>
                        <AppText weight="semibold">
                          {fields.scope === "vehicle" ? "Assigned truck" : "My document"}
                        </AppText>
                      </View>
                    </View>
                  ) : (
                    <Select
                      label="Document owner"
                      value={fields.scope}
                      onChange={(value) => {
                        update("scope", value);
                        update("docType", value === "vehicle" ? "RC" : "DRIVER_LICENSE");
                      }}
                      disabled={locked}
                      values={[
                        ["personal", "My document"],
                        ["vehicle", "Assigned truck"],
                      ]}
                    />
                  )}
                  {fixedDocType ? (
                    <View style={{ gap: 8 }}>
                      <AppText variant="label" muted>
                        Document type
                      </AppText>
                      <View style={detailStyles.readOnlyField}>
                        <AppText weight="semibold">
                          {String(fields.docType).replaceAll("_", " ")}
                        </AppText>
                      </View>
                    </View>
                  ) : (
                    <Select
                      label="Document type"
                      value={fields.docType}
                      onChange={(value) => update("docType", value)}
                      disabled={locked}
                      values={(fields.scope === "personal"
                        ? ["DRIVER_LICENSE", "PAN", "AADHAAR"]
                        : ["RC", "PUC", "FITNESS_CERTIFICATE"]
                      ).map((value) => [value, value.replaceAll("_", " ")])}
                    />
                  )}
                  <DateField
                    label="Expiry date (optional)"
                    includeTime={false}
                    value={fields.expiryDate}
                    onChange={(value) => update("expiryDate", value)}
                    disabled={locked}
                  />
                </>
              )}
              {kind === "support" && (
                <>
                  {text("title", "Subject")}
                  {text("description", "Describe the problem", {
                    multiline: true,
                  })}
                  <Select
                    label="Category"
                    value={fields.category}
                    onChange={(value) => update("category", value)}
                    disabled={locked}
                    values={[
                      "FUEL",
                      "TRIPS",
                      "VEHICLES",
                      "DRIVERS",
                      "ACCOUNT_ACCESS",
                      "DATA_ISSUE",
                      "OTHER",
                    ].map((value) => [value, value.replaceAll("_", " ")])}
                  />
                </>
              )}
              {(kind === "issues" || kind === "reply") &&
                text(
                  "description",
                  kind === "reply" ? "Your reply" : "Describe the issue",
                  { multiline: true },
                )}
              {!fileFirst && attachment}
              {progress != null && <AppText>Uploading: {progress}%</AppText>}
              <Button
                label={
                  saved
                    ? "Retry same submission"
                    : kind === "bills"
                      ? "Upload bill for OCR"
                      : "Save entry"
                }
                loading={busy}
                onPress={submit}
              />
            </>
          )}
          {error && (
            <AppText accessibilityRole="alert" color={colors.error}>
              {error}
            </AppText>
          )}
          {(saved || !ready) && (
            <Button
              label="Start a separate entry"
              variant="secondary"
              disabled={busy}
              onPress={newEntry}
            />
          )}
        </>
      )}
    </Page>
  );
}

function formatCardDate(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatRelativeTime(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return "—";
  const diffMs = Math.max(0, Date.now() - parsed.getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr${hrs === 1 ? "" : "s"} ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  const months = Math.floor(days / 30);
  return `${months} mo ago`;
}

function statusPillStyle(statusText) {
  const s = String(statusText || "").toUpperCase();
  if (s.includes("REJECT") || s.includes("DISPUT") || s.includes("CANCEL") || s.includes("FAIL")) {
    return { bg: "#FEE2E2", dot: "#DC2626", text: "#B91C1C" };
  }
  if (s.includes("PENDING") || s.includes("REVIEW") || s.includes("PROGRESS") || s.includes("WAIT")) {
    return { bg: "#FEF3C7", dot: "#D97706", text: "#B45309" };
  }
  return { bg: "#DCFCE7", dot: "#16A34A", text: "#15803D" };
}

function ModernRecordCard({ row, kind, onPress }) {
  const isIssues = kind === "issues";
  const isBills = kind === "bills";
  const rawDate = row.report?.reportedAt || row.createdAt || row.date || row.at;
  const statusLabel = String(
    isIssues
      ? row.status || "OPEN"
      : isBills
        ? row.reviewedAt
          ? "REVIEWED"
          : row.scanStatus || "AWAITING REVIEW"
        : row.reviewStatus || row.status || "RECORDED"
  )
    .replaceAll("_", " ")
    .toUpperCase();
  const pill = statusPillStyle(statusLabel);

  const codeOrAmount = isIssues
    ? row.incidentNumber || `#${String(idOf(row) || "").slice(-6).toUpperCase()}`
    : isBills
      ? row.amount != null
        ? `₹${Number(row.amount).toLocaleString("en-IN")}`
        : `#${String(idOf(row) || "").slice(-6).toUpperCase()}`
      : row.litres != null
        ? `${formatLitres(row.litres)} L`
        : row.amount != null
          ? `₹${Number(row.amount).toLocaleString("en-IN")}`
          : `#${String(idOf(row) || "").slice(-6).toUpperCase()}`;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [listStyles.recordCard, pressed && { opacity: 0.92 }]}
    >
      <View style={listStyles.recordTopRow}>
        <View style={listStyles.iconBox}>
          {isBills ? (
            <Ionicons name="receipt" size={24} color="#1D4ED8" />
          ) : (
            <MaterialCommunityIcons name="gas-station" size={26} color="#1D4ED8" />
          )}
          {isIssues ? (
            <View style={listStyles.alertBadge}>
              <AppText style={listStyles.alertBadgeText}>!</AppText>
            </View>
          ) : null}
        </View>

        <View style={listStyles.recordMain}>
          <AppText style={listStyles.recordTitle} numberOfLines={2}>
            {titleOf(row, kind)}
          </AppText>
          <View style={[listStyles.statusPill, { backgroundColor: pill.bg }]}>
            <View style={[listStyles.statusDot, { backgroundColor: pill.dot }]} />
            <AppText style={[listStyles.statusText, { color: pill.text }]}>
              {statusLabel}
            </AppText>
          </View>
        </View>

        <Ionicons name="chevron-forward" size={18} color="#1E293B" />
      </View>

      <View style={listStyles.recordFooter}>
        <View style={listStyles.footerCell}>
          <Ionicons name="calendar-outline" size={14} color="#64748B" />
          <AppText style={listStyles.footerText} numberOfLines={1}>
            {formatCardDate(rawDate)}
          </AppText>
        </View>
        <View style={listStyles.footerDivider} />
        <View style={listStyles.footerCell}>
          <Ionicons
            name={isIssues ? "document-text-outline" : isBills ? "receipt-outline" : "water-outline"}
            size={14}
            color="#64748B"
          />
          <AppText style={listStyles.footerText} numberOfLines={1}>
            {codeOrAmount}
          </AppText>
        </View>
        <View style={listStyles.footerDivider} />
        <View style={listStyles.footerCell}>
          <Ionicons name="time-outline" size={14} color="#64748B" />
          <AppText style={listStyles.footerText} numberOfLines={1}>
            {formatRelativeTime(rawDate)}
          </AppText>
        </View>
      </View>
    </Pressable>
  );
}

function EmptyCloudIllustration() {
  return (
    <Svg width={150} height={105} viewBox="0 0 150 105" fill="none">
      {/* Soft background cloud */}
      <Path
        d="M32 76H118C128 76 135 69 135 60C135 51 128 45 120 45C118 30 105 20 89 20C76 20 65 27 60 37C57 35 53 34 48 34C36 34 27 43 27 54C21 56 17 61 17 67C17 72 23 76 32 76Z"
        fill="#EEF2FF"
      />
      {/* Document card */}
      <Rect x="48" y="24" width="46" height="58" rx="8" fill="#DCE6FF" />
      <Line x1="57" y1="37" x2="82" y2="37" stroke="#60A5FA" strokeWidth="3.5" strokeLinecap="round" />
      <Line x1="57" y1="47" x2="85" y2="47" stroke="#93C5FD" strokeWidth="3.5" strokeLinecap="round" />
      <Line x1="57" y1="57" x2="73" y2="57" stroke="#93C5FD" strokeWidth="3.5" strokeLinecap="round" />
      {/* Magnifying glass */}
      <Circle cx="86" cy="62" r="11" fill="#FFFFFF" stroke="#1D4ED8" strokeWidth="3.2" />
      <Line x1="94" y1="70" x2="103" y2="79" stroke="#1D4ED8" strokeWidth="3.8" strokeLinecap="round" />
      {/* Accent rays */}
      <Line x1="104" y1="22" x2="108" y2="14" stroke="#1D4ED8" strokeWidth="2.4" strokeLinecap="round" />
      <Line x1="112" y1="27" x2="119" y2="21" stroke="#1D4ED8" strokeWidth="2.4" strokeLinecap="round" />
      <Line x1="115" y1="36" x2="122" y2="36" stroke="#1D4ED8" strokeWidth="2.4" strokeLinecap="round" />
    </Svg>
  );
}

const listStyles = StyleSheet.create({
  primaryCta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#1D4ED8",
    borderRadius: 28,
    paddingVertical: 15,
    paddingHorizontal: 20,
    shadowColor: "#1D4ED8",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 3,
  },
  primaryCtaText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  metaBarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 4,
  },
  recordsPill: {
    backgroundColor: "#1D4ED8",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  recordsPillText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  metaBarDivider: {
    width: 1,
    height: 18,
    backgroundColor: "#CBD5E1",
  },
  pageTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  pageTagText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1E293B",
  },
  recordCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 16,
    shadowColor: "#1E2238",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  recordTopRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  alertBadge: {
    position: "absolute",
    top: -5,
    right: -5,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
  alertBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "900",
    lineHeight: 13,
  },
  recordMain: {
    flex: 1,
    marginLeft: 14,
    marginRight: 8,
    gap: 6,
  },
  recordTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
  },
  statusPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 11.5,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  recordFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    marginTop: 14,
    paddingTop: 10,
  },
  footerCell: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flexShrink: 1,
  },
  footerDivider: {
    width: 1,
    height: 14,
    backgroundColor: "#CBD5E1",
    marginHorizontal: 6,
  },
  footerText: {
    fontSize: 12.5,
    color: "#475569",
    fontWeight: "500",
  },
  paginationRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 4,
  },
  pageBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#FFFFFF",
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  pageBtnDisabled: {
    opacity: 0.55,
  },
  pageBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1D4ED8",
  },
  pageBtnTextDisabled: {
    color: "#94A3B8",
  },
  emptyWrap: {
    alignItems: "center",
    paddingVertical: 20,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#1E293B",
    marginTop: 6,
  },
  emptySubtitle: {
    fontSize: 13.5,
    color: "#64748B",
  },
});

const detailStyles = StyleSheet.create({
  summaryCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#1E2238",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  iconWrap: {
    position: "relative",
    paddingTop: 6,
    paddingLeft: 6,
  },
  raysOverlay: {
    position: "absolute",
    top: -4,
    left: -4,
    zIndex: 1,
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },
  summaryMain: {
    flex: 1,
    marginLeft: 16,
    gap: 5,
  },
  summaryTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A",
  },
  summaryStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  summaryStatusText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#475569",
  },
  openFileBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#2563EB",
    borderRadius: 16,
    paddingVertical: 15,
    paddingHorizontal: 20,
    shadowColor: "#2563EB",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 3,
  },
  openFileDivider: {
    width: 1,
    height: 20,
    backgroundColor: "rgba(255, 255, 255, 0.45)",
    marginHorizontal: 14,
  },
  openFileText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  reviewCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderLeftWidth: 4,
    borderLeftColor: "#2563EB",
    padding: 16,
    shadowColor: "#1E2238",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
    gap: 14,
  },
  reviewTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  clockCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#E0EAFF",
    alignItems: "center",
    justifyContent: "center",
  },
  reviewTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  reviewDetected: {
    fontSize: 14,
    color: "#334155",
  },
  reviewDivider: {
    height: 1,
    backgroundColor: "#E2E8F0",
  },
  reviewInfoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  reviewInfoText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: "#334155",
  },
  fuelCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 16,
    gap: 12,
    shadowColor: "#1E2238",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  fuelGridRow: {
    flexDirection: "row",
    gap: 12,
  },
  fuelTile: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#F1F5FF",
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  fuelCircleIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
  },
  fuelRupeeSymbol: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "700",
    lineHeight: 21,
  },
  fuelPlainIcon: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  fuelTileText: {
    flex: 1,
    gap: 2,
  },
  fuelValue: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  fuelLabel: {
    fontSize: 12.5,
    color: "#64748B",
    fontWeight: "500",
  },
  fuelTimeTile: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    backgroundColor: "#F1F5FF",
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  readOnlyField: {
    minHeight: 50,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  previewBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.94)",
    paddingTop: 44,
    paddingBottom: 24,
    paddingHorizontal: 16,
  },
  previewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  previewTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "700",
  },
  previewCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  previewBody: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  previewImage: {
    width: "100%",
    height: "100%",
  },
  previewFallback: {
    alignItems: "center",
    gap: 14,
    padding: 24,
  },
  previewFallbackText: {
    color: "#E2E8F0",
    fontSize: 15,
    textAlign: "center",
  },
  previewExternalBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#2563EB",
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
  },
});
