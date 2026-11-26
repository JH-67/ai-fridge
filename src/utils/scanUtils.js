/**
 * AI 사진 인식 결과 정리 도구 (냉장고ON)
 *
 * AI가 돌려준 값은 형식이 제각각일 수 있어서(예: "2026.11.30", "채소", "3개"),
 * 앱에서 쓰는 형식으로 맞춰 줍니다.
 * 사진에서 소비기한을 읽지 못하면 식재료 종류별 "보통 보관 기간"으로 날짜를 추정하고
 * expiryEstimated: true 로 표시합니다. (사용자가 확인 후 수정 가능)
 */
import { CATEGORIES, STORAGE_TYPES, UNITS } from '../data/constants';

// 종류별 냉장 보관 시 대략적인 기본 일수 (추정값, 사용자가 수정할 수 있음)
const DEFAULT_DAYS_BY_CATEGORY = {
  '채소류': 5,
  '과일류': 7,
  '육류/계란': 3,
  '수산물': 2,
  '유제품': 7,
  '가공식품': 14,
  '곡류/잡곡': 90,
  '양념/소스': 90,
  '기타': 7
};
const EGG_DAYS = 21;
const FROZEN_DAYS = 30;

// AI가 짧게 쓰거나 다르게 쓴 카테고리 이름 → 앱 카테고리
const CATEGORY_ALIASES = [
  ['채소', '채소류'], ['야채', '채소류'], ['버섯', '채소류'],
  ['과일', '과일류'],
  ['육류', '육류/계란'], ['고기', '육류/계란'], ['계란', '육류/계란'], ['달걀', '육류/계란'], ['정육', '육류/계란'],
  ['수산', '수산물'], ['해산물', '수산물'], ['생선', '수산물'],
  ['유제품', '유제품'], ['우유', '유제품'], ['치즈', '유제품'],
  ['가공', '가공식품'], ['즉석', '가공식품'], ['음료', '가공식품'],
  ['곡류', '곡류/잡곡'], ['곡물', '곡류/잡곡'], ['잡곡', '곡류/잡곡'], ['쌀', '곡류/잡곡'],
  ['양념', '양념/소스'], ['소스', '양념/소스'], ['조미료', '양념/소스']
];

const STORAGE_ALIASES = [
  ['냉동', '냉동실'], ['냉장', '냉장실'], ['신선', '신선실'], ['야채실', '신선실'], ['실온', '실온보관'], ['상온', '실온보관']
];

const UNIT_ALIASES = {
  '리터': 'L', 'l': 'L', '밀리리터': 'ml', 'mL': 'ml', '그램': 'g', '킬로그램': 'kg', 'kg': 'kg',
  '봉지': '봉', '통': '개', '알': '개', '마리': '개', '줄기': '개', '포기': '개', '모': '개', '장': '개', '덩이': '개', '송이': '개'
};

/** 기기(한국) 시간 기준 "YYYY-MM-DD" */
export function localDateStr(date) {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${mm}-${dd}`;
}

function addDays(days) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return localDateStr(d);
}

/** "2026.11.30", "2026/11/30", "2026-1-5" → "2026-11-30" (실제 있는 날짜만). 아니면 "" */
export function normalizeDate(value) {
  if (!value || typeof value !== 'string') return '';
  const m = value.trim().match(/^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/);
  if (!m) return '';
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return '';
  if (y < 2000 || y > 2100) return '';
  return localDateStr(date);
}

function pickFromList(value, list, aliases, fallback) {
  const v = String(value || '').trim();
  if (list.includes(v)) return v;
  const hit = aliases.find(([key]) => v.includes(key));
  return hit ? hit[1] : fallback;
}

export function normalizeCategory(value) {
  const list = CATEGORIES.filter(c => c !== '전체');
  return pickFromList(value, list, CATEGORY_ALIASES, '기타');
}

export function normalizeStorage(value) {
  return pickFromList(value, STORAGE_TYPES, STORAGE_ALIASES, '냉장실');
}

export function normalizeUnit(value) {
  const v = String(value || '').trim();
  if (UNITS.includes(v)) return v;
  if (UNIT_ALIASES[v]) return UNIT_ALIASES[v];
  const lower = v.toLowerCase();
  const hit = UNITS.find(u => u.toLowerCase() === lower);
  return hit || '개';
}

export function normalizeQuantity(value) {
  const n = typeof value === 'number' ? value : parseFloat(String(value || '').replace(/[^\d.]/g, ''));
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.round(n * 10) / 10;
}

/** 사진에서 기한을 못 읽었을 때 쓸 추정 소비기한 */
export function estimateExpiryDate(name, category, storage) {
  if (storage === '냉동실') return addDays(FROZEN_DAYS);
  if (/계란|달걀/.test(name || '')) return addDays(EGG_DAYS);
  return addDays(DEFAULT_DAYS_BY_CATEGORY[category] ?? 7);
}

/**
 * AI 결과 1개를 앱에서 쓰는 식재료 형태로 정리합니다.
 */
export function normalizeScannedItem(raw, thumbnail) {
  const name = String(raw?.name || '').trim() || '이름 확인 필요';
  const category = normalizeCategory(raw?.category);
  const storage = normalizeStorage(raw?.storage);
  const readDate = normalizeDate(raw?.expiryDate);
  const confidence = Math.min(100, Math.max(1, Math.round(Number(raw?.confidence) || 70)));

  return {
    name,
    category,
    storage,
    quantity: normalizeQuantity(raw?.quantity),
    unit: normalizeUnit(raw?.unit),
    expiryDate: readDate || estimateExpiryDate(name, category, storage),
    expiryEstimated: !readDate,
    confidence,
    memo: String(raw?.memo || '').trim() || 'Gemini AI 자동 인식',
    imageUrl: thumbnail || '',
    selected: true
  };
}
