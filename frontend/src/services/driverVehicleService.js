import client from './client';

/**
 * Driver ↔ truck, the one way the app is allowed to learn it.
 *
 * DriverVehicleAssignment is the ONLY driver-to-truck record (F1), and its
 * intervals are half-open — [from, to) — so the instant a truck changes hands
 * belongs to exactly one driver. The app does not compute that; it asks for the
 * assignment covering a given instant and the backend applies its own
 * `coveringFilter`, which is the same predicate every reader in the codebase
 * uses. A second interpretation of the interval in the app would be exactly the
 * place the two start to disagree — at the handover, which is the one moment
 * that matters.
 *
 * The previous behaviour was to take `vehicles[0]` out of `GET /vehicles`:
 * "the first truck this org owns is my truck". That is a constant wearing a
 * hat — it is wrong for every driver except the alphabetically first, and it
 * silently names a truck nobody assigned.
 *
 * → { data: [{ _id, driverId, vehicleId, startDate, endDate, source,
 *              vehicle: { registrationNumber, model } }] }
 */
export async function listAssignmentsCovering({ driverId, activeOn, limit = 5 } = {}) {
  const params = { activeOn: activeOn || new Date().toISOString(), limit };
  if (driverId) params.driverId = driverId;
  const res = await client.get('/driver-vehicle-assignments', { params });
  return res.data?.data ?? res.data;
}

export default { listAssignmentsCovering };