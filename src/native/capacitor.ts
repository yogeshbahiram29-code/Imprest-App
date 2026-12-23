import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Network } from '@capacitor/network';
import { Preferences } from '@capacitor/preferences';
import { Share } from '@capacitor/share';
import { StatusBar, Style } from '@capacitor/status-bar';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import type { ImprestNativeBridge, NativeGoogleCredential } from '../types/global';

interface NativePrintPlugin {
  print(options: {
    jobName?: string;
    paperSize?: 'A4' | 'Letter';
    landscape?: boolean;
  }): Promise<{ started: boolean }>;
}

const NativePrint = registerPlugin<NativePrintPlugin>('NativePrint');

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Initializes all Capacitor 6 native plugins with safe web fallbacks:
 * - @capacitor/app: Android hardware back button & resume sync trigger
 * - @capacitor/network: real-time connectivity tracking feeding offline guards
 * - @capacitor/preferences: non-sensitive key/value native storage
 * - @capacitor/filesystem + @capacitor/share: native JSON/document save & share
 */
export async function initCapacitorBridge(): Promise<ImprestNativeBridge> {
  const isNative = Capacitor.isNativePlatform();
  let connected = typeof navigator !== 'undefined' ? navigator.onLine : true;
  const networkListeners = new Set<(c: boolean) => void>();

  const notifyNetwork = (next: boolean) => {
    const changed = next !== connected;
    connected = next;
    networkListeners.forEach((cb) => cb(connected));
    if (changed && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(connected ? 'online' : 'offline'));
    }
  };

  try {
    const status = await Network.getStatus();
    connected = status.connected;
    await Network.addListener('networkStatusChange', (st) => {
      notifyNetwork(st.connected);
    });
  } catch {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => notifyNetwork(true));
      window.addEventListener('offline', () => notifyNetwork(false));
    }
  }

  if (isNative) {
    App.addListener('appStateChange', ({ isActive }) => {
      if (isActive && connected) {
        window.dispatchEvent(new Event('online'));
      }
    }).catch(() => {});

    App.addListener('backButton', ({ canGoBack }) => {
      const openDialog = document.querySelector('dialog[open]') as HTMLDialogElement | null;
      if (openDialog) {
        openDialog.close();
        return;
      }
      const activeNav = document.querySelector(
        'nav.tabs button[data-tab][aria-current="page"], aside.sidebar button[data-tab][aria-current="page"], #moreSheet button[data-tab][aria-current="page"]'
      ) as HTMLElement | null;
      const currentTab = activeNav?.dataset?.tab;
      if (window.ImprestApp && currentTab && currentTab !== 'home') {
        window.ImprestApp.show('home');
        return;
      }
      if (canGoBack) {
        window.history.back();
      } else {
        App.exitApp().catch(() => {});
      }
    }).catch(() => {});
  }

  const bridge: ImprestNativeBridge = {
    isNative: () => isNative,
    isOnline: () => connected,

    async getPref(key: string): Promise<string | null> {
      try {
        const { value } = await Preferences.get({ key });
        return value;
      } catch {
        try {
          return localStorage.getItem(key);
        } catch {
          return null;
        }
      }
    },

    async setPref(key: string, value: string): Promise<void> {
      try {
        await Preferences.set({ key, value });
      } catch {
        try {
          localStorage.setItem(key, value);
        } catch {
          // ignore storage quota errors
        }
      }
    },

    async removePref(key: string): Promise<void> {
      try {
        await Preferences.remove({ key });
      } catch {
        try {
          localStorage.removeItem(key);
        } catch {
          // ignore
        }
      }
    },

    async shareTextFile(fileName: string, content: string, mimeType = 'application/json'): Promise<boolean> {
      if (!isNative) {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        return true;
      }
      try {
        const res = await Filesystem.writeFile({
          path: fileName,
          data: content,
          directory: Directory.Cache,
          encoding: Encoding.UTF8,
        });
        await Share.share({
          title: fileName,
          url: res.uri,
          dialogTitle: `Share ${fileName}`,
        });
        return true;
      } catch {
        const res = await Filesystem.writeFile({
          path: fileName,
          data: utf8ToBase64(content),
          directory: Directory.Cache,
        });
        await Share.share({
          title: fileName,
          url: res.uri,
          dialogTitle: `Share ${fileName}`,
        });
        return true;
      }
    },

    async shareDataUrlFile(fileName: string, base64Data: string, mimeType = 'application/pdf'): Promise<boolean> {
      const clean = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      if (!isNative) {
        const bytes = Uint8Array.from(atob(clean), (c) => c.charCodeAt(0));
        const blob = new Blob([bytes], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        return true;
      }
      const res = await Filesystem.writeFile({
        path: fileName,
        data: clean,
        directory: Directory.Cache,
      });
      await Share.share({
        title: fileName,
        url: res.uri,
        dialogTitle: `Share ${fileName}`,
      });
      return true;
    },

    onNetworkChange(cb: (c: boolean) => void): () => void {
      networkListeners.add(cb);
      return () => networkListeners.delete(cb);
    },

    async signInWithGoogle(): Promise<NativeGoogleCredential | null> {
      try {
        const result = await FirebaseAuthentication.signInWithGoogle({
          skipNativeAuth: true,
        });
        const idToken = result.credential?.idToken;
        if (!idToken) {
          throw new Error(
            'Native Google Sign-In did not return an ID token. Check that android/app/google-services.json matches this app and the signing SHA-1 is registered in Firebase Console.'
          );
        }
        return {
          idToken,
          accessToken: result.credential?.accessToken || undefined,
        };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        if (code === '12501' || /cancel/i.test(msg)) {
          return null;
        }
        throw err;
      }
    },

    async signOut(): Promise<void> {
      try {
        await FirebaseAuthentication.signOut();
      } catch {
        // Ignore if native Google session is already signed out
      }
    },

    async setTheme(theme: 'light' | 'dark'): Promise<void> {
      const color = theme === 'dark' ? '#0A0F1E' : '#1E3A8A';
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', color);
      if (!isNative) return;
      try {
        await StatusBar.setStyle({ style: Style.Dark });
        await StatusBar.setBackgroundColor({ color });
      } catch {
        // Ignore on unsupported devices
      }
    },

    async print(jobName?: string, paperSize?: 'A4' | 'Letter', landscape?: boolean): Promise<void> {
      if (!isNative) {
        window.print();
        return;
      }
      const heading = (document.querySelector('header.top h1')?.textContent || 'MSETCL_Office_Suite')
        .trim()
        .replace(/[^a-zA-Z0-9._\-]+/g, '_');
      const d = new Date();
      const stamp = `${String(d.getDate()).padStart(2, '0')}_${String(d.getMonth() + 1).padStart(2, '0')}_${d.getFullYear()}`;
      const resolvedJob = jobName || `${heading}_${stamp}`;

      const paperStyle = document.querySelector('#paperCSS');
      const resolvedPaper: 'A4' | 'Letter' =
        paperSize || (paperStyle && !paperStyle.textContent?.trim() ? 'Letter' : 'A4');

      let resolvedLand = landscape;
      if (resolvedLand === undefined) {
        const boxes = Array.from(document.querySelectorAll('#printArea .pagebox:not(.skip)'));
        resolvedLand = boxes.length > 0 && boxes.every((b) => b.classList.contains('landbox'));
      }

      try {
        await NativePrint.print({
          jobName: resolvedJob,
          paperSize: resolvedPaper,
          landscape: resolvedLand,
        });
      } catch (err) {
        window.dispatchEvent(new Event('afterprint'));
        throw err;
      }
    },
  };

  window.ImprestNative = bridge;
  if (isNative) {
    // Android WebView's default window.print() is a silent no-op; route all module print buttons
    // to Android's native PrintManager ("Print / Save as PDF" dialog).
    window.print = () => {
      bridge.print().catch((err) => {
        console.error('Native print failed:', err);
      });
    };
  }
  try {
    const saved = localStorage.getItem('imprest_theme');
    const prefersDark =
      typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
    const initialTheme: 'light' | 'dark' =
      saved === 'dark' || saved === 'light' ? saved : prefersDark ? 'dark' : 'light';
    await bridge.setTheme(initialTheme);
  } catch {
    // ignore
  }
  return bridge;
}
