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

// ---------------------------------------------------------------------------
// 사실상 같은 레시피 찾기
// "계란우유찜" / "계란물 우유찜" / "계란 우유찜"처럼 이름 글자만 조금 다른 같은 요리를 하나로 봅니다.
// 기준: 이름에 들어 있는 내 재료(주재료)가 같고, 요리 종류(찜·국·볶음밥 등 끝말)가 같으면 같은 요리.
// ---------------------------------------------------------------------------

// 같은 재료를 다르게 부르는 말
const NAME_ALIASES = [['달걀', '계란'], ['에그', '계란']];

// 요리 종류 끝말 (긴 것부터 맞춰 봄: 볶음밥이 볶음보다 먼저)
const DISH_TYPES = [
  '김치찌개', '된장찌개', '비빔국수', '비빔밥', '비빔면', '볶음밥', '볶음면', '볶음우동', '덮밥', '김밥', '주먹밥',
  '찌개', '전골', '국수', '우동', '라면', '파스타', '리조또', '그라탱', '그라탕', '스튜', '수프', '스프', '카레',
  '샐러드', '샌드위치', '토스트', '오믈렛', '스크램블', '프리타타', '팬케이크', '부침개', '아포가토', '푸딩', '스무디', '라떼',
  '볶음', '무침', '조림', '구이', '튀김', '말이', '찜', '탕', '국', '죽', '전', '밥', '면'
];

function applyAliases(text) {
  let t = text;
  NAME_ALIASES.forEach(([from, to]) => { t = t.split(from).join(to); });
  return t;
}

/**
 * 레시피 이름으로 "같은 요리" 판단용 키를 만듭니다.
 * @param {string} title 레시피 이름
 * @param {string[]} ingredientNames 냉장고 재료 이름들
 * @returns {string} 주재료와 요리 종류를 알아낼 수 있으면 "요리종류|재료1,재료2", 아니면 '' (이름 비교만 사용)
 */
export function sameDishKey(title, ingredientNames = []) {
  const t = applyAliases(compact(title));
  if (!t) return '';
  const names = [...new Set(ingredientNames.map(n => applyAliases(compact(n))).filter(n => n.length >= 2))]
    .sort((a, b) => b.length - a.length);
  const found = [];
  let rest = t;
  names.forEach(n => {
    if (rest.includes(n)) { found.push(n); rest = rest.split(n).join(' '); }
  });
  if (found.length === 0) return '';
  const dish = DISH_TYPES.find(d => t.endsWith(d));
  if (!dish) return '';
  return `${dish}|${found.sort().join(',')}`;
}
