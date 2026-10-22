/**
 * The decision the app renders from is the server's, so this tests the part of
 * it that is ours: reading that answer correctly.
 *
 * The bug these guard against is specific — collapsing "we do not know" into
 * "no". An entry that could not be checked (no answer yet, the call failed, the
 * deployment does not mount that path) must stay UNKNOWN, because treating
 * unknown as denied empties the app during an outage, and treating it as
 * allowed opens screens that 403.
 */
import {
  ALLOWED,
  DENIED,
  UNKNOWN,
  accessOfItem,
  accessOfOperation,
  collectOperations,
  decorateSections,
  isOpenable,
  reasonText,
  statusLine,
} from '../appViewAccess';
import { APP_VIEW_OPERATIONS, APP_VIEW_SECTIONS, TAB_SECTIONS } from '../appViewCatalogue';
import { DRIVER_TABS, FIELD_AGENT_TABS } from '../tabCatalogue';

const nav = [
  {
    group: 'My Work',
    items: [
      { key: 'A', label: 'A', operations: ['GET /api/a'] },
      { key: 'B', label: 'B', operations: ['GET /api/b', 'POST /api/b'] },
      { key: 'C', label: 'C', operations: [] },
    ],
  },
];

const allowed = { allowed: true, reason: null };
const yes = (decisions) => decisions;

describe('accessOfOperation', () => {
  it('reads allowed from the server answer', () => {
    expect(accessOfOperation(yes({ 'GET /api/a': allowed }), 'GET /api/a')).toEqual({
      access: ALLOWED,
      reason: null,
    });
  });

  it('treats a refusal as denied', () => {
    for (const reason of ['ROLE', 'PERMISSION', 'FEATURE']) {
      expect(accessOfOperation({ 'GET /api/a': { allowed: false, reason } }, 'GET /api/a')).toEqual({
        access: DENIED,
        reason,
      });
    }
  });

  it('does NOT treat "could not check" as denied', () => {
    for (const reason of ['ERROR', 'NO_ROUTE', 'MALFORMED']) {
      expect(accessOfOperation({ 'GET /api/a': { allowed: false, reason } }, 'GET /api/a').access).toBe(UNKNOWN);
    }
  });

  it('treats an operation the answer never mentioned as unknown, not denied', () => {
    expect(accessOfOperation(yes({}), 'GET /api/a').access).toBe(UNKNOWN);
    expect(accessOfOperation(undefined, 'GET /api/a').access).toBe(UNKNOWN);
  });
});

describe('accessOfItem', () => {
  it('opens only when every operation it performs is allowed', () => {
    expect(accessOfItem(nav[0].items[0], yes({ 'GET /api/a': allowed })).access).toBe(ALLOWED);
    expect(accessOfItem(nav[0].items[1], yes({ 'GET /api/b': allowed, 'POST /api/b': allowed })).access).toBe(ALLOWED);
  });

  it('closes when one operation of many is refused', () => {
    const v = accessOfItem(nav[0].items[1], yes({ 'GET /api/b': allowed, 'POST /api/b': { allowed: false, reason: 'PERMISSION' } }));
    expect(v.access).toBe(DENIED);
    expect(v.reason).toBe('PERMISSION');
  });

  it('leaves a screen that makes no API call open, and says nothing about it', () => {
    const v = accessOfItem(nav[0].items[2], {});
    expect(v.access).toBe(ALLOWED);
    expect(reasonText(v.reason, v.access)).toBeNull();
  });
});

describe('isOpenable', () => {
  it('refuses unknown as firmly as denied', () => {
    expect(isOpenable({ access: ALLOWED })).toBe(true);
    expect(isOpenable({ access: DENIED })).toBe(false);
    expect(isOpenable({ access: UNKNOWN })).toBe(false);
    expect(isOpenable(null)).toBe(false);
  });
});

describe('decorateSections', () => {
  it('annotates every item and counts the verdicts', () => {
    const out = decorateSections(nav, yes({ 'GET /api/a': allowed, 'GET /api/b': { allowed: false, reason: 'FEATURE' } }));
    // A is open, B is refused by the first operation it performs, C makes no call.
    expect(out[0].counts).toEqual({ total: 3, allowed: 2, denied: 1, unknown: 0 });
    expect(out[0].items[2].access).toBe(ALLOWED);
  });

  it('leaves the catalogue itself untouched', () => {
    decorateSections(nav, yes({}));
    expect(nav[0].items[0].access).toBeUndefined();
  });

  it('never opens anything when there is no answer at all', () => {
    const out = decorateSections(nav, {});
    expect(out[0].items.filter((i) => isOpenable(i)).map((i) => i.key)).toEqual(['C']);
  });
});

describe('statusLine', () => {
  it('says what it could not find out instead of blaming the user', () => {
    expect(statusLine('unavailable', null)).toMatch(/Cannot reach the server/);
    expect(statusLine('loading', null)).toMatch(/Checking/);
  });

  it('counts what is closed and what is unconfirmed', () => {
    expect(statusLine('ready', { total: 9, allowed: 6, denied: 2, unknown: 1 })).toBe(
      '2 closed · 1 unconfirmed of 9 — greyed entries say why.',
    );
    expect(statusLine('ready', { total: 9, allowed: 9, denied: 0, unknown: 0 })).toBeNull();
  });
});

describe('the catalogue itself', () => {
  it('names every operation in the form the server mounts them', () => {
    // The client strips /api into axios' baseURL; the route table has not. An
    // operation written without it comes back NO_ROUTE and the entry silently
    // greys out forever.
    for (const op of APP_VIEW_OPERATIONS) {
      expect(op).toMatch(/^(GET|POST|PUT|PATCH|DELETE) \/api\/\S+$/);
    }
  });

  it('keeps the catalogue small enough for one request', () => {
    expect(APP_VIEW_OPERATIONS.length).toBeGreaterThan(10);
    expect(APP_VIEW_OPERATIONS.length).toBeLessThanOrEqual(200); // the server's cap
  });

  it('asks the server about every operation every surface performs', () => {
    // An operation that was never asked about comes back UNKNOWN, not allowed —
    // which silently closes the tab that needed it. This is the guard for that.
    const asked = new Set(APP_VIEW_OPERATIONS);
    const used = collectOperations([...APP_VIEW_SECTIONS, ...Object.values(TAB_SECTIONS).flat()]);
    expect(used.filter((o) => !asked.has(o))).toEqual([]);
  });

  it('covers all four surfaces plus both tab bars', () => {
    // Flat section lists at both levels: collectOperations walks sections, so a
    // list of lists collects nothing and the request the server gets is short of
    // everything the app performs.
    const all = collectOperations([...APP_VIEW_SECTIONS, ...Object.values(TAB_SECTIONS).flat()]);
    expect(all.some((o) => o.startsWith('GET /api/khata/'))).toBe(true);   // driver
    expect(all.some((o) => o.startsWith('GET /api/erp/'))).toBe(true);      // owner / manager
    expect(all.some((o) => o.startsWith('GET /api/driver/'))).toBe(true);  // duty — tab bar
    expect(APP_VIEW_OPERATIONS.length).toBe(all.length);
  });
});