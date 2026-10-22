import { op } from '../../../appView/operation';

/**
 * Sidebar navigation config for the Field Agent surface — D2.
 *
 * Same contract as driverNav.js: these are the operations the screens perform,
 * and the server decides which of them this user may call. An entry is rendered
 * open only when the server says so; see appViewAccess.js.
 */
export const FIELD_AGENT_SIDEBAR_ITEMS = [
  {
    group: 'My Work',
    items: [
      {
        key: 'Fuel',
        label: 'Fuel log',
        icon: 'water-outline',
        operations: [op('GET', '/fuel-logs'), op('GET', '/vehicles'), op('GET', '/mileage/intervals')],
      },
    ],
  },
  {
    group: 'Settings',
    items: [
      { key: 'LanguageScreen', label: 'Language', icon: 'language-outline', operations: [] },
      { key: 'SOSOptions', label: 'Emergency SOS', icon: 'alert-circle-outline', danger: true, operations: [] },
      { key: 'Profile', label: 'Profile', icon: 'person-outline', operations: [] },
    ],
  },
];

export default FIELD_AGENT_SIDEBAR_ITEMS;