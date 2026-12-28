import { useCallback, useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

let swRegistered = false;

export function initOfflineServiceWorker() {
  if (swRegistered || typeof window === 'undefined') return;
  swRegistered = true;
  try {
    registerSW({
      immediate: true,
      onOfflineReady() {
        window.dispatchEvent(new CustomEvent('studytrack:offline-ready'));
      },
    });
  } catch {
    // Graceful fallback if SW registration is restricted in nested preview
  }
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

interface NetworkInformationLike extends EventTarget {
  effectiveType?: 'slow-2g' | '2g' | '3g' | '4g';
  saveData?: boolean;
  downlink?: number;
}

export type ConnectionHealthState = 'online' | 'slow' | 'limited' | 'offline';

const LOW_DATA_KEY = 'studytrack_low_data_mode_v1';

export function useNetworkResilience() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [serverReachable, setServerReachable] = useState<boolean>(true);
  const [checkingConnection, setCheckingConnection] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [effectiveType, setEffectiveType] = useState<string>('4g');
  const [browserSaveData, setBrowserSaveData] = useState(false);
  const [offlineReady, setOfflineReady] = useState(() =>
    typeof navigator !== 'undefined' && Boolean(navigator.serviceWorker?.controller),
  );
  const [manualLowData, setManualLowData] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(LOW_DATA_KEY) === '1';
    } catch {
      return false;
    }
  });

  const checkConnectionNow = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOnline(false);
      setServerReachable(false);
      setLastCheckedAt(Date.now());
      return false;
    }
    setCheckingConnection(true);
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 3500);
      const resp = await fetch('/api/health', {
        method: 'GET',
        cache: 'no-store',
        credentials: 'include',
        signal: controller.signal,
      });
      window.clearTimeout(timeout);
      const isJson = (resp.headers.get('content-type') || '').toLowerCase().includes('application/json');
      let ok = false;
      if (resp.ok && isJson) {
        const body = (await resp.json().catch(() => null)) as { ok?: boolean; status?: string } | null;
        ok = Boolean(body && (body.ok === true || body.status === 'ok'));
      }
      setIsOnline(true);
      setServerReachable(ok);
      setLastCheckedAt(Date.now());
      return ok;
    } catch {
      setServerReachable(false);
      setLastCheckedAt(Date.now());
      return false;
    } finally {
      setCheckingConnection(false);
    }
  }, []);

  useEffect(() => {
    initOfflineServiceWorker();

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then(() => setOfflineReady(true))
        .catch(() => {});
    }

    const syncConnection = () => {
      const conn = (navigator as unknown as { connection?: NetworkInformationLike }).connection;
      if (conn) {
        setEffectiveType(conn.effectiveType || '4g');
        setBrowserSaveData(Boolean(conn.saveData));
      }
    };

    const onOnline = () => {
      setIsOnline(true);
      syncConnection();
      void checkConnectionNow();
    };
    const onOffline = () => {
      setIsOnline(false);
      setServerReachable(false);
      setLastCheckedAt(Date.now());
    };
    const onOfflineReady = () => setOfflineReady(true);

    syncConnection();
    void checkConnectionNow();

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('studytrack:offline-ready', onOfflineReady);

    const conn = (navigator as unknown as { connection?: NetworkInformationLike }).connection;
    conn?.addEventListener?.('change', syncConnection);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('studytrack:offline-ready', onOfflineReady);
      conn?.removeEventListener?.('change', syncConnection);
    };
  }, [checkConnectionNow]);

  const isSlowConnection =
    effectiveType === 'slow-2g' || effectiveType === '2g' || browserSaveData;
  const effectiveOffline = !isOnline || !serverReachable;
  const lowDataActive = effectiveOffline || isSlowConnection || manualLowData;

  const connectionStatus: ConnectionHealthState = !isOnline
    ? 'offline'
    : !serverReachable
      ? 'limited'
      : isSlowConnection || manualLowData
        ? 'slow'
        : 'online';

  useEffect(() => {
    document.documentElement.classList.toggle('low-data-mode', lowDataActive);
  }, [lowDataActive]);

  const toggleManualLowData = useCallback(() => {
    setManualLowData((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(LOW_DATA_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  return {
    isOnline,
    serverReachable,
    effectiveOffline,
    connectionStatus,
    checkingConnection,
    lastCheckedAt,
    effectiveType,
    isSlowConnection,
    lowDataActive,
    manualLowData,
    offlineReady,
    toggleManualLowData,
    checkConnectionNow,
  };
}
