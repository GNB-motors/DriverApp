import { useAuth } from '../context/AuthContext';
import { apiConfigured } from '../services/client';
import { useApi } from './useApi';
import vehicleService from '../services/vehicleService';
import { useDriverAssignment } from './useDriverAssignment';

/**
 * Vehicle context for screens that need a vehicleId (fuel capture, repairs).
 *
 *   const { vehicleId, vehicle, vehicles, source, assignmentStatus } = useDriverVehicle();
 *
 * `vehicleId` is the truck DriverVehicleAssignment says this driver is on right
 * now — the only record that means "my truck". It USED to be `vehicles[0]`: the
 * first truck the org owns. That is a constant cut-off dressed as a fact, it is
 * wrong for every driver except the first, and it names a truck nobody assigned
 * to anyone. `source` says where the id came from, so a caller never has to
 * guess.
 *
 * `vehicles` is still the org's vehicle list, because fuel capture is a picker
 * and a field agent logs fuel for any vehicle in the org — that is a chooser,
 * not a driver↔truck claim, so it is not gated on an assignment.
 */
export function useDriverVehicle() {
  const { token, user } = useAuth();
  const { data, loading } = useApi(
    () => vehicleService.listVehicles(),
    [],
    { enabled: apiConfigured() && !!token, fallback: [] },
  );
  const rows = Array.isArray(data) ? data : (data?.results || data?.rows || data?.items || data?.data || []);
  const assignment = useDriverAssignment();

  // Field agents log fuel for any vehicle in the org, don't default one — and
  // they are not drivers, so an assignment would be the wrong record.
  const isAgent = user?.role === 'FIELD_AGENT';
  const isDriver = !isAgent && ['DRIVER', 'DRIVER_MANAGER'].includes(String(user?.role || ''));
  const defaultVehicleId = isDriver ? assignment.vehicleId : null;

  return {
    vehicleId: defaultVehicleId,
    vehicle: isDriver ? assignment.vehicle : null,
    vehicles: rows,
    loading,
    // Stated, not implied: 'DRIVER_VEHICLE_ASSIGNMENT' | null.
    source: isDriver ? assignment.source : null,
    // 'paired' | 'none' | 'ambiguous' | 'unknown' — see useDriverAssignment.
    assignmentStatus: isDriver ? assignment.status : null,
  };
}

export default useDriverVehicle;