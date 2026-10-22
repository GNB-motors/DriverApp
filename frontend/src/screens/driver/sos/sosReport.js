/**
 * What the SOS screen says about the report it just filed.
 *
 * Pure on purpose: this is the part a driver reads while their truck is on the
 * shoulder, and it is the part that has to be honest about what actually
 * happened. Before the incident backend existed the screen said "not sent to
 * your owner automatically", which was true. Now it sends — so it must be true
 * about the other half too: whether the owner knows WHICH truck it is, or will
 * have to ring and ask.
 *
 * Nothing here is phrased to reassure. A report that reached the server but
 * could not be tied to a truck says exactly that.
 */

/** Driver-facing names for the lifecycle states the backend records. */
export const STATUS_LABEL = {
  OPEN: 'waiting to be picked up',
  ACKNOWLEDGED: 'seen by your owner',
  MECHANIC_ASSIGNED: 'someone has been sent',
  RESOLVED: 'closed',
};

/**
 * One idempotency key per SOS.
 *
 * Not a security token — it only has to be distinct between two reports from
 * one phone — but it must be long enough that the backend's `min(8)` accepts
 * it, and stable across retries of the SAME report. The screen mints it once
 * when the SOS opens and reuses it for every "Try again" tap.
 */
export function newClientIncidentId() {
  const stamp = Date.now().toString(36);
  const noise = Math.random().toString(36).slice(2, 10);
  return `sos-${stamp}-${noise}`;
}

/** The truck plate, when the report came back with one. */
function plateOf(incident) {
  return incident?.truck?.registrationNumber || incident?.truck?.vehicleId || '';
}

/**
 * Turn the request state into the three lines the screen shows.
 *
 * @param {'sending'|'sent'|'failed'} state
 * @param {object|null} incident the created incident, when there is one
 * @param {Error|null} error the failure, when there was one
 * @param {{hasFix?: boolean}} [opts] whether the phone actually had a fix to send
 * @returns {{ tone: 'muted'|'ok'|'bad', headline: string, detail: string, reason: string }}
 */
export function reportStatus(state, incident, error, { hasFix = true } = {}) {
  if (state === 'sending') {
    return {
      tone: 'muted',
      headline: 'Telling your owner…',
      detail: 'Sending what kind of trouble and where your phone says you are.',
      reason: '',
    };
  }

  if (state === 'failed') {
    return {
      tone: 'bad',
      headline: 'Not sent',
      detail:
        'Nothing was filed — we could not reach your owner. Call for help and share your location yourself.',
      reason: error?.userMessage || error?.message || '',
    };
  }

  // state === 'sent'
  const reference = incident?.incidentNumber ? `Reported · ${incident.incidentNumber}` : 'Reported';
  const statusLabel = STATUS_LABEL[incident?.status] || 'sent';

  // No fix on the phone. The report still landed, and the owner still has the
  // driver, the time and the kind of trouble — but they have no pin, and this
  // screen must not imply one.
  if (!hasFix) {
    return {
      tone: 'muted',
      headline: reference,
      detail: `Sent to your owner · no GPS fix on your phone, so they have no location — expect them to call. It is ${statusLabel}.`,
      reason: 'NO_GPS_FIX',
    };
  }

  if (incident?.pairing?.resolved === false) {
    return {
      tone: 'muted',
      headline: reference,
      // The half of the truth that used to be missing: the report landed, but
      // the owner cannot tell which truck it is from the trip record and will
      // have to ask. Saying so beats a driver assuming a crew is on the way.
      detail: `Sent to your owner, but they could not match it to a truck — they will call you. It is ${statusLabel}.`,
      reason: incident?.pairing?.reason || '',
    };
  }

  const plate = plateOf(incident);
  return {
    tone: 'ok',
    headline: reference,
    detail: `Sent to your owner${plate ? ` · truck ${plate}` : ''} · ${statusLabel}.`,
    reason: '',
  };
}