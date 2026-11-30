/**
 * 푸시 알림 내용 계산 (서버의 매일 알림 함수에서 사용, Firebase 없이 시험 가능)
 *
 * - 한국 시간 기준 '오늘'로 남은 날짜를 계산합니다. (서버는 UTC로 돌기 때문)
 * - 식재료마다 단계(임박 → 내일 → 오늘 → 기한 지남)별로 한 번씩만 알립니다. (기기별 기록 사용)
 * - 한 기기에는 하루 한 번, 새로 알릴 것들을 묶어서 푸시 1개로 보냅니다.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const HISTORY_KEEP_DAYS = 60;

export const DEFAULT_PUSH_SETTINGS = { warningDays: 3, notifySoon: true, notifyExpired: true };

/** 한국 시간 기준 오늘 "YYYY-MM-DD" */
export function todayInSeoul(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** "YYYY-MM-DD" 두 날짜 사이의 일 수 (expiry - today). 날짜가 없거나 이상하면 null */
export function daysLeft(today, expiry) {
  const re = /^(\d{4})-(\d{2})-(\d{2})$/;
  const a = re.exec(today || '');
  const b = re.exec(expiry || '');
  if (!a || !b) return null;
  const t = Date.UTC(+a[1], +a[2] - 1, +a[3]);
  const e = Date.UTC(+b[1], +b[2] - 1, +b[3]);
  return Math.round((e - t) / DAY_MS);
}

export function stageOf(days, warningDays) {
  if (days === null) return null;
  if (days < 0) return 'expired';
  if (days === 0) return 'd_day';
  if (days === 1) return 'd_minus_1';
  if (days <= warningDays) return 'd_minus_3';
  return null;
}

function itemText(name, days) {
  if (days < 0) return `${name}의 소비기한이 ${Math.abs(days)}일 지났어요. 상태를 확인해 주세요.`;
  if (days === 0) return `${name}의 소비기한이 오늘까지예요!`;
  if (days === 1) return `${name}의 소비기한이 내일까지예요. 오늘 요리에 활용해 보세요.`;
  return `${name}의 소비기한이 ${days}일 남았어요. 먼저 사용해 주세요.`;
}

function pruneSent(sent, today) {
  const result = {};
  Object.entries(sent || {}).forEach(([key, date]) => {
    const age = daysLeft(date, today);
    if (typeof date === 'string' && age !== null && age <= HISTORY_KEEP_DAYS) result[key] = date;
  });
  return result;
}

/**
 * 기기 하나에 보낼 푸시를 계산합니다.
 * @param {{fridges: {id, name, items}[], settings?: object, sent?: Record<string,string>, today: string}} input
 * @returns {{ message: {title, body, data} | null, nextSent: Record<string,string>, count: number }}
 */
export function planDevicePush({ fridges, settings, sent, today }) {
  const s = { ...DEFAULT_PUSH_SETTINGS, ...(settings || {}) };
  const nextSent = pruneSent(sent, today);
  const entries = [];

  (fridges || []).forEach(f => {
    (f.items || []).forEach(item => {
      if (!item || !item.id) return;
      const days = daysLeft(today, item.expiryDate);
      const stage = stageOf(days, s.warningDays);
      if (!stage) return;
      if (stage === 'expired' ? !s.notifyExpired : !s.notifySoon) return;
      const key = `${f.id}_${item.id}_${stage}_${item.expiryDate}`;
      if (nextSent[key]) return;
      nextSent[key] = today;
      entries.push({ fridgeId: f.id, fridgeName: f.name, itemId: item.id, name: item.name || '식재료', days });
    });
  });

  if (entries.length === 0) return { message: null, nextSent, count: 0 };

  entries.sort((a, b) => a.days - b.days);
  const multiFridge = new Set((fridges || []).map(f => f.id)).size > 1;

  if (entries.length === 1) {
    const e = entries[0];
    return {
      count: 1,
      nextSent,
      message: {
        title: `[냉장고ON] 소비기한 알림: ${e.name}`,
        body: itemText(e.name, e.days) + (multiFridge && e.fridgeName ? `\n(${e.fridgeName})` : ''),
        data: { tag: `push-${e.itemId}`, itemId: e.itemId, fridgeId: e.fridgeId }
      }
    };
  }

  const expired = entries.filter(e => e.days < 0).length;
  const soon = entries.length - expired;
  const parts = [];
  if (soon) parts.push(`임박 ${soon}가지`);
  if (expired) parts.push(`기한 지남 ${expired}가지`);
  const names = entries.slice(0, 5).map(e => e.name).join(', ') + (entries.length > 5 ? ` 외 ${entries.length - 5}가지` : '');
  return {
    count: entries.length,
    nextSent,
    message: {
      title: `[냉장고ON] 확인할 식재료 ${entries.length}가지`,
      body: `${parts.join(' · ')}\n${names}`,
      data: { tag: 'push-summary' }
    }
  };
}
