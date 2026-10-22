import { op } from '../../appView/operation';

/**
 * Sidebar navigation config for the Manager (Ops) surface — D2.
 *
 * `operations` is what each screen calls; the server says whether this user may
 * call it (appViewService.js). Nothing here says "managers get this" — the
 * route's own guards do, per org, per role, right now.
 */
export const MANAGER_NAV = [
  {
    group: 'Ops',
    items: [
      {
        key: 'OpsHome',
        label: 'Ops home',
        icon: 'home-outline',
        operations: [op('GET', '/erp/dashboard/summary')],
      },
      { key: 'OpsTrips', label: 'Trips board', icon: 'navigate-outline', operations: [op('GET', '/erp/trips')] },
      {
        key: 'OpsApprovals',
        label: 'Approvals',
        icon: 'checkmark-circle-outline',
        operations: [op('GET', '/erp/approvals'), op('GET', '/erp/approvals/summary')],
      },
      { key: 'OpsLoads', label: 'Loads', icon: 'cube-outline', operations: [op('GET', '/erp/delivery-orders')] },
      {
        key: 'OpsPlacements',
        label: 'Placements',
        icon: 'swap-horizontal-outline',
        operations: [op('GET', '/erp/placements/board')],
      },
      { key: 'OpsAdvances', label: 'Advances', icon: 'wallet-outline', operations: [op('GET', '/erp/advances')] },
      { key: 'OpsProfile', label: 'Profile', icon: 'person-outline', operations: [] },
    ],
  },
];

export default MANAGER_NAV;