/**
 * ブラウザ標準 PushManager（VAPID / Web Push）クライアント
 *
 * - 外部SDK不要（+0 KB）で iOS 16.4+ PWA（APNs）および Android Chrome（FCM）の両方に対応。
 * - PWA起動時（isStandalone）かつ学校選択済みのユーザーのみ利用する。
 */

import { SCHOOL_MAPPING } from './schools';

export type PushMorningMode = 'off' | 'all' | 'chopsticks';
export type FacilityId = '1' | '2' | '3';

export interface PushPreferences {
  morningMode: PushMorningMode;
  eveningEnabled: boolean;
}

export const PUSH_PREFS_STORAGE_KEY = 'push_prefs_v1';
export const DEFAULT_PUSH_PREFS: PushPreferences = {
  morningMode: 'off',
  eveningEnabled: false,
};

export const PUSH_API_URL = (process.env.NEXT_PUBLIC_PUSH_API_URL || '').replace(/\/$/, '');
export const VAPID_PUBLIC_KEY = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '').trim();

export function getFacilityIdFromSchool(schoolName: string): FacilityId | null {
  const facility = SCHOOL_MAPPING[schoolName]?.facility;
  if (!facility) return null;
  if (facility.includes('第一調理場')) return '1';
  if (facility.includes('第二調理場')) return '2';
  if (facility.includes('第三調理場')) return '3';
  return null;
}

export function isPushFeatureAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window &&
    Boolean(PUSH_API_URL) &&
    Boolean(VAPID_PUBLIC_KEY)
  );
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function loadPushPrefs(): PushPreferences {
  try {
    const raw = localStorage.getItem(PUSH_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PUSH_PREFS;
    const parsed = JSON.parse(raw) as Partial<PushPreferences>;
    const morningMode: PushMorningMode =
      parsed.morningMode === 'all' || parsed.morningMode === 'chopsticks'
        ? parsed.morningMode
        : 'off';
    const eveningEnabled = Boolean(parsed.eveningEnabled);
    return { morningMode, eveningEnabled };
  } catch {
    return DEFAULT_PUSH_PREFS;
  }
}

export function savePushPrefs(prefs: PushPreferences): void {
  try {
    localStorage.setItem(PUSH_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ストレージ不可環境では無視
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const output = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; i += 1) {
    output[i] = rawData.charCodeAt(i);
  }
  return output;
}

async function ensureServiceWorkerReady(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (!existing) {
    await navigator.serviceWorker.register('/sw.js');
  }
  return navigator.serviceWorker.ready;
}

export async function syncPushSubscription(params: {
  facilityId: FacilityId;
  morningMode: PushMorningMode;
  eveningEnabled: boolean;
  /** 学校変更時の裏同期では新規の権限ダイアログを出さない */
  silentOnly?: boolean;
}): Promise<{ ok: boolean; permission?: NotificationPermission; error?: string }> {
  if (!isPushFeatureAvailable()) {
    return { ok: false, error: 'unsupported' };
  }

  const { facilityId, morningMode, eveningEnabled, silentOnly = false } = params;
  const wantsAny = morningMode !== 'off' || eveningEnabled;

  try {
    const reg = await ensureServiceWorkerReady();
    const existingSub = await reg.pushManager.getSubscription();

    if (!wantsAny) {
      if (existingSub) {
        await fetch(`${PUSH_API_URL}/api/push/unsubscribe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: existingSub.endpoint }),
        }).catch(() => {});
        await existingSub.unsubscribe().catch(() => {});
      }
      savePushPrefs({ morningMode: 'off', eveningEnabled: false });
      return { ok: true, permission: Notification.permission };
    }

    let permission = Notification.permission;
    if (permission === 'denied') {
      return { ok: false, permission, error: 'denied' };
    }
    if (permission === 'default') {
      if (silentOnly) {
        return { ok: false, permission, error: 'permission_required' };
      }
      permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        return { ok: false, permission, error: permission };
      }
    }

    const sub =
      existingSub ??
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      }));

    const subJson = sub.toJSON();
    const endpoint = subJson.endpoint;
    const p256dh = subJson.keys?.p256dh;
    const auth = subJson.keys?.auth;
    if (!endpoint || !p256dh || !auth) {
      return { ok: false, permission, error: 'invalid_subscription' };
    }

    const res = await fetch(`${PUSH_API_URL}/api/push/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint,
        p256dh,
        auth,
        facilityId,
        morningMode,
        eveningEnabled,
      }),
    });

    if (!res.ok) {
      return { ok: false, permission, error: `server_${res.status}` };
    }

    savePushPrefs({ morningMode, eveningEnabled });
    return { ok: true, permission };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'sync_failed',
    };
  }
}

export async function sendTestPushNotification(): Promise<{ ok: boolean; error?: string }> {
  if (!isPushFeatureAvailable()) {
    return { ok: false, error: 'unsupported' };
  }
  try {
    const reg = await ensureServiceWorkerReady();
    const sub = await reg.pushManager.getSubscription();
    if (!sub) {
      return { ok: false, error: 'no_subscription' };
    }
    const res = await fetch(`${PUSH_API_URL}/api/push/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    });
    if (!res.ok) {
      return { ok: false, error: `server_${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'test_failed' };
  }
}
