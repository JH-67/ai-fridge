/**
 * 레시피 정리 도구 (냉장고ON)
 *
 * AI가 "이 재료는 냉장고에 있다"고 말해도 그대로 믿지 않고,
 * 실제로 선택된 냉장고의 식재료 목록과 이름을 맞춰 보고 '보유 / 부족'을 앱이 직접 판단합니다.
 */
import { parseAmount, canConvert, subtractQty } from './quantityUtils';

// 대부분의 집에 있지만, 냉장고 목록에 없으면 '확인 필요'로 따로 보여 줄 기본 양념
const PANTRY_STAPLES = [
  '소금', '후추', '설탕', '물', '식용유', '올리브유', '참기름', '들기름', '간장', '진간장', '국간장',
  '고춧가루', '고추장', '된장', '다진마늘', '마늘', '식초', '깨', '통깨', '참깨', '맛술', '미림',
  '물엿', '올리고당', '버터', '케첩', '마요네즈', '전분', '밀가루', '굴소스', '액젓', '멸치액젓'
];

const compact = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();

const isStaple = (name) => {
  const n = compact(name);
  // '물'처럼 한 글자 양념은 정확히 같을 때만 (해산물·나물이 양념으로 잡히지 않도록)
  return PANTRY_STAPLES.some(s => n === s || (s.length >= 2 && n.endsWith(s)));
};

function toText(v) {
  return typeof v === 'string' ? v.trim() : String(v?.name || v?.text || '').trim();
}

/** AI가 일부 항목을 빠뜨리거나 예전 형식(usedIngredients/missingIngredients)이어도 같은 모양으로 맞춥니다. */
export function normalizeRecipe(r) {
  let ingredients = [];
  if (Array.isArray(r?.ingredients)) {
    ingredients = r.ingredients
      .map(i => (typeof i === 'string' ? { name: i.trim(), amount: '' } : { name: toText(i), amount: String(i?.amount || '').trim() }))
      .filter(i => i.name);
  } else {
    // 예전에 저장된 레시피 (이름만 있음)
    const names = [
      ...(Array.isArray(r?.usedIngredients) ? r.usedIngredients : []),
      ...(Array.isArray(r?.missingIngredients) ? r.missingIngredients : [])
    ].map(toText).filter(Boolean);
    ingredients = names.map(name => ({ name, amount: '' }));
  }

  const steps = Array.isArray(r?.steps) ? r.steps.map(toText).filter(Boolean) : (typeof r?.steps === 'string' && r.steps.trim() ? [r.steps.trim()] : []);

  return {
    title: toText(r?.title) || '추천 레시피',
    description: toText(r?.description),
    emoji: typeof r?.emoji === 'string' && r.emoji.trim() ? Array.from(r.emoji.trim())[0] : '🍽️',
    time: toText(r?.time),
    difficulty: toText(r?.difficulty),
    category: toText(r?.category),
    servings: toText(r?.servings),
    ingredients,
    steps,
    tip: toText(r?.tip)
  };
}

/** 재료 이름 → 냉장고 식재료 (같은 이름 우선, 없으면 한쪽이 다른 쪽을 포함하는 2글자 이상 이름). 같은 식재료는 한 번만 연결 */
function matchFridgeItems(names, fridgeItems) {
  const pool = [...fridgeItems].sort((a, b) =>
    (a.expiryDate || '9999-12-31').localeCompare(b.expiryDate || '9999-12-31')
  );
  const used = new Set();
  return names.map(name => {
    const n = compact(name);
    if (!n) return null;
    const available = pool.filter(i => !used.has(i.id));
    const hit =
      available.find(i => compact(i.name) === n) ||
      available.find(i => {
        const m = compact(i.name);
        return m.length >= 2 && n.length >= 2 && (m.includes(n) || n.includes(m));
      });
    if (hit) used.add(hit.id);
    return hit || null;
  });
}

/**
 * 레시피 재료를 '냉장고에 있음 / 추가로 필요 / 기본 양념(확인 필요)'으로 나눕니다.
 */
export function analyzeRecipe(recipe, fridgeItems) {
  const matches = matchFridgeItems(recipe.ingredients.map(i => i.name), fridgeItems);
  const have = [];
  const missing = [];
  const staples = [];

  recipe.ingredients.forEach((ing, idx) => {
    const fridgeItem = matches[idx];
    if (fridgeItem) have.push({ ...ing, fridgeItem });
    else if (isStaple(ing.name)) staples.push(ing);
    else missing.push(ing);
  });

  return { have, missing, staples };
}

/**
 * '이 요리 만들기'를 눌렀을 때 냉장고에서 뺄 양을 계산합니다.
 * - 필요량을 읽을 수 있고 단위를 맞출 수 있으면 그만큼 뺌 (예: 우유 1L에서 200ml → 800ml)
 * - 읽을 수 없으면(예: "약간", "1큰술") 빼지 않고 '직접 조절'로 표시
 */
export function planDeduction(haveList) {
  return haveList.map(({ name, amount, fridgeItem }) => {
    const need = parseAmount(amount);
    if (need && canConvert(need.unit, fridgeItem.unit)) {
      const after = subtractQty(fridgeItem.quantity, fridgeItem.unit, need.quantity, need.unit);
      return { name, amount, fridgeItem, after };
    }
    return { name, amount, fridgeItem, after: null };
  });
}
