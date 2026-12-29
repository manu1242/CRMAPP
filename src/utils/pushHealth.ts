/** Turns the phone's and the server's view of push notifications into one verdict and the next thing to do. */
export interface PushHealthInput {
  permission: 'granted' | 'denied' | 'undetermined' | 'unavailable';
  canAskAgain: boolean;
  channels: { name: string; enabled: boolean }[];
  hasToken: boolean;
  /** null = the server couldn't be asked. */
  server: { storageReady?: boolean; thisDeviceRegistered?: boolean } | null;
}

export type PushAction = 'allow' | 'settings' | 'register' | 'retry' | 'none';

export interface PushHealth {
  ok: boolean;
  title: string;
  message: string;
  action: PushAction;
}

export function pushHealth(input: PushHealthInput): PushHealth {
  const problem = (title: string, message: string, action: PushAction): PushHealth => ({ ok: false, title, message, action });
  if (input.permission === 'unavailable') {
    return problem('Not available on this device', 'This app version or device can’t receive push notifications.', 'none');
  }
  if (input.permission !== 'granted') {
    return input.canAskAgain
      ? problem('Notifications are off', 'Allow notifications to get lead and follow-up alerts on this phone.', 'allow')
      : problem('Notifications are blocked', 'Turn them on for this app in your phone’s settings.', 'settings');
  }
  const muted = input.channels.filter((channel) => !channel.enabled);
  if (muted.length > 0) {
    return problem('Some alerts are silenced', `“${muted.map((channel) => channel.name).join('” and “')}” is turned off in your phone’s settings.`, 'settings');
  }
  if (!input.server) {
    return problem('Couldn’t check with the CRM', 'Check your internet connection and try again.', 'retry');
  }
  if (input.server.storageReady === false) {
    return problem('Server not ready', 'Your company’s CRM can’t store phone registrations yet. Contact your administrator.', 'none');
  }
  if (!input.hasToken || !input.server.thisDeviceRegistered) {
    return problem('This phone isn’t registered', 'Register it to receive alerts here.', 'register');
  }
  return {
    ok: true,
    title: 'This phone is set up',
    message: 'Alerts can be delivered here. Battery saver, Do Not Disturb or no connection can still delay them.',
    action: 'none',
  };
}
