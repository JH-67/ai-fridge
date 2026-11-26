/**
 * Calculate days remaining until expiryDate.
 * > 0: D-N (e.g., 2 -> "D-2")
 * = 0: D-Day ("오늘 만료")
 * < 0: D+N (e.g., -1 -> "D+1 초과")
 */
import { getWarningDays } from './notifySettings';

export function getExpiryStatus(expiryDateStr) {
  if (!expiryDateStr) return { days: 999, status: 'safe', label: '미입력', badgeClass: 'bg-slate-100 text-slate-600' };

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [year, month, day] = expiryDateStr.split('-').map(Number);
  const targetDate = new Date(year, month - 1, day);
  targetDate.setHours(0, 0, 0, 0);

  const diffTime = targetDate.getTime() - today.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return {
      days: diffDays,
      status: 'expired',
      label: `D+${Math.abs(diffDays)} 초과`,
      badgeClass: 'bg-rose-100 text-error border border-rose-300 font-bold'
    };
  } else if (diffDays === 0) {
    return {
      days: 0,
      status: 'warning',
      label: 'D-Day 오늘 만료',
      badgeClass: 'bg-amber-100 text-warning border border-amber-300 font-bold'
    };
  } else if (diffDays <= getWarningDays()) {
    return {
      days: diffDays,
      status: 'warning',
      label: `D-${diffDays} 임박`,
      badgeClass: 'bg-amber-100 text-warning border border-amber-300 font-bold'
    };
  } else if (diffDays <= Math.max(7, getWarningDays())) {
    return {
      days: diffDays,
      status: 'safe',
      label: `D-${diffDays} 신선`,
      badgeClass: 'bg-mint-surface text-light-primary border border-sage-tint'
    };
  } else {
    return {
      days: diffDays,
      status: 'safe',
      label: `D-${diffDays} 안전`,
      badgeClass: 'bg-slate-100 text-slate-600'
    };
  }
}

export function formatDate(dateStr) {
  if (!dateStr) return '';
  return dateStr.replace(/-/g, '.');
}
