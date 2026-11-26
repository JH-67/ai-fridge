/**
 * 수량·용량 계산 도구 (냉장고ON)
 *
 * - 무게(g, kg)끼리, 부피(ml, L)끼리는 서로 바꿔서 계산합니다.
 *   예) 우유 1L 중 200ml 사용 → 800ml
 * - 개, 팩, 병 같은 단위는 같은 단위끼리만 계산합니다.
 *   예) 달걀 10개 중 2개 사용 → 8개
 */

const UNIT_GROUPS = {
  g: { group: 'weight', toBase: 1 },
  kg: { group: 'weight', toBase: 1000 },
  ml: { group: 'volume', toBase: 1 },
  L: { group: 'volume', toBase: 1000 }
};

// 결과가 1보다 작아지면 바꿀 작은 단위
const SMALL_UNIT = { weight: 'g', volume: 'ml' };

/** 소수점 둘째 자리까지 반올림 (0.1+0.2 같은 오차 제거) */
export function roundQty(n) {
  return Math.round(Number(n) * 100) / 100;
}

/** 이 단위와 함께 계산할 수 있는 단위 목록 */
export function compatibleUnits(unit) {
  const info = UNIT_GROUPS[unit];
  if (!info) return [unit];
  return Object.keys(UNIT_GROUPS).filter(u => UNIT_GROUPS[u].group === info.group);
}

export function canConvert(fromUnit, toUnit) {
  if (fromUnit === toUnit) return true;
  const a = UNIT_GROUPS[fromUnit];
  const b = UNIT_GROUPS[toUnit];
  return !!(a && b && a.group === b.group);
}

/** 단위 바꾸기. 바꿀 수 없으면 null */
export function convertQty(amount, fromUnit, toUnit) {
  if (fromUnit === toUnit) return Number(amount);
  if (!canConvert(fromUnit, toUnit)) return null;
  return (Number(amount) * UNIT_GROUPS[fromUnit].toBase) / UNIT_GROUPS[toUnit].toBase;
}

/**
 * 보관량에서 사용량을 뺍니다.
 * @returns {{quantity: number, unit: string} | null} 남은 양 (단위가 맞지 않으면 null)
 */
export function subtractQty(current, currentUnit, used, usedUnit) {
  const usedInCurrent = convertQty(used, usedUnit, currentUnit);
  if (usedInCurrent === null) return null;
  const remain = Math.max(0, Number(current) - usedInCurrent);
  return normalizeDisplay(remain, currentUnit);
}

/** 두 양을 더합니다. (중복 식재료 합치기용) 단위가 맞지 않으면 null */
export function addQty(current, currentUnit, added, addedUnit) {
  const addedInCurrent = convertQty(added, addedUnit, currentUnit);
  if (addedInCurrent === null) return null;
  return normalizeDisplay(Number(current) + addedInCurrent, currentUnit);
}

/** 0.8L → 800ml 처럼 보기 좋은 단위로 정리 */
export function normalizeDisplay(quantity, unit) {
  const info = UNIT_GROUPS[unit];
  if (info && quantity > 0 && quantity < 1 && info.toBase > 1) {
    const small = SMALL_UNIT[info.group];
    return { quantity: roundQty(convertQty(quantity, unit, small)), unit: small };
  }
  return { quantity: roundQty(quantity), unit };
}

/** 사용량 입력의 기본 단계 (g/ml는 100씩, 나머지는 1씩) */
export function defaultStep(unit) {
  return unit === 'g' || unit === 'ml' ? 100 : unit === 'kg' || unit === 'L' ? 0.1 : 1;
}

const AMOUNT_UNITS = { g: 'g', kg: 'kg', ml: 'ml', l: 'L', 리터: 'L', 개: '개', 개입: '개', 입: '개', 알: '개', 팩: '팩', 병: '병', 캔: '캔', 봉: '봉', 봉지: '봉' };

/** "200ml", "1.5 L", "2개", "400 g" → { quantity, unit }. 숫자+단위를 못 찾으면 null ("약간", "1큰술" 등) */
export function parseAmount(text) {
  const m = String(text || '').match(/(\d+(?:\.\d+)?)\s*(kg|g|ml|l|리터|개입|개|입|알|팩|병|캔|봉지|봉)(?![a-z가-힣])/i);
  if (!m) return null;
  const unit = AMOUNT_UNITS[m[2].toLowerCase()] || AMOUNT_UNITS[m[2]];
  return unit ? { quantity: Number(m[1]), unit } : null;
}
