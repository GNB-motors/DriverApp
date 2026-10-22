import { op } from '../../appView/operation';

/**
 * Sidebar navigation config for the Owner surface — D2.
 *
 * `operations` is what the screen calls, NOT who may call it. The app asks the
 * server which of these the signed-in user may perform (appViewService.js) and
 * renders that answer; the role map this file used to imply does not exist, and
 * would be wrong per org anyway — a finance manager in one company is an owner
 * in another.
 *
 * An entry the server reports NO_ROUTE for is surfaced as such rather than
 * hidden: that is a real disagreement between this app and this API build, and
 * silently dropping the menu item hides it.
 */
export const OWNER_NAV = [
  {
    group: 'Owner',
    items: [
      {
        key: 'OwnerDashboard',
        label: 'Dashboard',
        icon: 'grid-outline',
        operations: [op('GET', '/erp/dashboard/summary'), op('GET', '/erp/finance-hub/summary')],
      },
      {
        key: 'OwnerApprovals',
        label: 'Approvals',
        icon: 'checkmark-done-outline',
        operations: [
          op('GET', '/erp/approvals'),
          op('GET', '/erp/approvals/summary'),
          op('POST', '/app/v1/bills/:id/confirm'),
          op('POST', '/app/v1/bills/:id/reject'),
        ],
      },
      {
        key: 'OwnerMoney',
        label: 'Money',
        icon: 'cash-outline',
        operations: [op('GET', '/erp/finance-hub/summary'), op('GET', '/erp/finance-hub/ageing')],
      },
      {
        key: 'OwnerDriversDashboard',
        label: 'Drivers',
        icon: 'people-outline',
        operations: [op('GET', '/app/v1/owner/drivers/dashboard'), op('GET', '/khata/drivers')],
      },
      {
        key: 'OwnerSaleBills',
        label: 'Sale bills',
        icon: 'document-text-outline',
        operations: [op('GET', '/erp/sale-bills'), op('GET', '/erp/sale-bills/outstanding')],
      },
      { key: 'OwnerFleet', label: 'Fleet', icon: 'bus-outline', operations: [op('GET', '/vehicles')] },
      {
        key: 'OwnerErp',
        label: 'ERP overview',
        icon: 'analytics-outline',
        operations: [op('GET', '/erp/dashboard/summary')],
      },
      {
        key: 'OwnerLedger',
        label: 'Company ledger',
        icon: 'book-outline',
        operations: [op('GET', '/erp/ledger/entries')],
      },
      { key: 'OwnerProfile', label: 'Profile', icon: 'person-outline', operations: [] },
    ],
  },
];

export default OWNER_NAV;