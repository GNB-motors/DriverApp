import {
  newClientIncidentId,
  reportStatus,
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
    expect(s.headline).toMatch(/Telling your owner/);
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
});