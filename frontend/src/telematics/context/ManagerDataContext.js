import { AppState } from "react-native";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTelematicsApi } from "./TelematicsApiContext";
import { useDriverStream } from "../realtime/useDriverStream";
import { useAuth } from "../../context/AuthContext";
const Context = createContext(null);
const idOf = (value) =>
  value && typeof value === "object" ? String(value._id || value.id || "") || null : value ? String(value) : null;
const normalizeBranch = (b) => {
  const id = idOf(b);
  if (!id) return null;
  return {
    ...b,
    id,
    name: b?.name || b?.branchName || b?.code || b?.city || "Main office",
  };
};
export function ManagerDataProvider({ children, audience = "manager" }) {
  const service = useTelematicsApi();
  const { user, organization } = useAuth();
  const userBranchObj = user?.branchId && typeof user.branchId === "object" ? user.branchId : null;
  const directBranchId = idOf(user?.branchId);
  const authAllowedIds = useMemo(() => {
    const ids = [];
    if (directBranchId) ids.push(directBranchId);
    if (Array.isArray(user?.allowedBranchIds)) {
      for (const id of user.allowedBranchIds) {
        const sId = idOf(id);
        if (sId && !ids.includes(sId)) ids.push(sId);
      }
    }
    return ids;
  }, [directBranchId, user?.allowedBranchIds]);
  // Enterprise-scoped managers may view multiple branches; single-branch managers stay scoped to theirs.
  const managerHasAllScope =
    audience !== "owner" && user?.role === "MANAGER" && user?.branchScopeAll === true;
  const locked = audience !== "owner" && user?.role === "MANAGER" && !managerHasAllScope;
  const [lastPush, setLastPush] = useState(null);
  const [rawBranches, setRawBranches] = useState(null);
  const [chosenBranch, setChosenBranch] = useState("all");
  const orgFallbackName =
    organization?.companyName || organization?.name || "Main office";
  const immediateBranchName =
    user?.branchName || userBranchObj?.name || null;

  const [state, setState] = useState({
    branchId: null,
    data: null,
    loading: true,
    error: null,
  });

  const { branches, branchId, canSwitchBranch } = useMemo(() => {
    const normalizedItems = (rawBranches || []).map(normalizeBranch).filter(Boolean);
    const authAssigned = (Array.isArray(user?.assignedBranches) ? user.assignedBranches : [])
      .map(normalizeBranch)
      .filter(Boolean);

    // Explicit branch assignments known on the authenticated user
    const explicitBranchId = directBranchId || (authAllowedIds.length === 1 ? authAllowedIds[0] : null);
    const hasExplicitBranchScope = Boolean(directBranchId || authAllowedIds.length > 0);

    // Owner OR Manager with all-branch enterprise scope: keep query branchId = "all" by default
    // so legacy org vehicles/drivers without branchId are never filtered out.
    if (!locked) {
      const singleOrgBranchName =
        user?.role === "MANAGER" && normalizedItems.length === 1 ? normalizedItems[0].name : null;
      const list = [
        {
          id: "all",
          name: singleOrgBranchName || "All branches",
        },
        ...(singleOrgBranchName ? [] : normalizedItems),
      ];
      return {
        branches: list,
        branchId: singleOrgBranchName ? "all" : chosenBranch,
        canSwitchBranch: !singleOrgBranchName && normalizedItems.length > 1,
      };
    }

    // Legacy Manager where neither user.branchId nor RBAC allowedBranchIds is set:
    // keep query branchId = "all" (omits X-Branch-Id just like before), while still resolving
    // an exact readable branch label in the header.
    if (!hasExplicitBranchScope) {
      const singleBranchName =
        normalizedItems.length === 1 ? normalizedItems[0].name : null;
      const label = singleBranchName || immediateBranchName || orgFallbackName;
      if (normalizedItems.length > 1) {
        const list = [{ id: "all", name: immediateBranchName || "All branches" }, ...normalizedItems];
        const validChoice = list.some((b) => b.id === chosenBranch) ? chosenBranch : "all";
        return {
          branches: list,
          branchId: validChoice,
          canSwitchBranch: true,
        };
      }
      return {
        branches: [{ id: "all", name: label }],
        branchId: "all",
        canSwitchBranch: false,
      };
    }

    // Explicitly branch-scoped Manager: resolve matching branches from /branches or user payload.
    const allowedSet = new Set(authAllowedIds);
    if (directBranchId) allowedSet.add(directBranchId);
    const matchedFromOrg = normalizedItems.filter((b) => allowedSet.has(b.id));
    const matchedFromAuth = authAssigned.filter((b) => allowedSet.has(b.id));
    const resolved =
      matchedFromOrg.length > 0
        ? matchedFromOrg
        : matchedFromAuth.length > 0
          ? matchedFromAuth
          : [{ id: explicitBranchId || "all", name: immediateBranchName || orgFallbackName }];

    if (resolved.length === 1) {
      return {
        branches: resolved,
        branchId: resolved[0].id,
        canSwitchBranch: false,
      };
    }

    const list = [
      { id: "all", name: `${resolved.length} branches` },
      ...resolved,
    ];
    const validChoice = list.some((b) => b.id === chosenBranch) ? chosenBranch : "all";
    return {
      branches: list,
      branchId: validChoice,
      canSwitchBranch: true,
    };
  }, [
    user?.role,
    user?.assignedBranches,
    locked,
    rawBranches,
    chosenBranch,
    authAllowedIds,
    directBranchId,
    immediateBranchName,
    orgFallbackName,
  ]);
  const setBranchId = useCallback(
    (id) => {
      if (canSwitchBranch) setChosenBranch(id || "all");
    },
    [canSwitchBranch],
  );
  // Every request a page makes without naming a branch carries the active one, so no
  // screen can read outside it. Runs before the fleet load below.
  useEffect(() => {
    service.setActiveBranch?.(branchId === "all" ? null : branchId);
  }, [service, branchId]);
  const sequence = useRef(0);
  const loadBranches = useCallback(async () => {
    try {
      const items = await service.branches();
      if (Array.isArray(items)) setRawBranches(items);
    } catch {
      /* The fleet requests still enforce server-side branch authorization. */
    }
  }, [service]);
  useEffect(() => {
    loadBranches();
  }, [loadBranches, user?.id, user?._id]);
  const refresh = useCallback(async () => {
    const current = ++sequence.current;
    service.setActiveBranch?.(branchId === "all" ? null : branchId);
    setState((old) => ({
      ...old,
      data: old.branchId === branchId ? old.data : null,
      loading: true,
      error: null,
    }));
    try {
      const data = await service.loadFleet(
        branchId === "all" ? undefined : branchId,
      );
      if (current === sequence.current)
        setState({ branchId, data, loading: false, error: null });
    } catch (error) {
      if (current === sequence.current)
        setState({
          branchId,
          data: null,
          loading: false,
          error: error.message,
        });
    }
  }, [service, branchId]);
  useEffect(() => {
    refresh();
    return () => {
      sequence.current += 1;
    };
  }, [refresh]);
  useEffect(() => {
    let active = true;
    let pending = false;
    const poll = async () => {
      if (pending || AppState.currentState !== "active") return;
      pending = true;
      try {
        const positions = await service.listPositions(
          branchId === "all" ? undefined : branchId,
        );
        if (active)
          setState((old) => {
            if (!old.data || old.branchId !== branchId) return old;
            const errors = { ...old.data.errors };
            delete errors.positions;
            return {
              ...old,
              data: {
                ...old.data,
                positions,
                errors,
                vehicles: service.mergePositions(
                  old.data.vehicles.filter(
                    (vehicle) => !vehicle.id.startsWith("position:"),
                  ),
                  positions,
                ),
              },
            };
          });
      } catch (error) {
        if (active)
          setState((old) =>
            old.data && old.branchId === branchId
              ? {
                  ...old,
                  data: {
                    ...old.data,
                    errors: { ...old.data.errors, positions: error.message },
                    vehicles: service.mergePositions(
                      old.data.vehicles.filter(
                        (vehicle) => !vehicle.id.startsWith("position:"),
                      ),
                      old.data.positions || [],
                    ),
                  },
                }
              : old,
          );
      } finally {
        pending = false;
      }
    };
    const timer = setInterval(poll, 30000);
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") poll();
    });
    return () => {
      active = false;
      clearInterval(timer);
      listener.remove();
    };
  }, [service, branchId]);
  const onStreamEvent = useCallback((frame) => {
    setLastPush({ event: frame.event, data: frame.data, at: Date.now() });
  }, []);
  const { connected: streamConnected } = useDriverStream({
    service,
    enabled: audience === "driver",
    onEvent: onStreamEvent,
  });
  const mutate = async (action) => {
    const result = await action(
      service,
      branchId === "all" ? undefined : branchId,
    );
    await refresh();
    return result;
  };
  const matching = state.branchId === branchId;
  return (
    <Context.Provider
      value={{
        data: matching ? state.data : null,
        loading: matching ? state.loading : true,
        error: matching ? state.error : null,
        branchId,
        branches,
        canSwitchBranch,
        branchName: branches.find((b) => String(b.id) === String(branchId))?.name || null,
        roleLabel: audience === "owner" ? "OWNER" : "FLEET MANAGER",
        selectBranch: setBranchId,
        setBranchId,
        refresh,
        mutate,
        service,
        streamConnected,
        lastPush,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useManagerData = () => useContext(Context);
