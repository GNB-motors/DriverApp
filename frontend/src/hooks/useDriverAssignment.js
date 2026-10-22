import { useAuth } from '../context/AuthContext';
import { apiConfigured } from '../services/client';
import { useApi } from './useApi';
import driverVehicleService from '../services/driverVehicleService';

/**
 * Which truck am I on RIGHT NOW — asked of DriverVehicleAssignment, the only
 * driver↔truck record there is.
 *
 *   const { vehicleId, vehicle, status, source } = useDriverAssignment();
 *
 * status is deliberately four-valued, because the three interesting cases look
 * the same if you squash them into "no vehicle":
 *
 *   'paired'      exactly one assignment covers this instant.
 *   'none'        the record says no truck is assigned to this driver now.
 *   'ambiguous'   more than one covers it. The record is inconsistent; the app
 *                 does NOT pick one — a wrong truck on a fuel bill is worse
 *                 than no truck, and half-open intervals mean this should not
 *                 happen unless somebody wrote overlapping rows.
 *   'unknown'     the server could not answer. Never rendered as "unassigned".
 *
 * `vehicle` is the populated truck (registrationNumber, model) the backend
 * returned; the app does not join it to a second list of vehicles to find a
 * name.
 */
export function useDriverAssignment({ driverId } = {}) {
  const { token, user } = useAuth();
  const id = driverId || user?._id || user?.id || null;

  const { data, loading, error, refetch } = useApi(
    () => driverVehicleService.listAssignmentsCovering({ driverId: id }),
    [id],
    { enabled: apiConfigured() && !!token && !!id, fallback: null },
  );

  const rows = Array.isArray(data) ? data : (data?.results || data?.items || data?.rows || []);
  let status = 'unknown';
  if (error) status = 'unknown';
  else if (!loading) status = rows.length === 1 ? 'paired' : (rows.length === 0 ? 'none' : 'ambiguous');

  const row = status === 'paired' ? rows[0] : null;
  const vehicle = row ? (row.vehicleId && typeof row.vehicleId === 'object' ? row.vehicleId : row.vehicle) : null;

  return {
    vehicleId: vehicle ? vehicle._id || vehicle.id || null : null,
    vehicle,
    assignment: row,
    status,
    // Stated, not implied: every value here came from the assignment record.
    source: status === 'paired' ? (row.source || 'DRIVER_VEHICLE_ASSIGNMENT') : null,
    loading,
    error,
    refetch,
  };
}

export default useDriverAssignment;