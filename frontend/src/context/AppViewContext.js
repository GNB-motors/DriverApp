import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { apiConfigured } from '../services/client';
import appViewService from '../services/appViewService';
import { APP_VIEW_OPERATIONS } from '../appView/appViewCatalogue';
import { decorateSections } from '../appView/appViewAccess';
import logger from '../utils/logger';

/**
 * What the server says this user may do, held for the session.
 *
 * There is no role table anywhere in this file, and that is the point. The old
 * behaviour was `user.role === 'MANAGER' ? managerScreens : driverScreens`,
 * which is a copy of policy that cannot be checked against the policy and is
 * wrong for any org that has narrowed a role. Here the app asks once per
 * identity and renders what it is told.
 *
 * status:
 *   idle         — nobody signed in.
 *   loading      — the request is in flight. Entries render inert, not open:
 *                  "we have not checked yet" is not permission.
 *   ready        — the server answered. `decisions` is authoritative.
 *   unavailable  — no API configured (offline demo) or the call failed. Entries
 *                  render inert with the reason, because a screen that will 403
 *                  is worse than one that says it could not check.
 *
 * Re-asked when the identity changes (user, org, role) — a role edit or an org
 * buying a module changes the answer, and no app release is involved.
 */
const AppViewContext = createContext(null);

const EMPTY = {
  status: 'idle',
  decisions: {},
  role: null,
  orgId: null,
  error: null,
  retry: () => {},
  sections: (navSections) => decorateSections(navSections, {}),
};

export function AppViewProvider({ children }) {
  const { user, token, loading: authLoading } = useAuth();
  const [status, setStatus] = useState('idle');
  const [decisions, setDecisions] = useState({});
  const [answer, setAnswer] = useState({ role: null, orgId: null });
  const [error, setError] = useState(null);
  const [nonce, setNonce] = useState(0);

  const identity = user ? `${user._id || user.id || '?'}:${user.orgId || '?'}:${user.role || '?'}` : null;

  const retry = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (authLoading) return undefined;
    if (!token || !identity) {
      setStatus('idle');
      setDecisions({});
      return undefined;
    }
    // No server to ask. Say so rather than falling back to the role — that
    // fallback is the bug this replaced.
    if (!apiConfigured()) {
      setStatus('unavailable');
      setError(null);
      return undefined;
    }

    let cancelled = false;
    setStatus('loading');
    (async () => {
      try {
        const res = await appViewService.resolveAppView(APP_VIEW_OPERATIONS);
        if (cancelled) return;
        setDecisions((res && res.operations) || {});
        setAnswer({ role: (res && res.role) || null, orgId: (res && res.orgId) || null });
        setError(null);
        setStatus('ready');
      } catch (err) {
        if (cancelled) return;
        logger.warn('AppView', `Could not resolve access: ${err?.message}`);
        setError(err?.userMessage || err?.message || 'unknown error');
        setDecisions({});
        setStatus('unavailable');
      }
    })();
    return () => { cancelled = true; };
  }, [identity, token, authLoading, nonce]);

  const value = {
    status,
    decisions,
    role: answer.role,
    orgId: answer.orgId,
    error,
    retry,
    // Gating a nav/tab list is one call: hand it the catalogue, get it back
    // with `access`, `reason` and `reasonText` on every item.
    sections: useCallback((navSections) => decorateSections(navSections, decisions), [decisions]),
  };

  return <AppViewContext.Provider value={value}>{children}</AppViewContext.Provider>;
}

/**
 * Outside the provider (a test, a screen rendered alone) this is deliberately
 * inert rather than permissive: every entry with operations is unknown, so
 * nothing opens on a guess.
 */
export function useAppView() {
  return useContext(AppViewContext) || EMPTY;
}

export default AppViewProvider;