import { op } from './operation';

/**
 * The tab bars, declared as data so they can be gated the same way the sidebars
 * are: each tab names the API operations its screen performs, and the server
 * says whether this user may perform them.
 *
 * `component` is the screen itself — a module reference, so this file has no
 * import cycle with AppNavigator.js.
 *
 * A tab that is not ALLOWED is not mounted at all. Tabs are the app's primary
 * shape: rendering a tab that will 403 on tap teaches the user the app is
 * broken, and React Navigation cannot usefully show a disabled tab. So unlike a
 * sidebar entry (which stays visible and explains itself) a closed tab is
 * absent, and the stack falls back to an explicit notice naming what was
 * refused — never a silent redirect somewhere the user did not ask for.
 */
export const DRIVER_TABS = [
  {
    key: 'Home',
    label: 'Home',
    component: 'HomeScreen',
    operations: [
      op('GET', '/khata/drivers/:driverId/summary'),
      op('GET', '/app/v1/trips'),
      op('GET', '/app/v1/bills'),
      op('GET', '/fuel-logs'),
      op('GET', '/documents'),
      op('GET', '/driver/duty-status'),
    ],
  },
  {
    key: 'Vehicles',
    label: 'Vehicles',
    component: 'VehiclesScreen',
    operations: [op('GET', '/vehicles'), op('GET', '/fuel-logs')],
  },
  { key: 'Trips', label: 'Trips', component: 'TripsScreen', operations: [op('GET', '/app/v1/trips')] },
  // Alerts is local state today; the empty list is a claim that can be checked
  // rather than a missing field.
  { key: 'Alerts', label: 'Alerts', component: 'AlertsScreen', operations: [] },
  { key: 'More', label: 'More', component: 'MoreScreen', operations: [] },
];

export const FIELD_AGENT_TABS = [
  {
    key: 'Home',
    label: 'Home',
    component: 'FieldAgentHomeScreen',
    operations: [op('GET', '/fuel-logs')],
  },
  { key: 'Fuel', label: 'Fuel', component: 'FuelLogScreen', operations: [op('GET', '/fuel-logs'), op('GET', '/vehicles')] },
  // Orgs comes from the orgs this field agent has been granted in the session,
  // not from a per-role endpoint; there is no call for the server to rule on.
  { key: 'Orgs', label: 'Orgs', component: 'FieldAgentOrgsScreen', operations: [] },
  { key: 'Profile', label: 'Profile', component: 'FieldAgentProfileScreen', operations: [] },
];

export default { DRIVER_TABS, FIELD_AGENT_TABS };