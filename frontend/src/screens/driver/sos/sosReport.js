/**
 * What the SOS screen says about the report it just filed.
 *
 * Pure on purpose: this is the part a driver reads while their truck is on the
 * shoulder, and it is the part that has to be honest about what actually
 * happened. Before the incident backend existed the screen said "not sent to
 * your owner automatically", which was true. Now it FILES — so it must be true
 * about the other half too: whether the owner knows WHICH truck it is, or will
 * have to ring and ask.
 *
 * The wording is "recorded for your owner", not "sent to your owner", and that
 * is not a stylistic choice. There is no owner push and no web dispatch page yet,
 * so a driver who is told "sent" waits for a call that nobody has been told to
 * make. The report is on file; that is exactly what the screen says.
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
 * Should the screen send the same report once more, now that it has a position?
 *
 * The screen sends on mount and GPS takes seconds, so the common case is a
 * report filed with NO fix — and a dispatcher reading "no location, call the
 * driver" for a truck the phone could pin two seconds later. This is the app
 * half of the answer: when a fix arrives for a report that was filed without
 * one, send the SAME `clientIncidentId` again. The backend fills the blank in
 * and returns the same incident, so this is still exactly one incident and one
 * crew on the road.
 *
 * Pure, so it can be tested without a renderer. "Only once" is NOT here: that is
 * a fact about the screen's lifetime, so the component holds it in a ref.
 *
 * @param {'sending'|'sent'|'failed'} state the state of the report on screen
 * @param {boolean} hadFix whether the report that was filed carried a position
 * @param {boolean} hasFix whether the phone has a position now
 * @returns {boolean}
 */
export function shouldSendWithFix({ state, hadFix, hasFix }) {
  // Nothing to add, or the send is still in flight — sending again now would
  // race the one already on its way.
  if (!hasFix || state === 'sending') return false;
  // A report that already has a fix is never re-sent: the backend will not
  // overwrite it, and the driver would only be told about a pin that never moved.
  return state === 'sent' && !hadFix;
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
      headline: 'Recording your report…',
      detail: 'Sending what kind of trouble and where your phone says you are.',
      reason: '',
    };
  }

  if (state === 'failed') {
    return {
      tone: 'bad',
      headline: 'Not sent',
      detail:
        'Nothing was filed — the report did not reach us. Call for help and share your location yourself.',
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
      detail: `Recorded for your owner · no GPS fix on your phone, so they have no location — expect them to call. It is ${statusLabel}.`,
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
      detail: `Recorded for your owner, but they could not match it to a truck — they will call you. It is ${statusLabel}.`,
      reason: incident?.pairing?.reason || '',
    };
  }

  const plate = plateOf(incident);
  return {
    tone: 'ok',
    headline: reference,
    detail: `Recorded for your owner${plate ? ` · truck ${plate}` : ''} · ${statusLabel}.`,
    reason: '',
  };
}