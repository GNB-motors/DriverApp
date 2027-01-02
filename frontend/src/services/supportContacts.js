import { Alert, Linking } from 'react-native';

export const DEV_GUPTA = { name: 'Dev Gupta', phone: '+918319353177', displayPhone: '+91 831 935 3177' };
export const DEVAYAN_DEWRI = { name: 'Devayan Dewri', phone: '+917449324036', displayPhone: '+91 74493 24036' };
export const SUPPORT_CONTACTS = [DEV_GUPTA, DEVAYAN_DEWRI];

export function callSupportContact(contact) {
  return Linking.openURL(`tel:${contact.phone}`).catch(() => {
    Alert.alert('Support contact', `Call ${contact.name} at ${contact.displayPhone}.`);
  });
}

export function messageSupportContact(contact, message = 'Hello, I need help with Highway Sahayak') {
  return Linking.openURL(`https://wa.me/${contact.phone.slice(1)}?text=${encodeURIComponent(message)}`).catch(() => {
    Alert.alert('WhatsApp unavailable', `Please message ${contact.name} at ${contact.displayPhone}.`);
  });
}
