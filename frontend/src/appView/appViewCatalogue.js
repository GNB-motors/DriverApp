import { collectOperations } from './appViewAccess';
import { DRIVER_SIDEBAR_ITEMS } from '../screens/driver/account/driverNav';
import { FIELD_AGENT_SIDEBAR_ITEMS } from '../screens/driver/account/fieldAgentNav';
import { OWNER_NAV } from '../screens/owner/ownerNav';
import { MANAGER_NAV } from '../screens/manager/managerNav';
import { DRIVER_TABS, FIELD_AGENT_TABS } from './tabCatalogue';

/**
 * Every operation this app can perform, across all four surfaces — the one
 * request the signed-in user makes on login.
 *
 * Why one request covering all four, and not four requests per role: the answer
 * is per (user, org, role, deployment) and does not change between screens, so
 * asking once is enough. It also means a user who switches orgs, or an org that
 * buys a module, changes the menu with no app release — the app never held the
 * policy to begin with.
 *
 * FLAT list of sections: the four nav exports are each an array of groups, and
 * collectOperations walks one level — nesting them puts arrays where sections
 * go and silently collects nothing, which would send the server an empty
 * operation list and get a 400 back.
 *
 * The cap is the server's (200 operations); the catalogue is ~40.
 */
export const APP_VIEW_SECTIONS = [
  ...DRIVER_SIDEBAR_ITEMS,
  ...FIELD_AGENT_SIDEBAR_ITEMS,
  ...OWNER_NAV,
  ...MANAGER_NAV,
];

/** Tab catalogues, shaped like sections so one helper can gate both. */
export const TAB_SECTIONS = {
  DRIVER: [{ group: 'Driver', items: DRIVER_TABS }],
  FIELD_AGENT: [{ group: 'Field agent', items: FIELD_AGENT_TABS }],
};

/**
 * The one request: every operation ANY surface performs, sidebars AND tab bars.
 *
 * Both halves are required. Asking only about the sidebars left the tab
 * operations unasked, and an unasked operation is not "allowed", it is UNKNOWN
 * — which closed the driver's Home and Trips tabs until the notice was read.
 */
export const APP_VIEW_OPERATIONS = collectOperations([
  ...APP_VIEW_SECTIONS,
  // .flat(), because Object.values() of the map is a list OF section lists —
  // one level too deep for collectOperations, which walks sections. Without it
  // this contributes nothing and silently passes.
  ...Object.values(TAB_SECTIONS).flat(),
]);

export default { APP_VIEW_SECTIONS, APP_VIEW_OPERATIONS, TAB_SECTIONS };