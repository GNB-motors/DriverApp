import {
  newClientIncidentId,
  reportStatus,
  shouldSendWithFix,
  STATUS_LABEL,
} from './sosReport';

/**
 * The words a driver reads while their truck is stopped on the shoulder. These
 * have to be true in the awkward cases too — the report landed but no truck, the
 * report landed but no fix, the report did not land at all.
 */
describe('sosReport', () => {
  it('mints a client key long enough for the backend and unique per report', () => {
    const a = newClientIncidentId();
    const b = newClientIncidentId();
    expect(a.length).toBeGreaterThanOrEqual(8);
    expect(a.length).toBeLessThanOrEqual(80);
    expect(a).not.toBe(b);
  });

  it('says nothing is claimed while the send is in flight', () => {
    const s = reportStatus('sending', null, null);
    expect(s.headline).toMatch(/Recording your report/);
    expect(s.tone).toBe('muted');
  });

  it('reports the incident number and the truck when both are known', () => {
    const s = reportStatus('sent', {
      incidentNumber: 'INC-42',
      status: 'OPEN',
      pairing: { resolved: true },
      truck: { registrationNumber: 'WB11T1162' },
    }, null);
    expect(s.headline).toBe('Reported · INC-42');
    expect(s.detail).toContain('WB11T1162');
    expect(s.detail).toContain(STATUS_LABEL.OPEN);
    expect(s.tone).toBe('ok');
  });

  it('admits when the owner could not match the report to a truck', () => {
    const s = reportStatus('sent', {
      incidentNumber: 'INC-42',
      status: 'ACKNOWLEDGED',
      pairing: { resolved: false, reason: 'NO_ASSIGNMENT_AT_REPORT_TIME' },
      truck: null,
    }, null);
    expect(s.detail).toMatch(/could not match it to a truck/);
    expect(s.detail).toMatch(/they will call you/);
    expect(s.reason).toBe('NO_ASSIGNMENT_AT_REPORT_TIME');
  });

  it('does not imply the owner has a position when the phone had no fix', () => {
    const s = reportStatus('sent', {
      incidentNumber: 'INC-42',
      status: 'OPEN',
      pairing: { resolved: true },
      truck: { registrationNumber: 'WB11T1162' },
    }, null, { hasFix: false });
    expect(s.detail).toMatch(/no GPS fix/);
    expect(s.detail).toMatch(/expect them to call/);
    expect(s.reason).toBe('NO_GPS_FIX');
  });

  it('says plainly that nothing was filed when the send failed', () => {
    const err = Object.assign(new Error('boom'), { userMessage: "Can't reach the server." });
    const s = reportStatus('failed', null, err);
    expect(s.headline).toBe('Not sent');
    expect(s.detail).toMatch(/Nothing was filed/);
    expect(s.tone).toBe('bad');
    expect(s.reason).toBe("Can't reach the server.");
  });

  it('still speaks when the response carries no incident number', () => {
    const s = reportStatus('sent', { status: 'OPEN', pairing: { resolved: true } }, null);
    expect(s.headline).toBe('Reported');
    expect(s.detail).toContain(STATUS_LABEL.OPEN);
  });

  // Nobody is notified by /api/incidents yet: there is no owner push and no web
  // dispatch page. A driver told "sent to your owner" waits for a call that
  // nobody has been told to make, so every filed line must say "recorded".
  it('never claims the report was sent to the owner', () => {
    const filed = [
      reportStatus('sent', {
        incidentNumber: 'INC-42',
        status: 'OPEN',
        pairing: { resolved: true },
        truck: { registrationNumber: 'WB11T1162' },
      }, null),
      reportStatus('sent', {
        incidentNumber: 'INC-42',
        status: 'OPEN',
        pairing: { resolved: true },
        truck: { registrationNumber: 'WB11T1162' },
      }, null, { hasFix: false }),
      reportStatus('sent', {
        incidentNumber: 'INC-42',
        status: 'OPEN',
        pairing: { resolved: false, reason: 'NO_ASSIGNMENT_AT_REPORT_TIME' },
        truck: null,
      }, null),
    ];
    for (const s of filed) {
      expect(s.detail).toMatch(/Recorded for your owner/);
      expect(s.detail).not.toMatch(/Sent to your owner/);
    }
  });

  /**
   * The SOS screen sends on mount and GPS takes seconds, so the report almost
   * always lands with no fix. This is the app's half of the fix: send the SAME
   * clientIncidentId once more when a fix arrives, and the backend fills the
   * blank in — still exactly one incident.
   */
  describe('sending the same report again once a fix exists', () => {
    it('sends once more when the report that was filed had no fix', () => {
      expect(shouldSendWithFix({ state: 'sent', hadFix: false, hasFix: true })).toBe(true);
    });

    it('leaves a report that already has a fix alone', () => {
      expect(shouldSendWithFix({ state: 'sent', hadFix: true, hasFix: true })).toBe(false);
    });

    it('does nothing while the first send is still in flight', () => {
      expect(shouldSendWithFix({ state: 'sending', hadFix: false, hasFix: true })).toBe(false);
    });

    it('does nothing when the phone still has no fix', () => {
      expect(shouldSendWithFix({ state: 'sent', hadFix: false, hasFix: false })).toBe(false);
    });

    it('does not confuse a failed send with a filed report', () => {
      // A failed send filed nothing, so there is no blank to fill: that path is
      // the driver's "Try again" tap, which re-files with the fix in hand.
      expect(shouldSendWithFix({ state: 'failed', hadFix: false, hasFix: true })).toBe(false);
    });
  });
});