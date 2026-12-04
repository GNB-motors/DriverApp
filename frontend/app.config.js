module.exports = ({ config }) => {
  const androidMapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY;
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  return {
    ...config,
    android: {
      ...config.android,
      ...(googleServicesFile ? { googleServicesFile } : {}),
      ...(androidMapsKey
        ? {
            config: {
              ...config.android?.config,
              googleMaps: { apiKey: androidMapsKey },
            },
          }
        : {}),
    },
  };
};
