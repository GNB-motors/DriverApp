export function osmLocationUrl(latitude, longitude) {
  const lat = encodeURIComponent(latitude);
  const lon = encodeURIComponent(longitude);
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`;
}
