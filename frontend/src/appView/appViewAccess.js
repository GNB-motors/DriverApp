/**
 * appViewAccess — turn the server's answer into what a screen may render.
 *
 * Pure functions, no React and no network, so the decision can be tested on its
 * own (see __tests__/appViewAccess.test.js).
 *
 * Three states, never two. The wrong answer is a boolean per role: "you are a
 * MANAGER, so you get the manager screens", which is a guess about a policy
 * that lives somewhere else and changes without an app release. The right
 * answer is per operation, from the server, and it has three possible values:
 *
 *   allowed  — the route's own guards let this user through. Render it.
 *   denied   — a guard refused: ROLE, PERMISSION or FEATURE. Render the entry
 *              visible but inert, and say which guard said no. Hiding it would
 *              leave the user with a menu that quietly lost a screen, which is
 *              indistinguishable from a bug and impossible to argue with.
 *   unknown  — we do not know: no answer yet, the call failed, the guard broke
 *              (ERROR), or this deployment mounts no such path (NO_ROUTE).
 *              Visible and inert too, but the reason says so — an entry that is
 *              merely closed is a very different thing from an entry whose
 *              endpoint does not exist.
 *
 * An item that declares NO operations is a screen that does no API work
 * (language picker, SOS). There is nothing for the server to rule on, so it is
 * not gated — and it is stated explicitly in the catalogue rather than left to
 * a missing field.
 */

export const ALLOWED = 'allowed';
export const DENIED = 'denied';
export const UNKNOWN = 'unknown';

// Reasons the server reports that mean "we could not find out", never "no".
const UNKNOWN_REASONS = ['ERROR', 'NO_ROUTE', 'MALFORMED'];

/** Short, honest copy for a refused or unknown entry. */
export function reasonText(reason, access) {
  if (access === ALLOWED || !reason) return null;
  switch (reason) {
    case 'ROLE':
      return 'Not for your role';
    case 'PERMISSION':
      return 'Your role has this switched off';
    case 'FEATURE':
      return 'Your company has not enabled this';
    case 'NO_ROUTE':
      return 'This API build has no such endpoint';
    case 'MALFORMED':
      return 'This screen names an endpoint incorrectly';
    case 'ERROR':
      return 'The server could not answer — try again';
    default:
      return 'Not available right now';
  }
}

/**
 * One operation's verdict, from the server's decision map.
 * A missing key is UNKNOWN, not DENIED: the answer did not cover it.
 */
export function accessOfOperation(decisions, operation) {
  const d = decisions && decisions[operation];
  if (!d) return { access: UNKNOWN, reason: null };
  if (d.allowed === true) return { access: ALLOWED, reason: null };
  const reason = d.reason || null;
  return {
    access: UNKNOWN_REASONS.includes(reason) ? UNKNOWN : DENIED,
    reason,
  };
}

/**
 * A nav item's verdict: allowed only when EVERY operation it performs is
 * allowed. One refused call is enough to make the screen unusable, and one
 * refused reason is reported — the first, in catalogue order, so the copy is
 * stable rather than whichever answer happened to arrive first.
 */
export function accessOfItem(item, decisions) {
  const ops = (item && item.operations) || [];
  if (ops.length === 0) return { access: ALLOWED, reason: null };
  for (const op of ops) {
    const verdict = accessOfOperation(decisions, op);
    if (verdict.access !== ALLOWED) return verdict;
  }
  return { access: ALLOWED, reason: null };
}

/** Every operation the whole catalogue performs, deduplicated and sorted. */
export function collectOperations(sections) {
  const set = new Set();
  for (const section of sections || []) {
    for (const item of (section && section.items) || []) {
      for (const op of (item && item.operations) || []) set.add(op);
    }
  }
  return [...set].sort();
}

/**
 * Add `access` / `reason` / `reasonText` to every item, and count the verdicts
 * per section so a sidebar can say what it is showing and why.
 */
export function decorateSections(sections, decisions) {
  return (sections || []).map((section) => {
    const items = (section.items || []).map((item) => {
      const verdict = accessOfItem(item, decisions);
      return {
        ...item,
        access: verdict.access,
        reason: verdict.reason,
        reasonText: reasonText(verdict.reason, verdict.access),
      };
    });
    return { ...section, items, counts: countAccess(items) };
  });
}

/** How many items are allowed / denied / unknown. */
export function countAccess(items) {
  const counts = { total: (items || []).length, allowed: 0, denied: 0, unknown: 0 };
  for (const item of items || []) {
    if (item.access === ALLOWED) counts.allowed += 1;
    else if (item.access === DENIED) counts.denied += 1;
    else counts.unknown += 1;
  }
  return counts;
}

/**
 * Can this item be opened? Anything that is not ALLOWED cannot — including
 * UNKNOWN, because "we could not check" is not consent.
 */
export function isOpenable(item) {
  return !!item && item.access === ALLOWED;
}

/** One line describing the answer, for the sidebar / screen header. */
export function statusLine(status, counts) {
  if (status === 'loading') return 'Checking what you can do…';
  if (status === 'unavailable') {
    return 'Cannot reach the server — nothing below is confirmed as yours yet.';
  }
  if (!counts || counts.total === 0) return null;
  const parts = [];
  if (counts.denied) parts.push(`${counts.denied} closed`);
  if (counts.unknown) parts.push(`${counts.unknown} unconfirmed`);
  if (!parts.length) return null;
  return `${parts.join(' · ')} of ${counts.total} — greyed entries say why.`;
}