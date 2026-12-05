import { afterEach, describe, expect, it, vi } from 'vitest';

type SystemNotificationModule = typeof import('./systemNotification');

const PREF_KEY = 'booktime:systemNotifications';

function installFakeStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  const storage = {
    getItem: vi.fn((key: string) => store.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      store.set(key, value);
    }),
    removeItem: vi.fn((key: string) => {
      store.delete(key);
    }),
  };
  vi.stubGlobal('localStorage', storage);
  return { store, storage };
}

function installFakeNotification(
  permission: NotificationPermission,
  options: { requestResult?: NotificationPermission; throwOnConstruct?: boolean } = {},
) {
  const instances: Array<{ title: string; options?: NotificationOptions }> = [];
  const requestPermission = vi.fn(async () => {
    FakeNotification.permission = options.requestResult ?? permission;
    return FakeNotification.permission;
  });

  class FakeNotification {
    static permission: NotificationPermission = permission;
    static requestPermission = requestPermission;

    constructor(title: string, notificationOptions?: NotificationOptions) {
      if (options.throwOnConstruct) {
        throw new TypeError('Illegal constructor');
      }
      instances.push({ title, options: notificationOptions });
    }
  }

  vi.stubGlobal('Notification', FakeNotification);
  return { FakeNotification, instances, requestPermission };
}

function installFakeServiceWorker(options: {
  registration?: boolean;
  showThrows?: boolean;
  getRegistrationThrows?: boolean;
}) {
  const showNotification = vi.fn(async () => {
    if (options.showThrows) throw new Error('No active worker');
  });
  const getRegistration = vi.fn(async () => {
    if (options.getRegistrationThrows) throw new Error('SecurityError');
    return options.registration ? { showNotification } : undefined;
  });
  vi.stubGlobal('navigator', { serviceWorker: { getRegistration } });
  return { getRegistration, showNotification };
}

async function loadModule(): Promise<SystemNotificationModule> {
  vi.resetModules();
  return import('./systemNotification');
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('systemNotification preference', () => {
  it('is opt-in: defaults to disabled when nothing is stored', async () => {
    installFakeStorage();
    const mod = await loadModule();

    expect(mod.DEFAULT_SYSTEM_NOTIFICATIONS_ENABLED).toBe(false);
    expect(mod.readNotificationPreference()).toBe(false);
  });

  it('reads and persists the preference under booktime:systemNotifications', async () => {
    const { store } = installFakeStorage({ [PREF_KEY]: 'true' });
    const mod = await loadModule();

    expect(mod.readNotificationPreference()).toBe(true);

    mod.saveNotificationPreference(false);
    expect(store.get(PREF_KEY)).toBe('false');
    expect(mod.readNotificationPreference()).toBe(false);
  });

  it('falls back to the default when storage throws', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceeded');
      },
    });
    const mod = await loadModule();

    expect(mod.readNotificationPreference()).toBe(false);
    expect(() => mod.saveNotificationPreference(true)).not.toThrow();
  });
});

describe('systemNotification permission', () => {
  it('reports unsupported when the Notification API is missing', async () => {
    vi.stubGlobal('Notification', undefined);
    const mod = await loadModule();

    expect(mod.isNotificationSupported()).toBe(false);
    expect(mod.getNotificationPermission()).toBe('unsupported');
    await expect(mod.requestNotificationPermission()).resolves.toBe('unsupported');
  });

  it('reads the current permission', async () => {
    installFakeNotification('denied');
    const mod = await loadModule();

    expect(mod.isNotificationSupported()).toBe(true);
    expect(mod.getNotificationPermission()).toBe('denied');
  });

  it('requests permission and returns the browser decision', async () => {
    const { requestPermission } = installFakeNotification('default', {
      requestResult: 'granted',
    });
    const mod = await loadModule();

    await expect(mod.requestNotificationPermission()).resolves.toBe('granted');
    expect(requestPermission).toHaveBeenCalledTimes(1);
  });

  it('returns the current permission when the request rejects', async () => {
    const { FakeNotification } = installFakeNotification('default');
    FakeNotification.requestPermission = vi.fn(async () => {
      throw new Error('blocked');
    });
    const mod = await loadModule();

    await expect(mod.requestNotificationPermission()).resolves.toBe('default');
  });
});

describe('buildSessionCompleteNotification', () => {
  it('includes the book title and logged minutes', async () => {
    const mod = await loadModule();

    expect(
      mod.buildSessionCompleteNotification({ bookTitle: 'Dune', minutes: 25 }),
    ).toEqual({
      title: 'Sesión de lectura completada',
      body: '«Dune» · 25 min registrados',
    });
  });

  it('uses a generic body without a book', async () => {
    const mod = await loadModule();

    expect(mod.buildSessionCompleteNotification({ minutes: 15 })).toEqual({
      title: 'Sesión de lectura completada',
      body: '15 min de lectura',
    });
  });
});

describe('showSessionCompleteNotification', () => {
  it('prefers the service worker registration when available', async () => {
    installFakeStorage({ [PREF_KEY]: 'true' });
    const { instances } = installFakeNotification('granted');
    const { showNotification } = installFakeServiceWorker({ registration: true });
    const mod = await loadModule();

    await expect(
      mod.showSessionCompleteNotification({ bookTitle: 'Dune', minutes: 25 }),
    ).resolves.toBe(true);

    expect(showNotification).toHaveBeenCalledTimes(1);
    expect(showNotification).toHaveBeenCalledWith(
      'Sesión de lectura completada',
      expect.objectContaining({
        body: '«Dune» · 25 min registrados',
        icon: '/favicon.png',
        tag: 'booktime-session-complete',
        silent: true,
      }),
    );
    expect(instances).toHaveLength(0);
  });

  it('falls back to the Notification constructor without a registration', async () => {
    installFakeStorage({ [PREF_KEY]: 'true' });
    const { instances } = installFakeNotification('granted');
    installFakeServiceWorker({ registration: false });
    const mod = await loadModule();

    await expect(
      mod.showSessionCompleteNotification({ minutes: 10 }),
    ).resolves.toBe(true);

    expect(instances).toHaveLength(1);
    expect(instances[0].title).toBe('Sesión de lectura completada');
    expect(instances[0].options).toMatchObject({
      body: '10 min de lectura',
      silent: true,
      tag: 'booktime-session-complete',
    });
  });

  it('falls back to the constructor when the service worker path fails', async () => {
    installFakeStorage({ [PREF_KEY]: 'true' });
    const { instances } = installFakeNotification('granted');
    installFakeServiceWorker({ registration: true, showThrows: true });
    const mod = await loadModule();

    await expect(
      mod.showSessionCompleteNotification({ minutes: 10 }),
    ).resolves.toBe(true);
    expect(instances).toHaveLength(1);
  });

  it('never throws when every path fails', async () => {
    installFakeStorage({ [PREF_KEY]: 'true' });
    installFakeNotification('granted', { throwOnConstruct: true });
    installFakeServiceWorker({ getRegistrationThrows: true });
    const mod = await loadModule();

    await expect(
      mod.showSessionCompleteNotification({ minutes: 10 }),
    ).resolves.toBe(false);
  });

  it('does not notify when the preference is off', async () => {
    installFakeStorage({ [PREF_KEY]: 'false' });
    const { instances } = installFakeNotification('granted');
    const { getRegistration } = installFakeServiceWorker({ registration: true });
    const mod = await loadModule();

    await expect(
      mod.showSessionCompleteNotification({ minutes: 10 }),
    ).resolves.toBe(false);
    expect(getRegistration).not.toHaveBeenCalled();
    expect(instances).toHaveLength(0);
  });

  it('does not notify when permission is not granted', async () => {
    installFakeStorage({ [PREF_KEY]: 'true' });
    const { instances } = installFakeNotification('default');
    const { getRegistration } = installFakeServiceWorker({ registration: true });
    const mod = await loadModule();

    await expect(
      mod.showSessionCompleteNotification({ minutes: 10 }),
    ).resolves.toBe(false);
    expect(getRegistration).not.toHaveBeenCalled();
    expect(instances).toHaveLength(0);
  });

  it('does not notify when the API is unsupported', async () => {
    installFakeStorage({ [PREF_KEY]: 'true' });
    vi.stubGlobal('Notification', undefined);
    const mod = await loadModule();

    await expect(
      mod.showSessionCompleteNotification({ minutes: 10 }),
    ).resolves.toBe(false);
  });
});
