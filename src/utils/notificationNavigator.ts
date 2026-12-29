import { Linking } from 'react-native';
import Toast from 'react-native-toast-message';
import { isTrustedAppUrl } from './safeUrl';
import {
  NotificationPayload,
  NotificationTarget,
  resolveNotificationTarget,
  unavailableMessage,
} from './notificationTarget';
import { NotificationService } from '../Services/NotificationService';
import { useAuthStore } from '../auth/store/authStore';

const DUPLICATE_TAP_MS = 1500;
let lastTap = { key: '', at: 0 };

function targetOf(item: NotificationPayload): NotificationTarget {
  const isSuperAdmin = useAuthStore.getState().user?.role?.trim().toLowerCase() === 'superadmin';
  return resolveNotificationTarget(item, { isSuperAdmin });
}

/** Whether tapping this notification leads anywhere (shows the "open" arrow in the lists). */
export const hasNotificationDestination = (item: NotificationPayload): boolean => targetOf(item).kind !== 'none';

const explain = (message: string) => Toast.show({ type: 'info', text1: "Can't open this alert", text2: message });

/** The server looks up the lead behind a reminder and checks that this user may still open it. */
async function resolveOnServer(target: Extract<NotificationTarget, { kind: 'resolve' }>): Promise<string | null> {
  try {
    const found = await NotificationService.resolveTarget(target.query);
    if (found?.status === 'ok') {
      if (found.leadId) return `/admin/leads/${found.leadId}`;
      const next = resolveNotificationTarget({
        relatedEntityType: found.entityType, relatedEntityId: found.entityId, link: found.link,
      });
      return next.kind === 'route' ? next.route : target.fallback;
    }
    if (found?.status === 'no_destination') return target.fallback;
    explain(unavailableMessage(found?.status, found?.message));
    return null;
  } catch (err: any) {
    const status = err?.response?.status;
    if (status === 404) return target.fallback; // server version without this endpoint
    console.warn('[Notifications] Could not look up the notification:', status ?? err?.message);
    explain(status ? 'The server had a problem. Try again in a moment.' : 'Check your internet connection and try again.');
    return null;
  }
}

/** Opens a notification: pushes and the in-app lists both come through here. Returns true when a screen opened. */
export async function navigateToNotification(
  item: NotificationPayload,
  router: any,
  options: { fallback?: string } = {}
): Promise<boolean> {
  const key = String(item.notificationId ?? item.id ?? `${item.type}:${item.relatedEntityId}:${item.link}`);
  const now = Date.now();
  if (key === lastTap.key && now - lastTap.at < DUPLICATE_TAP_MS) return false;
  lastTap = { key, at: now };

  const target = targetOf(item);
  if (target.kind === 'external') {
    // Only open links to our own domain — a notification must never send the user to an outside site
    if (!isTrustedAppUrl(target.url)) {
      console.warn('[Notifications] Blocked external link from notification');
      return false;
    }
    try {
      await Linking.openURL(target.url);
      return true;
    } catch {
      explain('The link could not be opened.');
      return false;
    }
  }

  let route: string | null | undefined;
  if (target.kind === 'route') route = target.route;
  else if (target.kind === 'resolve') route = await resolveOnServer(target);
  else if (useAuthStore.getState().user?.role?.trim().toLowerCase() === 'superadmin') route = options.fallback && '/superadmin/notifications';
  else route = options.fallback;
  if (!route) return false;

  // The user may have signed out while the server was answering
  if (!useAuthStore.getState().isAuthenticated) return false;
  router.push(route as any);
  return true;
}
