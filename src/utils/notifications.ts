export type MatchNotificationPermission = 'granted' | 'denied' | 'default' | 'unsupported';

const ALERTS_PREF_KEY = 'menajerlik_match_alerts_v1';
let swRegistration: ServiceWorkerRegistration | null = null;

export function getNotificationPermission(): MatchNotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as MatchNotificationPermission;
}

export function isMatchAlertsEnabled(): boolean {
  try {
    return localStorage.getItem(ALERTS_PREF_KEY) === '1' && getNotificationPermission() === 'granted';
  } catch {
    return false;
  }
}

export async function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  if (swRegistration) return swRegistration;
  try {
    swRegistration = await navigator.serviceWorker.register('/sw.js');
    return swRegistration;
  } catch {
    return null;
  }
}

export async function requestMatchNotificationPermission(): Promise<{
  ok: boolean;
  permission: MatchNotificationPermission;
  message: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      ok: false,
      permission: 'unsupported',
      message: 'Tarayıcınız cihaz bildirimlerini desteklemiyor. Oyun içi uyarı şeridi yine de çalışacaktır.',
    };
  }

  try {
    await registerNotificationServiceWorker();
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      try {
        localStorage.setItem(ALERTS_PREF_KEY, '1');
      } catch {
        // ignore storage errors
      }
      await sendMatchNotification(
        'Menajerlik Kulübü Bildirimleri Açık',
        'Kupa / Şampiyonlar Ligi (13:55) ve Online Lig (20:55) maçlarından 5 dakika önce hatırlatma alacaksınız.',
        'mk-welcome'
      );
      return {
        ok: true,
        permission: 'granted',
        message: 'Maç bildirimleri açıldı! Kupa/ŞL (13:55) ve Lig (20:55) maçlarından 5 dk önce uyarı alacaksınız.',
      };
    }
    return {
      ok: false,
      permission: perm as MatchNotificationPermission,
      message:
        perm === 'denied'
          ? 'Bildirim izni reddedildi. Tarayıcı ayarlarından izin verebilirsiniz.'
          : 'Bildirim izni verilmedi.',
    };
  } catch {
    return {
      ok: false,
      permission: getNotificationPermission(),
      message: 'Bildirim izni alınırken bir sorun oluştu.',
    };
  }
}

export async function sendMatchNotification(
  title: string,
  body: string,
  tag = 'mk-match-alert'
): Promise<boolean> {
  if (getNotificationPermission() !== 'granted') return false;
  try {
    const reg = swRegistration ?? (await registerNotificationServiceWorker());
    if (reg && 'showNotification' in reg) {
      await reg.showNotification(title, {
        body,
        tag,
        renotify: false,
      } as NotificationOptions);
      return true;
    }
    new Notification(title, { body, tag });
    return true;
  } catch {
    return false;
  }
}
