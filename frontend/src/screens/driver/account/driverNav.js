import { op } from '../../../appView/operation';

/**
 * Sidebar navigation config for the Driver surface — D2.
 *
 * Each entry names the API operations its screen performs. The app does NOT
 * decide from a role map whether the entry may be opened: it asks the server
 * (see appViewService.js / appViewAccess.js) and renders the answer. So this
 * file is a catalogue of what the screens DO, not of who is allowed to see
 * them — adding a screen here with its operations is the only change needed to
 * have it appear or be refused for the right reason.
 *
 * `operations: []` is deliberate and visible: the screen makes no API call, so
 * there is nothing for the server to rule on (language, SOS).
 */
export const DRIVER_SIDEBAR_ITEMS = [
  {
    group: 'My Work',
    items: [
      {
        key: 'Wallet',
        label: 'Khata & bills',
        icon: 'wallet-outline',
        operations: [
          op('GET', '/khata/drivers/:driverId/summary'),
          op('GET', '/khata/drivers/:driverId/ledger'),
          op('GET', '/app/v1/bills'),
          op('POST', '/app/v1/bills'),
        ],
      },
      { key: 'Advances', label: 'My advances', icon: 'cash-outline', operations: [op('GET', '/erp/advances')] },
      {
        key: 'FuelLog',
        label: 'Fuel log',
        icon: 'water-outline',
        operations: [op('GET', '/fuel-logs'), op('GET', '/mileage/intervals')],
      },
      { key: 'Repairs', label: 'Repairs', icon: 'build-outline', operations: [op('GET', '/maintenance')] },
      {
        key: 'MyDocuments',
        label: 'My documents',
        icon: 'document-text-outline',
        operations: [op('GET', '/documents'), op('GET', '/digilocker/status'), op('POST', '/digilocker/start')],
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

export default DRIVER_SIDEBAR_ITEMS;