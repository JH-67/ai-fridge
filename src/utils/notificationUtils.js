/**
 * 소비기한 알림 도구 (냉장고ON)
 *
 * - 알림 단계: 임박(설정한 기준 일수 이내) → 내일(D-1) → 오늘(D-Day) → 기한 지남
 * - 식재료마다 "단계별로 한 번씩만" 알림을 보냅니다.
 *   (며칠 앱을 안 열었다가 열어도, 지나간 단계 알림이 쌓여서 한꺼번에 오지 않고 현재 단계만 한 번 옵니다.)
 * - 안드로이드 크롬은 new Notification()을 막아 두었기 때문에
 *   서비스 워커(sw.js)의 showNotification()으로 알림을 띄웁니다.
 */
import { getExpiryStatus } from './dateUtils';
import { getWarningDays } from './notifySettings';

// 한 번에 새 알림이 이보다 많으면 하나로 묶어서 보냅니다.
const MAX_SEPARATE_NOTIFICATIONS = 3;
// 알림 기록 보관 기간 (일)
const HISTORY_KEEP_DAYS = 60;

const APP_ICON = '/icon-192.png';

/** 한국(기기) 시간 기준 오늘 날짜 "YYYY-MM-DD" */
export function todayLocalStr() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** 남은 날짜로 알림 단계를 정합니다. 알릴 필요가 없으면 null */
export function getNotifyStage(days) {
  if (days === 999 || days === undefined || days === null) return null; // 기한 미입력
  if (days < 0) return 'expired';
  if (days === 0) return 'd_day';
  if (days === 1) return 'd_minus_1';
  if (days <= getWarningDays()) return 'd_minus_3'; // 이름은 예전 기록과 맞추기 위해 유지
  return null;
}

export function buildNotifyText(item, days) {
  const name = item.name || '식재료';
  if (days < 0) return `${name}의 소비기한이 ${Math.abs(days)}일 지났어요. 상태를 확인해 주세요.`;
  if (days === 0) return `${name}의 소비기한이 오늘까지예요!`;
  if (days === 1) return `${name}의 소비기한이 내일까지예요. 오늘 요리에 활용해 보세요.`;
  return `${name}의 소비기한이 ${days}일 남았어요. 먼저 사용해 주세요.`;
}

/**
 * 아직 알리지 않은 식재료 목록을 찾습니다.
 * @param {{fridgeId: string, fridgeName: string, items: any[]}[]} fridges
 * @param {Record<string, any>} sentHistory - 기존 fridgeon_sent_notifications 값
 * @param {(stage: string) => boolean} [allowStage] - 알림을 보낼 단계인지 (설정에서 끈 종류는 건너뜀)
 * @returns {{pending: any[], nextHistory: Record<string,string>, changed: boolean}}
 */
export function findPendingNotifications(fridges, sentHistory, allowStage = () => true) {
  const today = todayLocalStr();
  const nextHistory = pruneHistory(sentHistory || {});
  let changed = Object.keys(nextHistory).length !== Object.keys(sentHistory || {}).length;
  const pending = [];

  fridges.forEach(({ fridgeId, fridgeName, items }) => {
    (items || []).forEach(item => {
      const { days } = getExpiryStatus(item.expiryDate);
      const stage = getNotifyStage(days);
      if (!stage || !allowStage(stage)) return;

      // 소비기한을 수정하면 키가 달라져서 새로 알림을 받을 수 있습니다.
      const key = `${fridgeId}_${item.id}_${stage}_${item.expiryDate}`;
      if (nextHistory[key]) return;

      nextHistory[key] = today;
      changed = true;
      pending.push({ key, fridgeId, fridgeName, item, days, stage });
    });
  });

  // 기한이 지난 것 → 오늘 → 내일 → 임박 순서
  pending.sort((a, b) => a.days - b.days);
  return { pending, nextHistory, changed };
}

/** 오래된 알림 기록을 지웁니다. (예전 버전의 true 값 기록도 정리) */
function pruneHistory(history) {
  const limit = new Date();
  limit.setDate(limit.getDate() - HISTORY_KEEP_DAYS);
  const limitStr = `${limit.getFullYear()}-${String(limit.getMonth() + 1).padStart(2, '0')}-${String(limit.getDate()).padStart(2, '0')}`;

  const result = {};
  Object.entries(history).forEach(([key, value]) => {
    if (typeof value === 'string' && value >= limitStr) result[key] = value;
  });
  return result;
}

/**
 * 시스템 알림 1개를 띄웁니다.
 * @param {(data: object) => void} onClickFallback - 서비스 워커가 없을 때 클릭 처리
 * @returns {Promise<boolean>} 성공 여부
 */
export async function showSystemNotification(title, body, data = {}, onClickFallback = null) {
  const options = {
    body,
    icon: APP_ICON,
    badge: APP_ICON,
    tag: data.tag || undefined,
    data,
    lang: 'ko'
  };

  // 1) 서비스 워커로 띄우기 (안드로이드 크롬, 설치된 PWA에서 필요)
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.showNotification) {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch (e) {
    console.warn('[알림] 서비스 워커 알림 실패, 기본 방식으로 다시 시도:', e);
  }

  // 2) 기본 방식 (PC 브라우저)
  try {
    const notif = new Notification(title, options);
    if (onClickFallback) {
      notif.onclick = () => {
        window.focus();
        onClickFallback(data);
        notif.close();
      };
    }
    return true;
  } catch (e) {
    console.warn('[알림] 시스템 알림을 띄울 수 없습니다:', e);
    return false;
  }
}

/**
 * 찾은 알림들을 실제로 보냅니다. 많으면 하나로 묶습니다.
 */
export async function sendPendingNotifications(pending, onClickFallback) {
  if (pending.length === 0) return;

  if (pending.length > MAX_SEPARATE_NOTIFICATIONS) {
    const names = pending.slice(0, 5).map(p => p.item.name).join(', ');
    const more = pending.length > 5 ? ` 외 ${pending.length - 5}가지` : '';
    const expired = pending.filter(p => p.days < 0).length;
    const soon = pending.length - expired;
    const parts = [];
    if (soon > 0) parts.push(`임박 ${soon}가지`);
    if (expired > 0) parts.push(`기한 지남 ${expired}가지`);
    await showSystemNotification(
      `[냉장고ON] 확인할 식재료 ${pending.length}가지`,
      `${parts.join(' · ')}\n${names}${more}`,
      { tag: 'fridgeon-summary' },
      onClickFallback
    );
    return;
  }

  for (const p of pending) {
    await showSystemNotification(
      `[냉장고ON] 소비기한 알림: ${p.item.name}`,
      `${buildNotifyText(p.item, p.days)}${p.fridgeName ? `\n(${p.fridgeName})` : ''}`,
      { tag: p.key, itemId: p.item.id, fridgeId: p.fridgeId },
      onClickFallback
    );
  }
}
