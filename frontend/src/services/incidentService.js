import client, { postForm } from './client';

/**
 * DriverApp SOS — the incident report.
 * Backend: /api/driver/incidents (DRIVER role, Bearer + X-Org-Id via client).
 *
 * The endpoint is multipart, so even a report with no photo goes as FormData.
 * Every field here is optional except `type`: a phone with no fix still files,
 * and the backend records the missing fix as UNKNOWN rather than refusing the
 * report. Refusing would be the least honest outcome available to a driver
 * sitting on the shoulder of a highway.
 */

// Only keys the endpoint's strict Joi schema accepts are ever appended below;
// the backend rejects an unknown key, and a rejected SOS is worse than a terse one.

/**
 * File an SOS.
 *
 * `clientIncidentId` is the important argument. The screen mints ONE per SOS and
 * reuses it for every retry, so a driver on a flaky road signal who taps Retry
 * five times still produces one incident — not five rows that each put a crew on
 * the road for a truck that was already reported.
 *
 * `coords` is `{ latitude, longitude, accuracy, timestamp }` straight from
 * expo-location, or null when the phone could not get a fix.
 */
export async function reportIncident({ type, coords, clientIncidentId, platform, note } = {}) {
  const fd = new FormData();
  fd.append('type', String(type));

  if (coords && Number.isFinite(coords.latitude) && Number.isFinite(coords.longitude)) {
    fd.append('latitude', String(coords.latitude));
    fd.append('longitude', String(coords.longitude));
    if (Number.isFinite(coords.accuracy)) fd.append('accuracy', String(coords.accuracy));
    // The fix's own timestamp, not "now": a cached fix is still evidence of where
    // the phone was, and the age of it belongs in the record.
    const captured = coords.timestamp ? new Date(coords.timestamp) : null;
    if (captured && !Number.isNaN(captured.getTime())) {
      fd.append('locationCapturedAt', captured.toISOString());
      fd.append('locationSource', coords.fresh === false ? 'MANUAL' : 'DEVICE_GPS');
    }
  }

  if (clientIncidentId) fd.append('clientIncidentId', clientIncidentId);
  if (platform) fd.append('platform', platform);
  if (note) fd.append('note', String(note).slice(0, 1000));
  fd.append('reportedAt', new Date().toISOString());

  return postForm('/driver/incidents', fd);
}

/** What the driver filed, newest first — so the SOS screen can say what landed. */
export async function listMyIncidents(params = {}) {
  const res = await client.get('/driver/incidents', { params });
  return res.data?.data ?? res.data;
}

/** One of the caller's own incidents; another driver's reads as 404. */
export async function getMyIncident(id) {
  const res = await client.get(`/driver/incidents/${id}`);
  return res.data?.data ?? res.data;
}

export default { reportIncident, listMyIncidents, getMyIncident };