import { fleetPaperStatus } from '../fleetPapers';

const now = Date.parse('2026-12-04T00:15:00+05:30');

test('missing uploads are counted as not added even when the list has no expiry data', () => {
  const missingDocTypes = ['RC', 'INSURANCE', 'FITNESS', 'PERMIT', 'NATIONAL_PERMIT', 'ROAD_TAX', 'PUCC'];
  expect(fleetPaperStatus({ missingDocTypes }, null, now)).toEqual({
    text: '7 documents not added',
    tone: 'attention',
  });
});

test('dashboard papers distinguish missing uploads, expired papers and upcoming expiry in IST', () => {
  const papers = [
    { uploaded: true, expiryDate: '2026-12-03' },
    { uploaded: false },
    { uploaded: true, expiryDate: '2026-12-04' },
    { uploaded: true, expiryDate: '2027-01-03' },
    { uploaded: true, expiryDate: '2027-01-04' },
  ];
  expect(fleetPaperStatus({}, papers, now)).toEqual({
    text: '1 document expired · 1 document not added · 2 documents due soon',
    tone: 'expired',
  });
});

test('confirmed uploads take precedence over the older missing-type list', () => {
  const vehicle = { missingDocTypes: ['RC'], documentsCount: 0 };
  expect(fleetPaperStatus(vehicle, [{ uploaded: true, expiryDate: '2027-03-01' }], now)).toEqual({
    text: '1 document on file',
    tone: 'neutral',
  });
  expect(fleetPaperStatus({ documentsCount: 0 }, null, now).text).toBe('No documents added');
  expect(fleetPaperStatus({}, null, now).text).toBe('Document status unavailable');
});
