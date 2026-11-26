/**
 * 동기화 도우미 (Firebase 없이도 시험할 수 있는 순수 함수들)
 *
 * 앱은 지금처럼 화면의 식재료 목록(state)을 바꾸고,
 * 동기화 쪽에서 "마지막으로 서버와 맞춘 목록"과 비교해 바뀐 것만 서버에 씁니다.
 */

/** Firestore에 넣을 수 없는 undefined 등을 없앤 깨끗한 사본 */
export function cleanForFirestore(obj) {
  return JSON.parse(JSON.stringify(obj ?? null));
}

/** 키 순서와 상관없이 같은 내용이면 같은 문자열 (서버가 키 순서를 바꿔도 '변경 없음'으로 판단) */
export function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().filter(k => value[k] !== undefined)
      .map(k => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

/** 목록 → Map(id → 내용 문자열) */
export function toSnapshotMap(list) {
  const map = new Map();
  (list || []).forEach(item => {
    if (item && item.id) map.set(item.id, stableStringify(cleanForFirestore(item)));
  });
  return map;
}

/**
 * 마지막으로 맞춘 목록(prevMap)과 지금 목록(nextList)을 비교
 * @returns {{ upserts: object[], deletes: string[] }}
 */
export function diffItems(prevMap, nextList) {
  const nextMap = toSnapshotMap(nextList);
  const upserts = [];
  const deletes = [];
  nextMap.forEach((str, id) => {
    if (prevMap.get(id) !== str) upserts.push(JSON.parse(str));
  });
  prevMap.forEach((_, id) => {
    if (!nextMap.has(id)) deletes.push(id);
  });
  return { upserts, deletes };
}

/** 초대 코드 (헷갈리는 글자 0/O, 1/I/L 제외) */
export function makeInviteCode(length = 6) {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const values = new Uint32Array(length);
  crypto.getRandomValues(values);
  return Array.from(values, v => chars[v % chars.length]).join('');
}
