import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const require = createRequire(import.meta.url);
const { parse } = require("@babel/parser");
const traverse = require("@babel/traverse").default;
async function audit(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = new URL(entry.name, dir);
    if (entry.isDirectory()) await audit(new URL(`${entry.name}/`, dir));
    else if (entry.name.endsWith(".js")) {
      const source = await readFile(file, "utf8");
      const ast = parse(source, { sourceType: "module", plugins: ["jsx"] });
      traverse(ast, {
        JSXOpeningElement(path) {
          let name = path.node.name;
          while (name.type === "JSXMemberExpression") name = name.object;
          if (name.type === "JSXIdentifier" && /^[A-Z]/.test(name.name)) {
            assert.ok(
              path.scope.hasBinding(name.name),
              `${file}: undefined JSX component ${name.name}`,
            );
          }
        },
      });
      assert.ok(
        !/createMockTelematicsService|createFixtures|DEMO_DRIVER_ID|DEMO_BRANCHES|setScenario|sample-image-only/.test(
          source,
        ),
        `${file}: runtime mock dependency remains`,
      );
    }
  }
}
await audit(new URL("../src/telematics/", import.meta.url));
const toModule = (text) =>
  `data:text/javascript;base64,${Buffer.from(text).toString("base64")}`;
const endpoint = toModule(
  await readFile(
    new URL("../src/telematics/services/authEndpoint.js", import.meta.url),
    "utf8",
  ),
);
const metadataModule = toModule(
  await readFile(
    new URL("../src/telematics/services/alertMetadata.js", import.meta.url),
    "utf8",
  ),
);
const source = (
  await readFile(
    new URL("../src/telematics/services/telematicsApi.js", import.meta.url),
    "utf8",
  )
)
  .replace(
    /['"]axios['"]/,
    JSON.stringify(pathToFileURL(require.resolve("axios")).href),
  )
  .replace(/['"]\.\/authEndpoint['"]/, JSON.stringify(endpoint))
  .replace(/['"]\.\/alertMetadata['"]/, JSON.stringify(metadataModule))
  .replace(
    /['"]\.\/appIdentity['"]/,
    JSON.stringify(
      toModule('export const APP_VERSION = "2.0.0"; export const newIdempotencyKey = () => "telematics-key";'),
    ),
  );
const { default: axios } = await import(
  pathToFileURL(require.resolve("axios")).href
);
const { createTelematicsApi, describeApiError } = await import(toModule(source));
assert.equal(describeApiError({ response: { status: 400, data: { message: 'Select a document file.' } } }), 'Select a document file.');
assert.equal(describeApiError({ response: { status: 400, data: {} } }), 'The request could not be processed. Refresh and try again.');
const requests = [];
let categoryInbox = null;
const fuelInbox = Array.from({ length: 48 }, (_, index) => ({
  id: `fuel-${index}`,
  condition: "FUEL_RISK",
  sources: [{ code: index % 2 ? "FUEL_SIPHON_SUSPECTED" : "FLEETEDGE_ALERT_FUEL_DRAIN" }],
  status: "OPEN",
  severity: "critical",
  subjectKey: "REG",
  lastSeenAt: new Date(Date.UTC(2026, 11, 3, 12, 0, -index)).toISOString(),
}));
axios.defaults.adapter = async (config) => {
  requests.push(config);
  if (config.url === "/driver/me/vehicle")
    return {
      data: { data: { assignment: null, vehicle: null, position: null } },
      status: 200,
      config,
    };
  if (config.url === "/driver/duty-status")
    return {
      data: {
        data: {
          state: "OFF_DUTY",
          drivingMinutesToday: 0,
          dailyLimitMinutes: 600,
        },
      },
      status: 200,
      config,
    };
  if (config.url === "/alert-inbox")
    return {
      data: {
        data: {
          items: categoryInbox || Array.from({ length: 71 }, (_, i) => ({
            id: i === 0 ? "owner-alert" : `alert-${i}`,
            label: "Review fuel",
            condition: "FUEL_RISK",
            wants: "Review fuel",
            status: i < 51 ? "OPEN" : "ACKNOWLEDGED",
            severity: "critical",
            subjectKey: "REG",
            lastSeenAt: "2026-12-03T12:00:00.000Z",
            sources: [{ code: "FUEL_SIPHON_SUSPECTED", detail: "Review fuel" }],
          })),
          openCount: 51,
          criticalCount: 51,
        },
      },
      status: 200,
      config,
    };
  if (config.url === "/vehicles/dashboard")
    return {
      data: { data: [{
        _id: "truck", registrationNumber: "REG",
        documents: {
          INSURANCE: { id: "insurance", expiryDate: "2026-12-01", acknowledged: false },
          PERMIT: { id: "central-permit", expiryDate: "2026-12-20", canAcknowledge: false },
          FITNESS: { id: "current-fitness", expiryDate: "2027-05-01", canAcknowledge: true },
        },
      }] },
      status: 200, config,
    };
  if (config.url === "/maintenance/alerts")
    return {
      data: { data: [
        { id: "paper", type: "DOCUMENT_EXPIRY", vehicleId: "truck", docType: "INSURANCE", fingerprint: "2026-12-01" },
        { id: "service", type: "SERVICE_DUE" },
      ] },
      status: 200,
      config,
    };
  if (config.url === "/livetracking/positions")
    return {
      data: {
        data: {
          records: [
            {
              registrationNumber: "REG",
              latitude: 19,
              longitude: 72,
              speed: 12,
              eventDateTime: new Date().toISOString(),
            },
          ],
        },
      },
      status: 200,
      config,
    };
  if (config.url === "/auto-trips") throw new Error("Trip service is down");
  if (config.method === "post")
    return { data: { data: { id: "saved-entry" } }, status: 201, config };
  return { data: { data: [] }, status: 200, config };
};
const service = createTelematicsApi({
  baseURL: "https://example.invalid/v1",
  token: "test-token",
  user: { _id: "signed-in-user", firstName: "Test" },
  audience: "driver",
});
await service.stopQuestions('truck-1', { clientId: 'stop-attempt' }, 'stop-attempt');
assert.equal(requests.at(-1).method, 'post');
assert.equal(requests.at(-1).url, '/app/v2/stops/truck-1/questions');
assert.deepEqual(JSON.parse(requests.at(-1).data), { topic: 'STOP', clientId: 'stop-attempt' });
assert.equal(requests.at(-1).headers['Idempotency-Key'], 'stop-attempt');
await service.createRoadReport({ type: 'JAM', clientId: 'road-attempt' }, 'road-attempt');
assert.equal(requests.at(-1).headers['Idempotency-Key'], 'road-attempt');
await service.replyToHelpfulCard('office-card', { clientId: 'reply-attempt', note: 'At gate' });
assert.equal(requests.at(-1).url, '/app/v1/helpful-cards/office-card/reply');
await service.nearbyRoadReports();
assert.equal(requests.at(-1).method, 'get');
assert.equal(requests.at(-1).url, '/app/v2/reports');
const data = await service.loadDriver();
assert.equal(data.driver.id, "signed-in-user");
assert.equal(data.vehicle, null);
assert.equal(data.errors.trips, "Trip service is down");
assert.deepEqual(data.trips, []);
assert.ok(
  requests.every(
    (request) => request.baseURL === "https://example.invalid/v1/api",
  ),
);
assert.ok(
  requests.every(
    (request) => request.headers.Authorization === "Bearer test-token",
  ),
);
assert.ok(!requests.some((request) => request.url === "/vehicles"));
assert.throws(() => service.assignTruck(), /not connected/);
await service.submit("fuel", {
  vehicleId: "truck",
  tripId: "gps-trip",
  station: "Station",
  litres: 10,
  amountInr: 1000,
});
const submitted = JSON.parse(requests.at(-1).data);
assert.equal(submitted.autoTripId, "gps-trip");
assert.equal(submitted.driverId, undefined);
assert.equal(submitted.tripId, undefined);
const fleetService = createTelematicsApi({
  baseURL: "https://example.invalid/v1",
  token: "test-token",
  user: { _id: "owner" },
  audience: "owner",
});
const fleet = await fleetService.loadFleet("branch-1");
assert.equal(fleet.vehicles[0].coordinates.latitude, 19);
assert.equal(fleet.alerts[0].severity, "critical");
assert.equal(fleet.alertFeed.unacknowledgedCount, 51);
assert.equal(fleet.alertFeed.totalPages, 3);
const alertRequest = requests.find(
  (request) => request.url === "/alert-inbox",
);
assert.deepEqual(alertRequest.params, { status: "ALL" });
assert.equal(alertRequest.headers["X-Branch-Id"], "branch-1");
const positionRequest = requests.find(
  (request) => request.url === "/livetracking/positions",
);
assert.equal(positionRequest.params, undefined);
assert.equal(positionRequest.headers["X-Branch-Id"], "branch-1");
assert.ok(!requests.some((request) => request.url === "/owner-alerts"));
const secondOpenPage = await fleetService.listOwnerAlerts({
  branchId: "branch-1",
  page: 2,
  acknowledged: false,
  type: "FUEL_SIPHON_SUSPECTED",
});
assert.deepEqual(requests.at(-1).params, { status: "ALL" });
assert.equal(secondOpenPage.records.length, 21);
assert.equal(secondOpenPage.records[0].id, "alert-30");
assert.equal(secondOpenPage.total, 51);
const windowEnd = "2026-12-04T09:00:00.000Z";
const byFuel = await fleetService.listOwnerAlerts({
  branchId: "branch-1", page: 2, category: "fuel", severity: "all", to: windowEnd,
});
assert.deepEqual(requests.at(-1).params, { status: "ALL" });
assert.equal(byFuel.records.length, 30);
assert.equal(byFuel.records[0].severity, "critical");
await fleetService.acknowledgeAlert("owner-alert", { branchId: "branch-1" });
assert.equal(requests.at(-1).url, "/alert-inbox/owner-alert/ack");
assert.equal(requests.at(-1).headers["X-Branch-Id"], "branch-1");
const paperAlerts = await fleetService.listPaperAlerts("branch-1", windowEnd);
assert.deepEqual(paperAlerts.map((alert) => [alert.docType, alert.daysRemaining, alert.documentId]), [
  ["INSURANCE", -3, "insurance"],
  ["PERMIT", 16, null],
]);
assert.equal(requests.at(-1).url, "/maintenance/alerts");
assert.equal(requests.at(-1).headers["X-Branch-Id"], "branch-1");
await fleetService.acknowledgePaperAlert(paperAlerts[0].vehicleId, paperAlerts[0].documentId, "branch-1");
assert.equal(requests.at(-1).method, "patch");
assert.equal(requests.at(-1).url, "/vehicles/truck/documents/insurance/ack");
categoryInbox = [
  ...fuelInbox,
  { id: "speed", condition: "DRIVING_RISK", sources: [{ code: "FLEETEDGE_ALERT_OVERSPEED" }],
    status: "OPEN", severity: "caution", subjectKey: "REG", lastSeenAt: fuelInbox[0].lastSeenAt },
  { id: "idle", condition: "EFFICIENCY_RISK", sources: [{ code: "IDLING_BURN_HIGH" }],
    status: "OPEN", severity: "info", subjectKey: "OTHER", lastSeenAt: fuelInbox[0].lastSeenAt },
];
const categoryView = { branchId: "branch-1", severity: "all", to: windowEnd };
const speedAlerts = await fleetService.listOwnerAlerts({ ...categoryView, category: "speed" });
assert.deepEqual(speedAlerts.records.map((alert) => alert.id), ["speed"]);
const idleAlerts = await fleetService.listOwnerAlerts({ ...categoryView, category: "idle" });
assert.deepEqual(idleAlerts.records.map((alert) => alert.id), ["idle"]);
const firstFuelPage = await fleetService.listOwnerAlerts({ ...categoryView, category: "fuel" });
const secondFuelPage = await fleetService.listOwnerAlerts({ ...categoryView, category: "fuel", page: 2 });
assert.deepEqual(firstFuelPage.records.map((alert) => alert.id), fuelInbox.slice(0, 30).map((alert) => alert.id));
assert.deepEqual(secondFuelPage.records.map((alert) => alert.id), fuelInbox.slice(30).map((alert) => alert.id));
assert.equal(secondFuelPage.total, 48);
assert.equal(secondFuelPage.totalPages, 2);
assert.equal(secondFuelPage.unacknowledgedCount, 48);
const reviewed = await fleetService.listOwnerAlerts({ acknowledged: true });
assert.equal(reviewed.total, 0);
assert.equal((await fleetService.listOwnerAlerts({ vehicle: "OTHER" })).records[0].id, "idle");
assert.equal((await fleetService.listOwnerAlerts({ severity: "info" })).records[0].id, "idle");
assert.equal((await fleetService.listOwnerAlerts({ from: windowEnd })).total, 0);
assert.equal((await fleetService.listOwnerAlerts({ to: "2026-12-01T00:00:00Z" })).total, 0);
assert.equal((await fleetService.listOwnerAlerts({ category: "fuel", type: "IDLING_BURN_HIGH" })).total, 0);
assert.ok(!requests.some((request) => request.url === "/owner-alerts"));
categoryInbox = null;
axios.defaults.adapter = async (config) => {
  const payload =
    config.url === "/driver/me/vehicle"
      ? {
          vehicle: { id: "assigned-truck", registrationNumber: "REAL-REG" },
          position: {
            latitude: 19,
            longitude: 72,
            ageMinutes: 3,
            speed: 20,
            eventDateTime: new Date().toISOString(),
          },
          locationRule: { source: "TRUCK_GPS" },
        }
      : config.url === "/auto-trips"
        ? {
            items: [
              {
                _id: "gps-trip",
                vehicleId: "assigned-truck",
                pickup: { name: "Origin" },
                drop: { name: "Destination" },
                km: { laden: 25 },
              },
            ],
          }
        : config.url === "/driver/workflows/fuel"
          ? {
              items: [
                {
                  _id: "fuel",
                  autoTripId: "gps-trip",
                  tripId: "erp-trip",
                  litres: 10,
                  rate: 100,
                },
              ],
              total: 1,
            }
          : config.url === "/driver/duty-status"
            ? { state: "DRIVING" }
            : [];
  return { data: { data: payload }, status: 200, config };
};
const connected = createTelematicsApi({
  baseURL: "https://example.invalid/v1",
  token: "test-token",
  user: { _id: "signed-in-user" },
  audience: "driver",
});
const connectedData = await connected.loadDriver();
assert.equal(connectedData.vehicle.id, "assigned-truck");
assert.equal(connectedData.vehicle.status, "moving");
assert.equal(connectedData.trips[0].to, "Destination");
assert.equal(connectedData.trips[0].distanceKm, 25);
assert.equal(connectedData.fuel[0].tripId, "gps-trip");
assert.equal(connectedData.fuel[0].amountInr, 1000);
const merged = connected.mergePositions(
  [
    {
      _id: "master-truck",
      registrationNumber: "MASTER",
      fleetEdgeRegistration: "ALIAS",
      chassisNumber: "VIN",
    },
  ],
  [
    {
      registrationNumber: "ALIAS",
      vin: "VIN",
      latitude: 19,
      longitude: 72,
      speed: 0,
      ignition: true,
      eventDateTime: new Date().toISOString(),
    },
    {
      registrationNumber: "NOT-IN-PAGE",
      latitude: 20,
      longitude: 73,
      speed: 20,
      eventDateTime: "2000-01-01T00:00:00Z",
      isStale: true,
    },
  ],
);
assert.equal(merged.length, 2);
assert.equal(merged[0].id, "master-truck");
assert.equal(merged[0].status, "idling");
assert.equal(merged[0].telemetryRegistration, "ALIAS");
assert.equal(merged[1].status, "offline");
assert.deepEqual(merged[1].coordinates, { latitude: 20, longitude: 73 });
const geometry = await import(
  toModule(
    await readFile(
      new URL("../src/telematics/components/mapGeometry.js", import.meta.url),
      "utf8",
    ),
  )
);
assert.equal(
  geometry.mapPoints([{ coordinates: { latitude: null, longitude: 72 } }])
    .length,
  0,
);
assert.deepEqual(
  geometry
    .trailSegments([
      { latitude: 1, longitude: 1 },
      { latitude: 2, longitude: 2 },
      { latitude: 3, longitude: 3, break: true },
      { latitude: 4, longitude: 4 },
    ])
    .map((segment) => segment.length),
  [2, 2],
);
// Phase 3 request contracts use the same authenticated API root.
axios.defaults.adapter = async (config) => {
  requests.push(config);
  const payload = ["/ocr/scan/receipt", "/ocr/scan"].includes(config.url)
    ? { location: "Test pump", volume: 12.5, rate: 100 }
    : config.url === "/documents" ? { _id: "uploaded-document" }
    : config.url === "/mileage/fuel-log" ? { fuelLog: { _id: "saved-fuel" } }
    : config.url.startsWith("/mileage/last-odometer/") ? { odometerReading: 1000 }
    : config.url.startsWith("/driver/workflows/")
    ? config.method === "post"
      ? { record: { _id: "stored-document" }, replayed: false }
      : { items: [], total: 0 }
    : config.url === "/driver/me/change-truck"
      ? { candidates: [], requireConfirm: true }
      : config.url === "/auto-trips"
        ? { items: [], total: 0 }
        : config.url.endsWith("/track")
          ? { points: [{ lat: 22, lng: 88 }] }
          : config.url === "/driver/location/batch"
            ? { requested: 1, written: 1 }
            : { assignmentId: "assignment", vehicleId: "truck" };
  return { data: { data: payload }, status: 200, config };
};
const phase3 = createTelematicsApi({
  baseURL: "https://example.invalid/v1",
  token: "test-token",
  user: { _id: "signed-in-user" },
  audience: "driver",
});
const pairingFix = {
  latitude: 22,
  longitude: 88,
  accuracy: 10,
  recordedAt: new Date().toISOString(),
  mocked: false,
};
assert.deepEqual((await phase3.pairingCandidates(pairingFix)).candidates, []);
await phase3.confirmPairing("truck", pairingFix);
assert.equal(requests.at(-1).url, "/driver/me/change-truck/confirm");
assert.deepEqual(JSON.parse(requests.at(-1).data), {
  ...pairingFix,
  vehicleId: "truck",
});
assert.equal(
  (
    await phase3.sendLocationBatch([
      {
        latitude: 22,
        longitude: 88,
        recordedAt: pairingFix.recordedAt,
        source: "FOREGROUND",
      },
    ])
  ).written,
  1,
);
assert.equal(requests.at(-1).url, "/driver/location/batch");
assert.equal((await phase3.listTrips(2)).total, 0);
assert.equal(requests.at(-1).params.page, 2);
assert.equal((await phase3.getTripTrack("trip")).points[0].longitude, 88);

// Operational uploads retain real file bytes, the persisted request ID and bearer authentication.
const { receiptFields, receiptRefuelTime } = await import(toModule(await readFile(new URL('../src/telematics/services/fuelReceipt.js', import.meta.url), 'utf8')));
const { fuelPayload, saveFuelEntry } = await import(toModule(await readFile(new URL('../src/telematics/services/fuelEntry.js', import.meta.url), 'utf8')));
const baseFuel = { litres: '12.5', rate: '99.82', odometerReading: '', fillingType: 'FULL_TANK', location: 'Pump', refuelTime: '2026-10-27T18:00:00.000Z' };
const optionalOdo = fuelPayload(baseFuel, 'truck', 'driver', { odometerReading: 1000 });
assert.equal(Object.hasOwn(optionalOdo, 'odometerReading'), false, 'full tank permits backend odometer fallback');
assert.equal(optionalOdo.rate, 99.82);
assert.throws(() => fuelPayload({ ...baseFuel, odometerReading: '1000' }, 'truck', 'driver', { odometerReading: 1000 }), /greater/);
assert.throws(() => fuelPayload({ ...baseFuel, rate: '' }, 'truck', 'driver'), /positive/);
assert.throws(() => fuelPayload(baseFuel, '', 'driver'), /vehicle/);
let durableDraft = { payload: optionalOdo, fuel: { asset: { uri: 'file:///receipt.jpg' }, ocr: { volume: 12.5 } }, odometer: { asset: { uri: 'file:///odo.jpg' }, ocr: { reading: 1100 } } };
let uploadedDocs = 0;
let saveAttempts = 0;
const retryApi = {
  fuelUploadDocument: async (_vehicle, _asset, type, ocr) => { uploadedDocs++; assert.ok(ocr); return { _id: type === 'FUEL_SLIP' ? 'receipt-id' : 'odo-id' }; },
  fuelSave: async (payload) => { assert.equal(payload.documentId, 'receipt-id'); assert.equal(payload.odometerDocId, 'odo-id'); if (++saveAttempts === 1) throw new Error('connection lost after save'); return { id: 'existing-fuel' }; },
};
const persistFuel = async (next) => { durableDraft = JSON.parse(JSON.stringify(next)); };
await assert.rejects(() => saveFuelEntry(retryApi, durableDraft, persistFuel), /connection lost/);
assert.equal(durableDraft.documentId, 'receipt-id');
assert.equal(durableDraft.odometerDocId, 'odo-id');
assert.equal((await saveFuelEntry(retryApi, durableDraft, persistFuel)).id, 'existing-fuel');
assert.equal(uploadedDocs, 2, 'retry must reuse both uploaded document IDs');
const uploadedAt = '2026-10-28T04:00:00.000Z';
assert.equal(receiptRefuelTime('2026-10-27 23:45:10', uploadedAt), '2026-10-27T18:15:10.000Z');
assert.equal(receiptRefuelTime('2026-10-28 01:00:00', uploadedAt), '2026-10-27T19:30:00.000Z');
assert.equal(receiptRefuelTime('2026-10-27T18:15:10Z', uploadedAt), '2026-10-27T18:15:10.000Z');
assert.equal(receiptRefuelTime('2026-10-27T23:45:10+05:30', uploadedAt), '2026-10-27T18:15:10.000Z');
assert.equal(receiptRefuelTime('2024-02-29 12:30', uploadedAt), '2024-02-29T07:00:00.000Z');
for (const invalid of [null, undefined, '', 'not a date', '2026-10-27', '2026-02-29 12:00:00', '2026-04-31 12:00:00', '2026-10-27 24:00:00'])
  assert.equal(receiptRefuelTime(invalid, uploadedAt), uploadedAt);
assert.deepEqual(receiptFields({ station: '', litres: '', amountInr: '' }, { location: 'Pump', volume: 12.5, rate: 100 }), { station: 'Pump', litres: '12.5', amountInr: '1250.00' });
assert.deepEqual(receiptFields({ station: 'Manual', litres: '8', amountInr: '800' }, { location: 'OCR', volume: 12.5, rate: 100 }), { station: 'Manual', litres: '8', amountInr: '800' });
assert.deepEqual(receiptFields({ litres: '', amountInr: '' }, { volume: null, rate: 'invalid' }), { litres: '', amountInr: '' });
// Expo iOS uses URI parts, not browser Blobs.
const BrowserFormData = globalThis.FormData;
globalThis.FormData = class FormData {
  constructor() { this.parts = []; }
  append(...part) { this.parts.push(part); }
  getParts() { return this.parts; }
  toString() { return '[object FormData]'; }
};
try {
  const receipt = await phase3.scanFuelReceipt({ uri: 'file:///receipt.heic', fileName: 'receipt.heic', mimeType: 'image/heic' });
  const scan = requests.at(-1);
  assert.equal(scan.url, '/ocr/scan/receipt');
  assert.equal(scan.headers.Authorization, 'Bearer test-token');
  assert.deepEqual(scan.data.getParts(), [['file', { uri: 'file:///receipt.heic', name: 'receipt.heic', type: 'image/heic' }]]);
  assert.equal(receipt.volume, 12.5);
  await phase3.fuelScan({ uri: 'file:///odo.jpg', name: 'odo.jpg', mimeType: 'image/jpeg' }, 'ODOMETER');
  assert.equal(requests.at(-1).url, '/ocr/scan');
  assert.deepEqual(requests.at(-1).data.getParts()[0], ['docType', 'ODOMETER']);
  const uploaded = await phase3.fuelUploadDocument('truck', { uri: 'file:///receipt.jpg', name: 'receipt.jpg' }, 'FUEL_SLIP', { datetime: '2026-10-27 23:45:00' });
  assert.equal(uploaded._id, 'uploaded-document');
  const uploadParts = Object.fromEntries(requests.at(-1).data.getParts());
  assert.equal(requests.at(-1).url, '/documents');
  assert.equal(uploadParts.entityId, 'truck');
  assert.equal(uploadParts.docType, 'FUEL_SLIP');
  assert.equal(JSON.parse(uploadParts.ocrData).datetime, '2026-10-27 23:45:00');
  assert.equal(uploadParts.file.uri, 'file:///receipt.jpg');
  assert.equal((await phase3.fuelLastOdometer('truck')).odometerReading, 1000);
  assert.equal(requests.at(-1).url, '/mileage/last-odometer/truck');
  await phase3.fuelSave({ vehicleId: 'truck', documentId: 'receipt' });
  assert.equal(requests.at(-1).url, '/mileage/fuel-log');
  assert.equal(JSON.parse(requests.at(-1).data).documentId, 'receipt');
  await phase3.uploadWorkflow('fuel', { clientRequestId: 'native-upload', litres: 12.5 }, { uri: 'file:///receipt.heic', name: 'receipt.heic', mimeType: 'image/heic' });
  assert.equal(requests.at(-1).url, '/driver/workflows/fuel');
  assert.equal(requests.at(-1).data.getParts().at(-1)[1].uri, 'file:///receipt.heic');
} finally {
  globalThis.FormData = BrowserFormData;
}
globalThis.document = {};
try {
  const result = await phase3.uploadWorkflow(
    "documents",
    {
      clientRequestId: "123e4567-e89b-42d3-a456-426614174000",
      scope: "personal",
      docType: "PAN",
    },
    {
      file: new Blob(["actual test evidence"], { type: "application/pdf" }),
      name: "document.pdf",
      mimeType: "application/pdf",
      uri: "unused",
    },
  );
  assert.equal(result.record._id, "stored-document");
  const upload = requests.at(-1);
  assert.equal(upload.url, "/driver/workflows/documents");
  assert.equal(upload.headers.Authorization, "Bearer test-token");
  assert.equal(upload.data.get("scope"), "personal");
  assert.equal(
    upload.data.get("clientRequestId"),
    "123e4567-e89b-42d3-a456-426614174000",
  );
  assert.equal(await upload.data.get("file").text(), "actual test evidence");
  assert.equal(upload.data.has("driverId"), false);
  await phase3.workflowList("documents", 2, "personal");
  assert.deepEqual(requests.at(-1).params, {
    page: 2,
    limit: 30,
    scope: "personal",
  });
} finally {
  delete globalThis.document;
}
let expired = 0;
axios.defaults.adapter = async () => {
  const error = new Error("Unauthorized");
  error.response = { status: 401 };
  throw error;
};
const expiredSession = createTelematicsApi({
  baseURL: "https://example.invalid/v1",
  token: "expired",
  user: { _id: "signed-in-user" },
  audience: "driver",
  onUnauthorized: () => {
    expired += 1;
  },
});
await assert.rejects(expiredSession.loadDriver(), /session has expired/);
assert.equal(expired, 1);
axios.defaults.adapter = async () => {
  throw new Error("Server unavailable");
};
const offline = createTelematicsApi({
  baseURL: "https://example.invalid/v1",
  token: "test-token",
  user: { _id: "signed-in-user" },
  audience: "driver",
});
await assert.rejects(offline.loadDriver(), /Server unavailable/);
console.log(
  "Passed: authenticated API requests, no fleet guess, explicit request failures, GPS fuel trip contract, and no runtime mock dependencies.",
);

{
  const { createLocationQueue, locationFix, queueKey, recordAndFlush } =
    await import(
      toModule(
        await readFile(
          new URL(
            "../src/telematics/tracking/locationQueue.js",
            import.meta.url,
          ),
          "utf8",
        ),
      )
    );
  const disk = new Map();
  const storage = {
    getItem: async (key) => disk.get(key) || null,
    setItem: async (key, value) => disk.set(key, value),
    removeItem: async (key) => disk.delete(key),
  };
  const fixes = Array.from({ length: 120 }, (_, index) => ({
    latitude: 20,
    longitude: 73,
    recordedAt: new Date(1700000000000 + index * 1000).toISOString(),
    source: "FOREGROUND",
  }));
  let connected = false;
  let active = true;
  const sent = [];
  const key = queueKey({ orgId: "one", _id: "driver" });
  const queue = createLocationQueue({
    storage,
    key,
    isActive: () => active,
    send: async (batch) => {
      if (!connected) throw new Error("offline");
      sent.push(batch.length);
      return { requested: batch.length, written: batch.length };
    },
  });
  await assert.rejects(recordAndFlush(queue, fixes), /offline/);
  assert.equal(await queue.count(), 120);
  await queue.enqueue([fixes[0]]);
  assert.equal(await queue.count(), 120);
  connected = true;
  assert.equal(await queue.flush(), 0);
  assert.deepEqual(sent, [100, 20]);
  await queue.enqueue([fixes[0]]);
  active = false;
  await queue.flush();
  assert.equal(await queue.count(), 1);
  const second = createLocationQueue({
    storage,
    key: queueKey({ orgId: "two", _id: "driver" }),
    send: async () => {
      throw new Error("unexpected");
    },
  });
  assert.equal(await second.count(), 0);
  const partial = createLocationQueue({
    storage,
    key,
    send: async (batch) => ({ requested: batch.length, written: 0 }),
  });
  await assert.rejects(partial.flush(), /not confirm/);
  assert.equal(await partial.count(), 1);
  assert.throws(
    () =>
      locationFix(
        {
          mocked: true,
          coords: { latitude: 20, longitude: 73 },
          timestamp: Date.now(),
        },
        "FOREGROUND",
      ),
    /valid device/,
  );
  const full = Array.from({ length: 5000 }, (_, index) => ({
    ...fixes[0],
    recordedAt: new Date(1700000000000 + index).toISOString(),
  }));
  await storage.setItem("full", JSON.stringify(full));
  const capped = createLocationQueue({
    storage,
    key: "full",
    send: async (batch) => ({ requested: batch.length, written: batch.length }),
  });
  await recordAndFlush(capped, [
    { ...fixes[0], recordedAt: "2026-10-24T00:00:00Z" },
  ]);
  assert.equal(await capped.count(), 4401);
  console.log(
    "Passed: offline queue persistence, acknowledgement, account isolation, cancellation, deduplication and full queue recovery.",
  );
}
