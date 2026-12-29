/**
 * Extends app.json (Expo passes it in as `config`).
 *
 * Push notifications on Android need Firebase Cloud Messaging:
 *   1. Put the Firebase project's `google-services.json` in the project root (same folder as this file).
 *      It must be the same Firebase project as the backend's `firebase-credentials.json`.
 *   2. Upload the FCM V1 service-account key to EAS: `eas credentials` → Android → Push Notifications.
 * The file is only referenced when present so builds without it still succeed (push just stays disabled).
 */
const fs = require('fs');
const path = require('path');

const GOOGLE_SERVICES = './google-services.json';

// Plain-HTTP (cleartext) traffic is only for local development against a LAN IP (e.g. http://192.168.x.x:5139).
// Store / preview builds talk to https://uproptech.com only, so cleartext is switched off there
// (Google Play pre-launch & security review flag apps that allow cleartext traffic).
const RELEASE_PROFILES = ['production', 'internal-testing', 'preview'];
const allowCleartext = !RELEASE_PROFILES.includes(process.env.EAS_BUILD_PROFILE || '');
const NOTIFICATION_ICON = './assets/images/notification-icon.png'; // white silhouette on transparent

module.exports = ({ config }) => {
  const hasGoogleServices = fs.existsSync(path.join(__dirname, GOOGLE_SERVICES));
  if (!hasGoogleServices) {
    console.warn('[app.config] google-services.json not found — Android push notifications will not work in this build.');
  }

  const plugins = (config.plugins || []).map((p) => {
    const name = Array.isArray(p) ? p[0] : p;
    if (name === 'expo-build-properties') {
      const opts = Array.isArray(p) ? p[1] || {} : {};
      return ['expo-build-properties', { ...opts, android: { ...(opts.android || {}), usesCleartextTraffic: allowCleartext } }];
    }
    if (name !== 'expo-notifications') return p;
    const opts = Array.isArray(p) ? p[1] || {} : {};
    return [
      'expo-notifications',
      {
        ...opts,
        // Android status-bar icon must be monochrome; a coloured logo renders as a white square
        icon: NOTIFICATION_ICON,
        color: opts.color || '#10b981',
        defaultChannel: 'crm-alerts-v2', // keep in step with DeviceNotificationService DEFAULT_CHANNEL_ID
      },
    ];
  });

  return {
    ...config,
    plugins,
    android: {
      ...config.android,
      ...(hasGoogleServices ? { googleServicesFile: GOOGLE_SERVICES } : {}),
    },
  };
};
