/**
 * 냉장고마다 함께 쓰는 부가 정보 (가족이 같이 봄)
 * - shopping: 장보기 목록 [{ id, name, category, done, addedBy, at }]
 * - log: 다 먹음 / 버림 기록 [{ id, name, category, type: 'eaten' | 'discarded', quantity, unit, by, at }]
 *
 * 로그인하면 냉장고 문서(fridges/{id})의 shopping·log 필드로 가족과 공유되고,
 * 로그인하지 않으면 이 기기(localStorage)에만 저장됩니다.
 */

export const LOG_LIMIT = 400;       // 기록은 최근 400개만 보관 (문서 크기 제한)
export const SHOPPING_LIMIT = 100;  // 장보기 목록 최대 개수

const keyOf = (fridgeId) => `fridgeon_extras_${fridgeId}`;

export const FREQUENT_LIMIT = 30;   // 직접 고른 '자주 사는 재료' 최대 개수

export const emptyExtras = () => ({ shopping: [], log: [], frequent: [] });

export function normalizeExtras(raw) {
  return {
    shopping: Array.isArray(raw?.shopping) ? raw.shopping.filter(s => s && s.name).slice(0, SHOPPING_LIMIT) : [],
    log: Array.isArray(raw?.log) ? raw.log.filter(l => l && l.name).slice(-LOG_LIMIT) : [],
    // 직접 고른 자주 사는 재료 [{ name, category, storage, unit }]
    frequent: Array.isArray(raw?.frequent) ? raw.frequent.filter(f => f && f.name).slice(0, FREQUENT_LIMIT) : []
  };
}

export const sameName = (a, b) => compactNameOf(a) === compactNameOf(b);
function compactNameOf(s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); }

/** 자주 사는 재료로 고정 (이미 있으면 그대로) */
export function pinFrequent(frequent, items) {
  const next = [...frequent];
  items.forEach(i => {
    if (!i?.name || next.some(f => sameName(f.name, i.name))) return;
    next.unshift({ name: String(i.name).trim(), category: i.category || '기타', storage: i.storage || '', unit: i.unit || '개' });
  });
  return next.slice(0, FREQUENT_LIMIT);
}

export function unpinFrequent(frequent, name) {
  return frequent.filter(f => !sameName(f.name, name));
}

export function loadExtras(fridgeId) {
  try {
    return normalizeExtras(JSON.parse(localStorage.getItem(keyOf(fridgeId)) || 'null'));
  } catch (e) {
    return emptyExtras();
  }
}

export function saveExtrasLocal(fridgeId, extras) {
  try {
    localStorage.setItem(keyOf(fridgeId), JSON.stringify(normalizeExtras(extras)));
  } catch (e) {
    // 저장 공간이 부족해도 화면의 목록은 그대로 사용 가능
  }
}

export function removeExtrasLocal(fridgeId) {
  localStorage.removeItem(keyOf(fridgeId));
}

export const newId = (prefix) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

const compactName = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();

/** 장보기 목록에 추가 (아직 안 산 같은 이름이 있으면 건너뜀) */
export function addToShopping(shopping, entries, by = '') {
  const pending = new Set(shopping.filter(s => !s.done).map(s => compactName(s.name)));
  const added = [];
  entries.forEach(e => {
    const name = String(e?.name || '').trim();
    if (!name || pending.has(compactName(name))) return;
    pending.add(compactName(name));
    added.push({ id: newId('shop'), name, category: e.category || '', done: false, addedBy: by, at: new Date().toISOString() });
  });
  return { list: [...added, ...shopping].slice(0, SHOPPING_LIMIT), added };
}

/** 다 먹음 / 버림 기록 만들기 */
export function makeLogEntries(items, type, by = '') {
  const at = new Date().toISOString();
  return items.map(i => ({
    id: newId('log'),
    name: i.name,
    category: i.category || '기타',
    storage: i.storage || '',
    unit: i.unit || '',
    quantity: Number(i.quantity) || 0,
    type,
    by,
    at
  }));
}

/**
 * 자주 사는 재료: 기록(다 먹음·버림)과 지금 냉장고 목록을 합쳐 많이 나온 이름 순서
 * 결과: [{ name, category, storage, unit, count }]
 */
export function frequentItems(log, ingredients, limit = 12, pinned = []) {
  const pinnedList = (pinned || []).map(p => ({ ...p, unit: p.unit || '개', category: p.category || '기타', count: Infinity, pinned: true }));
  const pinnedKeys = new Set(pinnedList.map(p => compactName(p.name)));
  const auto = autoFrequent(log, ingredients).filter(a => !pinnedKeys.has(compactName(a.name)));
  // 직접 고른 것은 모두 앞에, 그다음 기록으로 찾은 것
  return [...pinnedList, ...auto].slice(0, Math.max(limit, pinnedList.length));
}

function autoFrequent(log, ingredients) {
  const map = new Map();
  const bump = (src, weight) => {
    const key = compactName(src.name);
    if (!key) return;
    const prev = map.get(key);
    map.set(key, {
      name: prev?.name || String(src.name).trim(),
      category: src.category || prev?.category || '기타',
      storage: src.storage || prev?.storage || '',
      unit: src.unit || prev?.unit || '개',
      count: (prev?.count || 0) + weight
    });
  };
  (log || []).forEach(l => bump(l, 1));
  (ingredients || []).forEach(i => bump(i, 1));
  return [...map.values()].sort((a, b) => b.count - a.count);
}

const monthKey = (iso) => String(iso || '').slice(0, 7); // "2026-12"

/**
 * 한 달 리포트
 * @param {Array} log 기록
 * @param {string} month "YYYY-MM" (기본: 이번 달)
 */
export function monthlyReport(log, month) {
  const now = new Date();
  const m = month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [y, mm] = m.split('-').map(Number);
  const prevDate = new Date(y, mm - 2, 1);
  const prev = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

  const inMonth = (log || []).filter(l => monthKey(l.at) === m);
  const inPrev = (log || []).filter(l => monthKey(l.at) === prev);
  const count = (arr, type) => arr.filter(l => l.type === type).length;

  const eaten = count(inMonth, 'eaten');
  const discarded = count(inMonth, 'discarded');
  const total = eaten + discarded;

  const tally = (arr, keyFn) => {
    const t = new Map();
    arr.forEach(l => { const k = keyFn(l); if (k) t.set(k, (t.get(k) || 0) + 1); });
    return [...t.entries()].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n }));
  };
  const discardedList = inMonth.filter(l => l.type === 'discarded');

  return {
    month: m,
    eaten,
    discarded,
    total,
    discardRate: total ? Math.round((discarded / total) * 100) : 0,
    prevDiscarded: count(inPrev, 'discarded'),
    prevTotal: inPrev.length,
    topDiscarded: tally(discardedList, l => l.name).slice(0, 5),
    discardedByCategory: tally(discardedList, l => l.category).slice(0, 5),
    byPerson: tally(inMonth, l => l.by).slice(0, 5)
  };
}
