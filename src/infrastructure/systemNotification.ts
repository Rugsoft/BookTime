const NOTIFICATION_PREF_KEY = 'booktime:systemNotifications';
const NOTIFICATION_TAG = 'booktime-session-complete';
export const DEFAULT_SYSTEM_NOTIFICATIONS_ENABLED = false;

export type NotificationPermissionState = 'unsupported' | NotificationPermission;

export interface SessionCompleteNotificationInput {
  bookTitle?: string;
  minutes: number;
}

function getNotificationApi(): typeof Notification | null {
  const api = (globalThis as { Notification?: typeof Notification })
    .Notification;
  return typeof api === 'function' ? api : null;
}

function getStorage(): Storage | null {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage ?? null;
  } catch {
    return null;
  }
}

export function readNotificationPreference(): boolean {
  try {
    const raw = getStorage()?.getItem(NOTIFICATION_PREF_KEY) ?? null;
    if (raw === null) return DEFAULT_SYSTEM_NOTIFICATIONS_ENABLED;
    return raw === 'true';
  } catch {
    return DEFAULT_SYSTEM_NOTIFICATIONS_ENABLED;
  }
}

export function saveNotificationPreference(enabled: boolean): void {
  try {
    getStorage()?.setItem(NOTIFICATION_PREF_KEY, String(enabled));
  } catch {
    // Storage unavailable (private mode, quota): keep the in-memory choice.
  }
}

export function isNotificationSupported(): boolean {
  return getNotificationApi() !== null;
}

export function getNotificationPermission(): NotificationPermissionState {
  const api = getNotificationApi();
  return api ? api.permission : 'unsupported';
}

/**
 * Must be called synchronously inside a user gesture (click handler)
 * so browsers show the permission prompt.
 */
export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  const api = getNotificationApi();
  if (!api) return 'unsupported';
  try {
    return await api.requestPermission();
  } catch {
    return api.permission;
  }
}

export function buildSessionCompleteNotification({
  bookTitle,
  minutes,
}: SessionCompleteNotificationInput): { title: string; body: string } {
  return {
    title: 'Sesión de lectura completada',
    body: bookTitle
      ? `«${bookTitle}» · ${minutes} min registrados`
      : `${minutes} min de lectura`,
  };
}

async function showViaServiceWorker(
  title: string,
  options: NotificationOptions,
): Promise<boolean> {
  try {
    const container = (globalThis as { navigator?: Navigator }).navigator
      ?.serviceWorker;
    if (!container) return false;
    const registration = await container.getRegistration();
    if (!registration) return false;
    await registration.showNotification(title, options);
    return true;
  } catch {
    return false;
  }
}

/**
 * Shows a silent system notification when a session completes.
 * Requires the opt-in preference and granted permission. Never throws.
 */
export async function showSessionCompleteNotification(
  input: SessionCompleteNotificationInput,
): Promise<boolean> {
  try {
    const api = getNotificationApi();
    if (!api || api.permission !== 'granted') return false;
    if (!readNotificationPreference()) return false;

    const { title, body } = buildSessionCompleteNotification(input);
    const options: NotificationOptions = {
      body,
      icon: `${import.meta.env.BASE_URL}favicon.png`,
      tag: NOTIFICATION_TAG,
      silent: true,
    };

    if (await showViaServiceWorker(title, options)) return true;

    new api(title, options);
    return true;
  } catch {
    return false;
  }
}
