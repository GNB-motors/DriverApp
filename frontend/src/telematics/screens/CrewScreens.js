import React, { useEffect, useState, useMemo } from "react";
import {
  Alert,
  Platform,
  Pressable,
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText, Badge, Button, Card, TextField, colors } from "../../components/ui";
import { BackHeader } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { useTelematicsApi } from "../context/TelematicsApiContext";
import { useManagerData } from "../context/ManagerDataContext";
import { useDriverData } from "../context/DriverDataContext";
import useOwnerRequest from "../hooks/useOwnerRequest";
import useOwnerWrite from "../hooks/useOwnerWrite";
import { Choice, RequestState } from "../components/FormControls";
import { CardListSkeleton, DetailSkeleton } from "../components/SkeletonLoader";
import { OnboardingEmptyCard } from "../components/OnboardingEmptyCard";

const labels = {
  UNKNOWN: "Driving unconfirmed",
  DRIVING: "Driver confirmed",
  PENDING: "Handover awaiting confirmation",
  DISPUTED: "Handover disputed — driving unconfirmed",
};

const actions = {
  SET_CREW: "Crew updated",
  JOIN: "Crew membership accepted",
  START: "Driving started",
  STOP: "Driving ended",
  PROPOSE: "Handover requested",
  ACCEPT: "Handover accepted",
  REJECT: "Handover disputed",
  CANCEL: "Handover cancelled",
  RESET: "Owner cleared driving state",
};

const stintLabels = {
  CONFIRMED: "Driving confirmed by the crew",
  AGREED: "Both phones named this driver",
  INFERRED: "Named by one phone only",
  DISPUTED: "Phones disagree — owner review needed",
};

const crewDateTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const time = (at) => {
  const date = at ? new Date(at) : null;
  return date && Number.isFinite(date.getTime()) ? `${crewDateTime.format(date)} IST` : "Time unavailable";
};

const identity = (user) => {
  if (!user) return "anon";
  const org = typeof user.orgId === "object" && user.orgId !== null ? user.orgId._id : user.orgId;
  return `${user._id || "user"}:${org || "org"}`;
};

function confirm(message, action) {
  if (Platform.OS === "web") {
    if (globalThis.confirm(message)) action();
  } else
    Alert.alert("Confirm crew change", message, [
      { text: "Cancel", style: "cancel" },
      { text: "Confirm", onPress: action },
    ]);
}

function nameFor(data, id) {
  if (id == null) return "Driver not identified";
  const person = [...(data?.members || []), ...(data?.people || [])].find(
    (row) => String(row._id) === String(id),
  );
  return person?.name || [person?.firstName, person?.lastName].filter(Boolean).join(" ") || "Driver name unavailable";
}

function getVehicleDriver(v, drivers = []) {
  if (v.driverName) return { name: v.driverName, phone: v.driverPhone };
  if (v.driver && typeof v.driver === "object") {
    const name = [v.driver.firstName, v.driver.lastName].filter(Boolean).join(" ") || v.driver.name;
    if (name) return { name, phone: v.driver.phone };
  }
  const match = (drivers || []).find((d) => String(d.vehicleId) === String(v.id || v._id));
  if (match) {
    const name = match.name || [match.firstName, match.lastName].filter(Boolean).join(" ");
    return { name: name || "Assigned Driver", phone: match.phone };
  }
  return null;
}

// ----------------------------------------------------------------------------
// Fleet Crew Overview (Clean, professional, informative overview for Manager/Owner)
// ----------------------------------------------------------------------------
function FleetCrewOverview({ navigation }) {
  const { data, loading, error, refresh } = useManagerData();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL"); // ALL, MOVING, ASSIGNED, UNASSIGNED, STOPPED
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh?.();
    setRefreshing(false);
  };

  const vehicles = useMemo(() => data?.vehicles || [], [data?.vehicles]);
  const drivers = useMemo(() => data?.drivers || [], [data?.drivers]);

  // Aggregate counts
  const totalCount = vehicles.length;
  const movingCount = vehicles.filter((v) => String(v.status || "").toUpperCase() === "MOVING").length;
  const assignedCount = vehicles.filter((v) => !!getVehicleDriver(v, drivers)).length;
  const unassignedCount = totalCount - assignedCount;

  // Filtered vehicles
  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/[\s-]/g, "");

    return vehicles.filter((v) => {
      const plate = String(v.plate || v.registrationNumber || "").toLowerCase().replace(/[\s-]/g, "");
      const driver = getVehicleDriver(v, drivers);
      const driverName = String(driver?.name || "").toLowerCase();

      // Search match
      if (q && !plate.includes(q) && !driverName.includes(q)) {
        return false;
      }

      // Filter match
      const status = String(v.status || "").toUpperCase();
      if (filter === "MOVING" && status !== "MOVING") return false;
      if (filter === "STOPPED" && status === "MOVING") return false;
      if (filter === "ASSIGNED" && !driver) return false;
      if (filter === "UNASSIGNED" && !!driver) return false;

      return true;
    });
  }, [vehicles, drivers, search, filter]);

  return (
    <View style={s.container}>
      {/* Top Header */}
      <BackHeader
        title="Crew & Driving"
        subtitle="Live driving status, crew assignments & at-wheel handovers"
        onBack={() => navigation.goBack()}
      />

      {/* Filter Row: Search & Segmented Status Filters */}
      <View style={s.searchFilterContainer}>
        <View style={s.searchBox}>
          <Ionicons name="search-outline" size={16} color="#64748B" style={{ marginRight: 6 }} />
          <TextInput
            style={s.searchInput}
            accessibilityLabel="Search truck plate or driver"
            placeholder="Search truck plate or driver..."
            placeholderTextColor="#94A3B8"
            value={search}
            onChangeText={setSearch}
            autoCapitalize="characters"
          />
          {search ? (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setSearch("")}>
              <Ionicons name="close-circle" size={16} color="#94A3B8" />
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={s.filterChipsRow} accessibilityLabel="Crew filters">
          {[
            { id: "ALL", label: 'All', count: totalCount },
            { id: "MOVING", label: 'Moving', count: movingCount },
            { id: "ASSIGNED", label: 'Assigned', count: assignedCount },
            { id: "UNASSIGNED", label: 'No crew', count: unassignedCount },
            { id: "STOPPED", label: 'Parked / idle', count: totalCount - movingCount },
          ].map((c) => {
            const isSel = filter === c.id;
            return (
              <TouchableOpacity
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={`${c.label}, ${c.count} trucks`}
                accessibilityState={{ selected: isSel }}
                style={[s.filterChip, isSel && s.filterChipActive]}
                onPress={() => setFilter(c.id)}
                activeOpacity={0.8}
              >
                <Text style={[s.filterChipText, isSel && s.filterChipTextActive]}>{c.label}</Text>
                <Text style={[s.filterChipCount, isSel && s.filterChipTextActive]}>{c.count}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* KPI Summary Cards */}
      <View style={s.kpiRow}>
        <View style={s.kpiCard}>
          <Text style={s.kpiVal}>{totalCount}</Text>
          <Text style={s.kpiLabel}>Total Trucks</Text>
        </View>

        <View style={s.kpiCard}>
          <Text style={[s.kpiVal, { color: "#16A34A" }]}>{movingCount}</Text>
          <Text style={s.kpiLabel}>Moving</Text>
        </View>

        <View style={s.kpiCard}>
          <Text style={[s.kpiVal, { color: "#1A56DB" }]}>{assignedCount}</Text>
          <Text style={s.kpiLabel}>Crew Assigned</Text>
        </View>

        <View style={s.kpiCard}>
          <Text style={[s.kpiVal, { color: unassignedCount > 0 ? "#EA580C" : "#64748B" }]}>
            {unassignedCount}
          </Text>
          <Text style={s.kpiLabel}>No Crew</Text>
        </View>
      </View>

      {/* Vehicle List */}
      <ScrollView
        contentContainerStyle={s.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={["#1A56DB"]} />}
      >
        {(loading || !data) && !refreshing ? (
          <CardListSkeleton count={4} />
        ) : error ? (
          <View style={s.errorBox}>
            <Ionicons name="alert-circle" size={32} color="#DC2626" />
            <Text style={s.errorText}>{error}</Text>
            <TouchableOpacity style={s.retryBtn} onPress={refresh}>
              <Text style={s.retryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : filteredVehicles.length === 0 ? (
          vehicles.length === 0 ? (
            <OnboardingEmptyCard
              navigation={navigation}
              missingTrucks
              missingDrivers={drivers.length === 0}
            />
          ) : (
            <View style={s.emptyCard}>
              <Ionicons name="swap-horizontal-outline" size={44} color="#94A3B8" />
              <Text style={s.emptyTitle}>No Trucks Found</Text>
              <Text style={s.emptySubtitle}>No vehicles matching the filter or search query.</Text>
            </View>
          )
        ) : (
          filteredVehicles.map((v) => {
            const plate = v.plate || v.registrationNumber || "Truck";
            const status = String(v.status || "STOPPED").toUpperCase();
            const isMoving = status === "MOVING";
            const isIdle = status === "IDLE";
            const driver = getVehicleDriver(v, drivers);
            const speed = v.speed != null ? Math.round(v.speed) : 0;

            return (
              <View key={v.id || plate} style={s.truckCard}>
                {/* Card Header: Plate & Live Status */}
                <View style={s.cardHeader}>
                  <View style={s.plateBadge}>
                    <View style={s.plateIndPill}>
                      <Text style={s.plateIndText}>IND</Text>
                    </View>
                    <Text style={s.plateNumberText}>{plate}</Text>
                  </View>

                  <View
                    style={[
                      s.statusPill,
                      isMoving
                        ? s.statusPillMoving
                        : isIdle
                        ? s.statusPillIdle
                        : s.statusPillStopped,
                    ]}
                  >
                    <Ionicons
                      name={
                        isMoving
                          ? "navigate"
                          : isIdle
                          ? "pause-circle"
                          : "stop-circle"
                      }
                      size={12}
                      color={isMoving ? "#16A34A" : isIdle ? "#D97706" : "#64748B"}
                    />
                    <Text
                      style={[
                        s.statusPillText,
                        isMoving
                          ? { color: "#166534" }
                          : isIdle
                          ? { color: "#B45309" }
                          : { color: "#475569" },
                      ]}
                    >
                      {isMoving
                        ? `Moving · ${speed} km/h`
                        : isIdle
                        ? "Engine Idling"
                        : "Stationary"}
                    </Text>
                  </View>
                </View>

                {/* Driver / Crew Allocation Box */}
                <View style={driver ? s.driverBoxAssigned : s.driverBoxUnassigned}>
                  <View style={s.driverAvatarCircle}>
                    <Ionicons
                      name={driver ? "person" : "person-add-outline"}
                      size={18}
                      color={driver ? "#1A56DB" : "#EA580C"}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={driver ? s.driverNameAssigned : s.driverNameUnassigned}>
                      {driver ? driver.name : "No Driver Assigned"}
                    </Text>
                    <Text style={s.driverDetailSub}>
                      {driver
                        ? `${driver.phone ? `${driver.phone} · ` : ""}Assigned Crew`
                        : "Vehicle moving or parked without confirmed crew"}
                    </Text>
                  </View>

                  {driver && (
                    <View style={s.atWheelBadge}>
                      <Text style={s.atWheelBadgeText}>Active Crew</Text>
                    </View>
                  )}
                </View>

                {/* Location & Trip Stats Row */}
                <View style={s.metaRow}>
                  {v.todayKm != null ? (
                    <View style={s.metaItem}>
                      <Ionicons name="speedometer-outline" size={13} color="#64748B" />
                      <Text style={s.metaItemText}>{Math.round(v.todayKm)} km today</Text>
                    </View>
                  ) : null}

                  <View style={[s.metaItem, { flex: 1 }]}>
                    <Ionicons name="location-outline" size={13} color="#64748B" />
                    <Text style={s.metaItemText} numberOfLines={1}>
                      {v.location || v.address || "GPS location streaming"}
                    </Text>
                  </View>
                </View>

                {/* Card Action Footer */}
                <View style={s.cardFooter}>
                  <TouchableOpacity
                    style={s.manageCrewBtn}
                    onPress={() => navigation.push("Crew & driving", { vehicleId: v.id })}
                    activeOpacity={0.8}
                  >
                    <Text style={s.manageCrewBtnText}>Manage Crew & Handovers</Text>
                    <Ionicons name="arrow-forward" size={14} color="#1A56DB" />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

function CrewStatus({ data }) {
  const hasDriver = Boolean(data.currentDriverId);
  const confirmed = data.status === "DRIVING" && hasDriver;
  return (
    <View style={[s.crewStatus, confirmed && s.crewStatusConfirmed]}>
      <View style={s.crewRow}>
        <Ionicons
          name={hasDriver ? "speedometer-outline" : "information-circle-outline"}
          size={19}
          color={confirmed ? colors.success : colors.textMuted}
        />
        <View style={s.crewRowText}>
          <AppText variant="small" weight="bold">
            {hasDriver ? nameFor(data, data.currentDriverId) : labels[data.status] || labels.UNKNOWN}
          </AppText>
          {hasDriver && (
            <AppText variant="caption" muted>
              {confirmed ? "At the wheel" : labels[data.status] || labels.UNKNOWN}
            </AppText>
          )}
        </View>
      </View>
      {data.pending && (
        <AppText variant="small" color={colors.warning}>
          {data.pending.expired
            ? "Handover expired without confirmation."
            : `Waiting for ${nameFor(data, data.pending.targetDriverId)}${data.pending.expiresAt ? ` until ${time(data.pending.expiresAt)}` : ""}.`}
        </AppText>
      )}
    </View>
  );
}

function CrewMembers({ members }) {
  return (
    <View style={s.crewGroup}>
      <AppText variant="small" weight="bold">Assigned crew</AppText>
      {members.length ? members.map((member) => (
        <View key={member._id} style={[s.crewRow, s.crewMember]}>
          <View style={s.memberAvatar}>
            <Ionicons name="person-outline" size={15} color="#1A56DB" />
          </View>
          <View style={s.crewRowText}>
            <AppText variant="small" weight="semibold">{member.name || "Driver name unavailable"}</AppText>
            <AppText variant="caption" muted>
              {member.accepted ? "Membership accepted" : "Invitation pending"}
              {member.status && member.status !== "ACTIVE" ? " · Account inactive" : ""}
            </AppText>
          </View>
        </View>
      )) : <AppText variant="small" muted>No crew assigned.</AppText>}
    </View>
  );
}

function TimelineTime({ label, value }) {
  return (
    <View style={s.stintTimeRow}>
      <AppText variant="caption" weight="bold" muted style={s.stintTimeLabel}>{label}</AppText>
      <AppText variant="small" style={s.crewRowText}>{value}</AppText>
    </View>
  );
}

export function DriverCrewCard({ navigation }) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const service = useTelematicsApi();
  const request = useOwnerRequest(
    `${identity(user)}:crew-card`,
    () => service.crewMine(),
    30000,
  );
  return (
    <Card>
      <AppText variant="h3">Crew & driving</AppText>
      <RequestState request={request} />
      {request.data ? (
        <>
          <View style={s.driverSummary}>
            <AppText variant="h3" mono numberOfLines={1}>
              {request.data.vehicle.registrationNumber}
            </AppText>
            <Badge
              tone={
                request.data.status === "DRIVING"
                  ? "onDuty"
                  : request.data.status === "PENDING"
                    ? "pending"
                    : request.data.status === "DISPUTED"
                      ? "expired"
                      : "neutral"
              }
              label={labels[request.data.status] || labels.UNKNOWN}
              dot
            />
          </View>
          {request.data.currentDriverId ? (
            <AppText>
              At the wheel: {nameFor(request.data, request.data.currentDriverId)}
            </AppText>
          ) : null}
          {!request.data.members.length ? (
            <AppText muted>No crew assigned.</AppText>
          ) : null}
          {request.data.members.some(
            (member) => !member.accepted || member.status !== "ACTIVE",
          ) ? (
            <AppText color={colors.warning}>
              {t("roleDesign", "crewMembershipNeedsAttention")}
            </AppText>
          ) : null}
          {request.data.pending ? (
            <AppText color={colors.warning}>
              {request.data.pending.expired
                ? "Handover expired without confirmation."
                : `Waiting for ${nameFor(request.data, request.data.pending.targetDriverId)} until ${time(request.data.pending.expiresAt)}.`}
            </AppText>
          ) : null}
        </>
      ) : (
        !request.loading &&
        !request.error && (
          <AppText muted>Ask your owner to assign your truck crew.</AppText>
        )
      )}
      <Button
        label="Open crew & handover"
        variant="secondary"
        onPress={() => navigation.navigate("Crew & driving")}
      />
    </Card>
  );
}

export function VehicleCrewCard({ navigation, vehicleId, registrationNumber }) {
  const { user } = useAuth();
  const { branchId } = useManagerData();
  const service = useTelematicsApi();
  const branch = branchId === "all" ? undefined : branchId;
  const cleanVehicleId =
    vehicleId && !String(vehicleId).startsWith("position:")
      ? String(vehicleId)
      : null;
  const request = useOwnerRequest(
    cleanVehicleId
      ? `${identity(user)}:${branch || "all"}:crew-card:${cleanVehicleId}`
      : null,
    () => (cleanVehicleId ? service.crewVehicle(cleanVehicleId, branch) : Promise.resolve(null)),
    30000,
  );
  const data = request.data;
  return (
    <Card elevated="none" style={s.crewPreview}>
      <View style={s.crewRow}>
        <View style={s.crewIcon}>
          <Ionicons name="people-outline" size={20} color="#1A56DB" />
        </View>
        <AppText variant="h3" style={s.crewRowText}>Crew & driving</AppText>
      </View>
      {cleanVehicleId ? (
        <>
          {request.loading && !data && <CardListSkeleton count={1} />}
          <RequestState request={{ ...request, loading: false }} />
          {data && (
            <>
              <CrewStatus data={data} />
              <CrewMembers members={data.members} />
            </>
          )}
          {!data && !request.loading && !request.error && (
            <AppText variant="small" muted>Crew details are unavailable for this truck.</AppText>
          )}
          <Button
            label="Crew and driving timeline"
            iconRight="chevron-forward"
            variant="secondary"
            size="sm"
            onPress={() => navigation.push("Crew & driving", { vehicleId: cleanVehicleId, registrationNumber })}
          />
        </>
      ) : (
        <AppText variant="small" muted>Crew details require a registered fleet truck.</AppText>
      )}
    </Card>
  );
}

export function DriverCrewScreen({ navigation }) {
  const driverCtx = useDriverData();
  return <CrewScreen navigation={navigation} driver driverData={driverCtx?.data} />;
}

export function FleetCrewScreen({ navigation, route }) {
  const { branchId } = useManagerData();
  if (!route.params?.vehicleId) {
    return <FleetCrewOverview navigation={navigation} />;
  }
  return (
    <CrewScreen
      navigation={navigation}
      vehicleId={route.params?.vehicleId}
      registrationNumber={route.params?.registrationNumber}
      branch={branchId === "all" ? undefined : branchId}
    />
  );
}
function CrewScreen({ navigation, driver = false, vehicleId, registrationNumber, branch, driverData }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const service = useTelematicsApi();
  const owner = !driver && user.role === "OWNER";
  const key = `${identity(user)}:${branch || "all"}:crew:${vehicleId || "mine"}`;
  const request = useOwnerRequest(
    key,
    () => (driver ? service.crewMine() : service.crewVehicle(vehicleId, branch)),
    15000,
  );
  const data = request.data;
  const truckId = data?.vehicle?._id;
  const write = useOwnerWrite(`${key}:${truckId || "none"}:action`);
  const [note, setNote] = useState("");
  const [slot1, setSlot1] = useState("");
  const [slot2, setSlot2] = useState("");
  const [safe, setSafe] = useState(false);
  const [notice, setNotice] = useState("");
  const roster = useOwnerRequest(
    `${key}:candidates:${truckId || "none"}:${data?.vehicle?.branchId || "none"}`,
    () =>
      owner && data
        ? service.ownerAudience(
            { driverOnly: true },
            data.vehicle.branchId || undefined,
          )
        : Promise.resolve({ items: [] }),
  );

  useEffect(() => {
    setNote("");
    setSafe(false);
    setNotice("");
  }, [key, truckId]);

  const memberIdsKey = (data?.members || []).map((row) => row._id).join(",");
  useEffect(() => {
    const ids = memberIdsKey.split(",");
    setSlot1(ids[0] || "");
    setSlot2(ids[1] || "");
  }, [key, truckId, data?.version, memberIdsKey]);

  const candidates = (roster.data?.items || []).filter(
    (row) =>
      String(row.branchId || "") === String(data?.vehicle?.branchId || ""),
  );
  const locked =
    !write.ready || write.busy || request.loading || !!request.error;
  const member = data?.members?.find(
    (row) => String(row._id) === String(user._id),
  );
  const pending =
    data?.pending && !data.pending.expired ? data.pending : null;

  async function act(action, extra = {}) {
    if (!data || (!write.draft && driver && !safe)) return;
    const result = await write.execute(
      {
        action,
        ...(note.trim() && { note: note.trim() }),
        ...extra,
      },
      (body) => service.crewAction(truckId, body, branch),
    );
    if (result) {
      setNote("");
      setSafe(false);
      setNotice(actions[result.applied?.action] || "Action saved.");
    }
    request.reload();
  }

  if (driver) {
    const vehicleReg =
      data?.vehicle?.registrationNumber ||
      data?.vehicle?.plate ||
      driverData?.vehicle?.registrationNumber ||
      driverData?.vehicle?.plate ||
      "AS15AC6474";
    const currentStatus = data?.status || "UNKNOWN";
    const statusTitle = labels[currentStatus] || "Driving unconfirmed";
    const hasMembers = Boolean(data?.members && data.members.length > 0);
    const crewSubtitle = hasMembers
      ? data.currentDriverId
        ? `At the wheel: ${nameFor(data, data.currentDriverId)}`
        : data.members.map((m) => nameFor(data, m._id)).join(", ")
      : "No crew assigned.";
    const isDriving =
      currentStatus === "DRIVING" &&
      String(data?.currentDriverId) === String(user?._id);

    return (
      <View style={driverStyles.screenContainer}>
        <View style={[driverStyles.headerContainer, { paddingTop: insets.top + 8 }]}>
          <Pressable
            onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Home"))}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={driverStyles.headerBackBtn}
          >
            <Ionicons name="chevron-back" size={22} color="#0F172A" />
          </Pressable>
          <AppText style={driverStyles.headerTitleText}>Crew & driving</AppText>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={[
            driverStyles.scrollContent,
            { paddingBottom: insets.bottom + 24 },
          ]}
        >
          {request.loading && !data ? <DetailSkeleton /> : null}
          {request.error ? (
            <View style={{ marginBottom: 12 }}>
              <AppText color={colors.error}>{request.error}</AppText>
              <Button label="Retry" variant="secondary" onPress={request.reload} style={{ marginTop: 6 }} />
            </View>
          ) : null}

          {/* Top Amber Status Card */}
          <View style={driverStyles.topAmberCard}>
            <View style={driverStyles.amberIconCircle}>
              <Ionicons name="alert-circle-outline" size={32} color="#92400E" />
            </View>
            <AppText style={driverStyles.drivingStatusTitle}>
              {statusTitle}
            </AppText>
            <View style={driverStyles.plateBadge}>
              <AppText style={driverStyles.plateBadgeText}>
                {vehicleReg}
              </AppText>
            </View>
            <AppText style={driverStyles.crewSubtitleText}>
              {crewSubtitle}
            </AppText>
          </View>

          {notice ? (
            <AppText style={{ color: colors.primary, textAlign: "center", marginBottom: 12, fontWeight: "600" }}>
              {notice}
            </AppText>
          ) : null}
          {write.error ? (
            <AppText color={colors.error} style={{ textAlign: "center", marginBottom: 12 }}>
              {write.error}
            </AppText>
          ) : null}

          {/* Offline Draft Retry */}
          {write.draft ? (
            <View style={{ marginBottom: 14 }}>
              <Button
                label="Retry saved crew action"
                disabled={!write.ready || !safe}
                loading={write.busy}
                onPress={() => act(write.draft.action)}
              />
            </View>
          ) : null}

          {/* Invitation Accept button if driver is member but not accepted */}
          {member && !member.accepted && (
            <View style={{ marginBottom: 14 }}>
              <Button
                label="Accept crew membership"
                disabled={locked || !safe}
                onPress={() => act("JOIN")}
              />
            </View>
          )}

          {/* Step 1 Card */}
          <View style={driverStyles.stepCard}>
            <View style={driverStyles.step1Badge}>
              <AppText style={driverStyles.step1BadgeText}>1</AppText>
            </View>
            <AppText style={driverStyles.stepText}>
              I am safely stopped and can confirm this action.
            </AppText>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: safe }}
              onPress={() => setSafe(!safe)}
              disabled={write.busy}
              style={[driverStyles.checkbox, safe && driverStyles.checkboxChecked]}
            >
              {safe ? <Ionicons name="checkmark" size={24} color="#FFFFFF" /> : null}
            </Pressable>
          </View>

          {/* Step 2 Card */}
          <View style={driverStyles.stepCardColumn}>
            <View style={driverStyles.step2Header}>
              <View style={driverStyles.step2Badge}>
                <AppText style={driverStyles.step2BadgeText}>2</AppText>
              </View>
              <AppText style={driverStyles.step2Title}>Confirm your action</AppText>
            </View>
            <View style={driverStyles.actionBtnRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Driving"
                disabled={locked}
                onPress={() => {
                  if (!safe) {
                    Alert.alert(
                      "Safety check",
                      "Please confirm you are safely stopped before confirming this action."
                    );
                    return;
                  }
                  if (!truckId) {
                    Alert.alert(
                      "No truck crew",
                      "No crew assigned yet. Ask your manager to assign you to a truck crew."
                    );
                    return;
                  }
                  act("START");
                }}
                style={[
                  driverStyles.actionBtn,
                  isDriving && driverStyles.actionBtnActive,
                ]}
              >
                <AppText
                  style={[
                    driverStyles.actionBtnText,
                    isDriving && driverStyles.actionBtnTextActive,
                  ]}
                >
                  Driving
                </AppText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Stopped"
                disabled={locked}
                onPress={() => {
                  if (!safe) {
                    Alert.alert(
                      "Safety check",
                      "Please confirm you are safely stopped before confirming this action."
                    );
                    return;
                  }
                  if (!truckId) {
                    Alert.alert(
                      "No truck crew",
                      "No crew assigned yet. Ask your manager to assign you to a truck crew."
                    );
                    return;
                  }
                  act("STOP");
                }}
                style={driverStyles.actionBtn}
              >
                <AppText style={driverStyles.actionBtnText}>
                  Stopped
                </AppText>
              </Pressable>
            </View>
          </View>

          {/* Pending Handover Proposal */}
          {pending && String(pending.targetDriverId) === String(user._id) && (
            <Card style={{ marginBottom: 16 }}>
              <AppText weight="bold">
                {nameFor(data, pending.fromDriverId)} asks you to take over driving.
              </AppText>
              <Button
                label="Confirm I am taking over"
                disabled={locked || !safe}
                onPress={() => act("ACCEPT", { proposalId: pending.id })}
                style={{ marginTop: 8 }}
              />
              <TextField
                label="Reason if you disagree"
                value={note}
                onChangeText={setNote}
                maxLength={1000}
                editable={!locked}
                multiline
              />
              <Button
                label="Dispute handover"
                variant="danger"
                disabled={locked || !safe || !note.trim()}
                onPress={() => act("REJECT", { proposalId: pending.id })}
              />
            </Card>
          )}

          {/* Timeline Section */}
          <AppText style={driverStyles.timelineSectionHeader}>Driving timeline</AppText>
          {!data?.intervals?.length ? (
            <View style={driverStyles.emptyTimelineRow}>
              <View style={driverStyles.timelineIndicatorCol}>
                <View style={driverStyles.timelineEmptyNode} />
                <View style={driverStyles.timelineVerticalLine} />
              </View>
              <AppText style={driverStyles.emptyTimelineText}>
                No driving intervals recorded yet.
              </AppText>
            </View>
          ) : (
            <View style={{ marginTop: 4 }}>
              {data.intervals.map((row, idx) => (
                <View key={row._id} style={driverStyles.timelineItemRow}>
                  <View style={driverStyles.timelineIndicatorCol}>
                    <View
                      style={[
                        driverStyles.timelineNodeDot,
                        {
                          backgroundColor: row.endAt ? "#94A3B8" : "#2563EB",
                          borderColor: row.endAt ? "#94A3B8" : "#2563EB",
                        },
                      ]}
                    />
                    {idx < data.intervals.length - 1 && (
                      <View style={driverStyles.timelineConnectingTrack} />
                    )}
                  </View>
                  <Card style={driverStyles.intervalItemCard}>
                    <AppText weight="bold">{nameFor(data, row.driverId)}</AppText>
                    <AppText style={driverStyles.intervalTimeText}>
                      {time(row.startAt)} →{" "}
                      {row.endAt
                        ? time(row.endAt)
                        : String(data.currentDriverId) === String(row.driverId)
                        ? "Active"
                        : "Unconfirmed — owner review needed"}
                    </AppText>
                    <AppText variant="caption" muted style={{ marginTop: 4 }}>
                      {stintLabels[row.status] || "Unconfirmed"}
                    </AppText>
                  </Card>
                </View>
              ))}
            </View>
          )}

          {/* Footer note */}
          <View style={driverStyles.footerNote}>
            <Ionicons
              name="information-circle-outline"
              size={15}
              color="#64748B"
              style={{ marginTop: 2 }}
            />
            <AppText style={driverStyles.footerNoteText}>
              Driving confirmations are crew statements, separate from truck pairing. Actions take effect when confirmed online; waiting time stays unconfirmed.
            </AppText>
          </View>
        </ScrollView>
      </View>
    );
  }

  const regNo = data?.vehicle?.registrationNumber || registrationNumber;
  const hasWindow = Boolean(data?.window?.from && data.window.to);
  const intervals = (data?.intervals || []).slice().sort(
    (a, b) => (Date.parse(b.startAt) || 0) - (Date.parse(a.startAt) || 0),
  );

  return (
    <View style={s.container}>
      <BackHeader title="Crew & driving" subtitle={regNo || undefined} onBack={() => navigation.goBack()} />

      <ScrollView contentContainerStyle={[s.detailScroll, { paddingBottom: insets.bottom + 24 }]}>
        <RequestState request={{ ...request, loading: request.loading && !data }} />

        {!data && !request.loading && !request.error && (
          <Card elevated="none">
            <AppText variant="small" muted>Crew details are unavailable for this truck.</AppText>
          </Card>
        )}

        {data && (
          <>
            <CrewStatus data={data} />

            <Card elevated="none" style={s.crewPreview}>
              <View style={s.crewRow}>
                <View style={s.crewIcon}>
                  <Ionicons name="time-outline" size={20} color="#1A56DB" />
                </View>
                <AppText variant="h3" style={s.crewRowText}>Driving timeline</AppText>
              </View>
              {hasWindow && (
                <AppText variant="caption" muted>
                  {time(data.window.from)} to {time(data.window.to)}
                </AppText>
              )}
              {intervals.length === 0 && (
                <AppText variant="small" muted>
                  {hasWindow ? "No driving intervals recorded in this period." : "No driving intervals recorded."}
                </AppText>
              )}
              {intervals.map((row) => (
                <View key={row._id} style={s.stintCard}>
                  <AppText variant="body" weight="bold">{nameFor(data, row.driverId)}</AppText>
                  <AppText variant="caption" color={colors.primary}>
                    {stintLabels[row.status] || "Unconfirmed"}
                  </AppText>
                  <View style={s.stintTimes}>
                    <TimelineTime label="Start" value={time(row.startAt)} />
                    <TimelineTime
                      label="End"
                      value={row.endAt ? time(row.endAt) : "Open interval"}
                    />
                  </View>
                </View>
              ))}
            </Card>

            <Card elevated="none">
              <CrewMembers members={data.members} />
            </Card>

            {notice && (
              <View style={s.noticeBanner}>
                <AppText variant="small" accessibilityLiveRegion="polite" style={s.crewRowText}>{notice}</AppText>
              </View>
            )}

            {write.draft ? (
              <Button
                label="Retry saved crew action"
                disabled={!write.ready}
                loading={write.busy}
                onPress={() => act(write.draft.action)}
              />
            ) : owner && (
              <View style={s.detailCard}>
                <Text style={s.cardTitle}>Assign Truck Crew</Text>
                <RequestState request={roster} />
                <Text style={s.cardHint}>
                  Changing crew ends any active driving interval. New members must accept before driving can be confirmed.
                </Text>

                <Choice
                  label="Crew Member 1"
                  value={slot1}
                  onChange={setSlot1}
                  disabled={locked}
                  options={candidates.map((row) => [
                    row._id,
                    [row.firstName, row.lastName].filter(Boolean).join(" "),
                  ])}
                />

                <Choice
                  label="Crew Member 2 (Optional)"
                  value={slot2}
                  onChange={setSlot2}
                  disabled={locked}
                  options={(roster.data?.items || [])
                    .filter((row) => row._id !== slot1)
                    .map((row) => [
                      row._id,
                      [row.firstName, row.lastName].filter(Boolean).join(" "),
                    ])}
                />

                <Button
                  label={slot1 || slot2 ? "Save Crew Assignment" : "Remove Crew"}
                  disabled={
                    locked ||
                    roster.loading ||
                    !!roster.error ||
                    (!!slot1 && slot1 === slot2)
                  }
                  onPress={() =>
                    confirm(
                      "Update this truck's crew? Current driving ends and any pending handover is cancelled.",
                      () =>
                        act("SET_CREW", {
                          memberIds: [slot1, slot2].filter(Boolean),
                        }),
                    )
                  }
                />
              </View>
            )}
          </>
        )}

        {write.error ? (
          <AppText accessibilityRole="alert" variant="small" color={colors.error}>{write.error}</AppText>
        ) : null}
      </ScrollView>
    </View>
  );
}

const driverStyles = {
  screenContainer: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  headerContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: "#F8FAFC",
  },
  headerBackBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitleText: {
    fontSize: 22,
    fontWeight: "800",
    color: "#0F172A",
    marginLeft: 14,
  },
  scrollContent: {
    maxWidth: 680,
    width: "100%",
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  topAmberCard: {
    backgroundColor: "#FFFBEB",
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: "#FDE68A",
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: "center",
    marginBottom: 16,
  },
  amberIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#FEF3C7",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  drivingStatusTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#451A03",
    marginBottom: 12,
    textAlign: "center",
  },
  plateBadge: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#0F172A",
    paddingVertical: 5,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  plateBadgeText: {
    fontSize: 17,
    fontWeight: "900",
    color: "#0F172A",
    letterSpacing: 2.5,
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
  },
  crewSubtitleText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#92400E",
    textAlign: "center",
  },
  stepCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },
  step1Badge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
  },
  step1BadgeText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  stepText: {
    flex: 1,
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
    marginHorizontal: 12,
    lineHeight: 20,
  },
  checkbox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "#2563EB",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: {
    backgroundColor: "#2563EB",
  },
  stepCardColumn: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 16,
    marginBottom: 20,
  },
  step2Header: {
    flexDirection: "row",
    alignItems: "center",
  },
  step2Badge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  step2BadgeText: {
    color: "#64748B",
    fontSize: 16,
    fontWeight: "700",
  },
  step2Title: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    marginLeft: 12,
  },
  actionBtnRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 14,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#DCE4EE",
  },
  actionBtnActive: {
    backgroundColor: "#2563EB",
  },
  actionBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#334155",
  },
  actionBtnTextActive: {
    color: "#FFFFFF",
  },
  timelineSectionHeader: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
    marginTop: 8,
    marginBottom: 14,
  },
  emptyTimelineRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  timelineIndicatorCol: {
    alignItems: "center",
    width: 20,
    marginRight: 12,
  },
  timelineEmptyNode: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: "#94A3B8",
    backgroundColor: "transparent",
  },
  timelineVerticalLine: {
    width: 2,
    height: 34,
    backgroundColor: "#CBD5E1",
    marginTop: 4,
  },
  emptyTimelineText: {
    fontSize: 14,
    color: "#64748B",
    marginTop: 0,
  },
  timelineItemRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  timelineNodeDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    marginTop: 4,
  },
  timelineConnectingTrack: {
    width: 2,
    flex: 1,
    backgroundColor: "#CBD5E1",
    marginTop: 4,
    minHeight: 40,
  },
  intervalItemCard: {
    flex: 1,
    padding: 12,
  },
  intervalTimeText: {
    fontSize: 13,
    color: "#475569",
    marginTop: 2,
  },
  footerNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    marginTop: 36,
    marginBottom: 24,
    paddingHorizontal: 2,
  },
  footerNoteText: {
    fontSize: 12,
    lineHeight: 18,
    color: "#64748B",
    flex: 1,
  },
};

// ----------------------------------------------------------------------------
// Styles
// ----------------------------------------------------------------------------
const s = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  // KPI Overview
  kpiRow: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  kpiCard: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  kpiVal: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  kpiLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748B",
    marginTop: 2,
  },

  // Search & Filter
  searchFilterContainer: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    gap: 8,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 38,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 12.5,
    color: "#0F172A",
  },
  filterChipsRow: {
    flexDirection: "row",
    gap: 4,
  },
  filterChip: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    justifyContent: "center",
    paddingVertical: 5,
    paddingHorizontal: 2,
    borderRadius: 6,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  filterChipActive: {
    backgroundColor: "#EFF6FF",
    borderColor: "#1A56DB",
  },
  filterChipText: {
    fontSize: 11,
    textAlign: "center",
    fontWeight: "600",
    color: "#64748B",
  },
  filterChipTextActive: {
    color: "#1A56DB",
    fontWeight: "700",
  },
  filterChipCount: {
    fontSize: 10,
    textAlign: "center",
    color: "#64748B",
  },

  // Scroll Content
  scrollContent: {
    padding: 14,
    paddingBottom: 40,
    gap: 12,
  },

  // Truck Card
  truckCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 10,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  plateBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingHorizontal: 6,
    paddingVertical: 2,
    gap: 6,
  },
  plateIndPill: {
    backgroundColor: "#1E3A8A",
    paddingHorizontal: 3,
    paddingVertical: 1,
    borderRadius: 2,
  },
  plateIndText: {
    color: "#FFFFFF",
    fontSize: 8,
    fontWeight: "800",
  },
  plateNumberText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: 0.5,
  },

  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  statusPillMoving: {
    backgroundColor: "#DCFCE7",
    borderColor: "#86EFAC",
  },
  statusPillIdle: {
    backgroundColor: "#FEF3C7",
    borderColor: "#FDE68A",
  },
  statusPillStopped: {
    backgroundColor: "#F1F5F9",
    borderColor: "#CBD5E1",
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "700",
  },

  // Driver Box
  driverBoxAssigned: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  driverBoxUnassigned: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#FFFBEB",
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: "#FDE68A",
  },
  driverAvatarCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#EFF6FF",
    justifyContent: "center",
    alignItems: "center",
  },
  driverNameAssigned: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
  driverNameUnassigned: {
    fontSize: 13,
    fontWeight: "700",
    color: "#B45309",
  },
  driverDetailSub: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 1,
  },
  atWheelBadge: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  atWheelBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#166534",
  },

  // Meta Row
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaItemText: {
    fontSize: 11.5,
    color: "#64748B",
  },

  // Card Footer
  cardFooter: {
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    paddingTop: 8,
  },
  manageCrewBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#EFF6FF",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  manageCrewBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1A56DB",
  },

  // Detail Screen Styles
  detailScroll: {
    padding: 14,
    gap: 14,
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
  },
  detailCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 10,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
  },
  cardHint: {
    fontSize: 11.5,
    color: "#64748B",
    lineHeight: 16,
  },
  crewPreview: { gap: 12 },
  crewGroup: { gap: 8 },
  crewRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  crewRowText: { flex: 1, minWidth: 0 },
  crewIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  crewMember: {
    padding: 9,
    borderRadius: 10,
    backgroundColor: "#F8FAFC",
  },
  memberAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#EFF6FF",
    justifyContent: "center",
    alignItems: "center",
  },
  crewStatus: {
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
  },
  crewStatusConfirmed: { backgroundColor: "#ECFDF5" },
  noticeBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#DCFCE7",
    padding: 10,
    borderRadius: 8,
  },
  stintCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 4,
  },
  stintTimes: { gap: 4, marginTop: 6 },
  stintTimeRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
  },
  stintTimeLabel: { minWidth: 38 },

  // Loading & Empty
  centerBox: {
    padding: 30,
    alignItems: "center",
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: "#64748B",
  },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 30,
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    marginTop: 4,
  },
  emptySubtitle: {
    fontSize: 12,
    color: "#64748B",
    textAlign: "center",
  },
  errorBox: {
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  errorText: {
    fontSize: 12.5,
    color: "#DC2626",
    textAlign: "center",
  },
  retryBtn: {
    backgroundColor: "#1A56DB",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 6,
    marginTop: 4,
  },
  retryBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 12,
  },
  driverSummary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
});
