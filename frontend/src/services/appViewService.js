import client from './client';

/**
 * App view — ask the server what this user may do, instead of carrying a
 * role → screen table in the app.
 *
 * The obvious build for "the app looks different for a driver, a fleet manager,
 * an owner and a customer" is a ROLE_PERMISSIONS map in the app. That map is a
 * constant cut-off wearing a hat: it cannot disagree with the backend in a way
 * anybody can see — it simply can, and does (a role it forgot falls through to
 * the driver's screens), it is wrong per org (a fleet manager's job differs per
 * fleet, which is why A4 added a triage helper at all), and nobody can check it
 * against what each role may actually do.
 *
 * So the app names the API operations its screens perform and the server
 * answers: for every `METHOD /path`, it runs the guards that the mounted route
 * itself enforces (authorize/checkPermission/requireFeature) with this user's
 * live role, resolved permissions and this org's feature flags.
 *
 * → { role, orgId, operations: { "GET /api/vehicles": { allowed, reason, … } } }
 *
 * `reason` is the guard that refused (ROLE / PERMISSION / FEATURE), NO_ROUTE
 * when this deployment mounts no such path, MALFORMED when the entry was not
 * `METHOD /path`, and ERROR when a guard could not reach its own decision — a
 * database being down is "unknown", not "denied", and appViewAccess.js keeps
 * the two apart.
 */
export async function resolveAppView(operations) {
  const res = await client.post('/app/v1/app-view/resolve', { operations });
  return res.data?.data ?? res.data;
}

export default { resolveAppView };