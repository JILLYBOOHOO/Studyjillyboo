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

const LOW_DATA_KEY = 'studytrack_low_data_mode_v1';

export function useNetworkResilience() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [effectiveType, setEffectiveType] = useState<string>('4g');
  const [browserSaveData, setBrowserSaveData] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [manualLowData, setManualLowData] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(LOW_DATA_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    initOfflineServiceWorker();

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
    };
    const onOffline = () => setIsOnline(false);
    const onOfflineReady = () => setOfflineReady(true);

    syncConnection();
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
  }, []);

  const isSlowConnection =
    effectiveType === 'slow-2g' || effectiveType === '2g' || browserSaveData;
  const lowDataActive = !isOnline || isSlowConnection || manualLowData;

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
    effectiveType,
    isSlowConnection,
    lowDataActive,
    manualLowData,
    offlineReady,
    toggleManualLowData,
  };
}
