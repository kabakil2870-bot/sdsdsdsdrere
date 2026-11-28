/**
 * SD Veresiye — bildirim katmanı (ayrı dosya, ağırlaştırmaz).
 *
 * İki iş yapar:
 *  1) Tarayıcı bildirimi izni ister ve son görülen bakiyeyi saklar.
 *  2) Sayfa açıldığında / öne geldiğinde bakiyeyi karşılaştırır:
 *     borç arttıysa "yeni alışveriş", azaldıysa "ödeme alındı" bildirimi gösterir.
 *
 * Sınır: Tarayıcı kapalıyken bildirim GÖNDERİLEMEZ. Bu bir web kısıtıdır;
 * gerçek arka plan bildirimi için sunucu tarafı push aboneliği gerekir.
 */

const LAST_BALANCE_KEY = 'sd-veresiye-last-balance-v1';

export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function notificationPermission(): NotificationPermission | 'unsupported' {
  if (!notificationsSupported()) return 'unsupported';
  return Notification.permission; // 'default' | 'granted' | 'denied'
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationsSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function readLastBalance(): number | null {
  try {
    const raw = window.localStorage.getItem(LAST_BALANCE_KEY);
    if (raw === null) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

export function writeLastBalance(balance: number): void {
  try { window.localStorage.setItem(LAST_BALANCE_KEY, String(balance)); } catch { /* yoksay */ }
}

export function clearLastBalance(): void {
  try { window.localStorage.removeItem(LAST_BALANCE_KEY); } catch { /* yoksay */ }
}

/** Tutarı Türkçe biçimde yazar: 1.234,50 TL */
function money(value: number): string {
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency', currency: 'TRY', minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(Math.abs(value));
}

/**
 * Bakiye değiştiyse bildirim gösterir.
 * @returns {null | {type: 'purchase' | 'payment', amount: number}}
 */
export type BalanceChange = { type: 'purchase' | 'payment'; amount: number };

export function notifyBalanceChange(previous: number | null, current: number): BalanceChange | null {
  if (previous === null || previous === undefined) return null;
  const diff = Number(current) - Number(previous);
  // 1 kuruşun altındaki oynamaları yoksay (yuvarlama).
  if (Math.abs(diff) < 0.01) return null;

  const type = diff > 0 ? 'purchase' : 'payment';
  const amount = Math.abs(diff);

  if (notificationsSupported() && Notification.permission === 'granted') {
    try {
      const title = type === 'purchase' ? 'Yeni veresiye alışverişi' : 'Ödeme alındı';
      const body = type === 'purchase'
        ? `Hesabınıza ${money(amount)} tutarında alışveriş eklendi. Güncel borç: ${money(current)}`
        : `Hesabınıza ${money(amount)} ödeme işlendi. Kalan borç: ${money(current)}`;
      const notification = new Notification(title, {
        body,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag: 'sd-veresiye-balance',
        lang: 'tr',
      });
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
    } catch {
      /* Bildirim gösterilemezse sessizce geç. */
    }
  }

  return { type, amount };
}
