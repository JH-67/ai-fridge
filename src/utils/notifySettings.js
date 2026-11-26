/**
 * 소비기한 알림 설정 (이 기기에 저장: fridgeon_notify_settings)
 *
 * - warningDays: 며칠 남았을 때부터 '임박'으로 볼지 (홈 색상, 임박 개수, 레시피 '임박 재료', 알림 모두 이 기준 사용)
 * - notifySoon: 임박 알림 받기
 * - notifyExpired: 기한 지남 알림 받기
 * - dailySummary: 앱을 열 때 하루 한 번 '오늘 확인할 식재료' 안내 띄우기
 * - allFridges: 모든 냉장고의 식재료를 알림 (끄면 지금 보고 있는 냉장고만)
 *
 * 알림 권한은 기기(브라우저)마다 따로라서, 이 설정도 기기마다 저장합니다.
 */

const STORAGE_KEY = 'fridgeon_notify_settings';

export const WARNING_DAY_OPTIONS = [1, 2, 3, 5, 7];

export const DEFAULT_NOTIFY_SETTINGS = {
  warningDays: 3,
  notifySoon: true,
  notifyExpired: true,
  dailySummary: true,
  allFridges: true
};

export function loadNotifySettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    const merged = { ...DEFAULT_NOTIFY_SETTINGS, ...(saved || {}) };
    if (!WARNING_DAY_OPTIONS.includes(merged.warningDays)) merged.warningDays = DEFAULT_NOTIFY_SETTINGS.warningDays;
    return merged;
  } catch (e) {
    return { ...DEFAULT_NOTIFY_SETTINGS };
  }
}

export function saveNotifySettings(settings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

// 날짜 계산(dateUtils)에서 바로 쓰는 현재 '임박 기준' (화면 어디서나 같은 기준을 쓰도록)
let currentWarningDays = loadNotifySettings().warningDays;

export function getWarningDays() {
  return currentWarningDays;
}

export function setWarningDays(days) {
  currentWarningDays = WARNING_DAY_OPTIONS.includes(days) ? days : DEFAULT_NOTIFY_SETTINGS.warningDays;
}
