/**
 * 계정 동기화 연결 (냉장고ON)
 *
 * 동작 방식
 * - 로그인하지 않았을 때: 지금처럼 이 기기(localStorage)에만 저장
 * - 로그인했을 때: localStorage가 "계정 데이터의 사본"이 됩니다.
 *     · 서버(Firestore)에서 바뀐 내용 → 사본과 화면에 반영 (다른 기기·가족이 바꾼 내용 포함)
 *     · 화면에서 바꾼 내용 → 바뀐 식재료만 서버에 저장
 *   그래서 알림, 냉장고별 개수 등 기존 기능은 그대로 동작합니다.
 * - 처음 로그인할 때: 이 기기의 데이터를 따로 보관해 두고(fridgeon_offline_backup),
 *   계정에 냉장고가 없으면 이 기기 데이터를 올릴지 물어봅니다.
 * - 로그아웃할 때: 계정 사본을 지우고 보관해 둔 이 기기 데이터를 되돌려 놓습니다.
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import { isFirebaseConfigured } from '../services/firebase';
import * as api from '../services/accountSync';
import { toSnapshotMap, diffItems, stableStringify } from '../utils/syncUtils';
import { disablePush } from '../services/pushClient';
import { normalizeExtras, saveExtrasLocal } from '../utils/fridgeExtras';

const MIRROR_FLAG = 'fridgeon_account_uid';          // 지금 localStorage가 어느 계정의 사본인지
const OFFLINE_BACKUP = 'fridgeon_offline_backup';    // 로그인 전 이 기기 데이터
const MIRRORED_PREFIXES = ['fridgeon_items_', 'fridgeon_recipes_', 'fridgeon_extras_'];
const MIRRORED_KEYS = ['fridgeon_users', 'fridgeon_current_user', 'fridgeon_custom_categories'];

const isMirroredKey = (k) => MIRRORED_KEYS.includes(k) || MIRRORED_PREFIXES.some(p => k.startsWith(p));

/** 새 냉장고 id (계정 간에 겹치지 않도록 무작위 포함) */
export const newFridgeId = () => `fridge_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

function collectLocalData() {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (isMirroredKey(k)) data[k] = localStorage.getItem(k);
  }
  return data;
}

function clearMirroredData() {
  Object.keys(localStorage).filter(isMirroredKey).forEach(k => localStorage.removeItem(k));
}

const isQuotaError = (e) => e && (e.name === 'QuotaExceededError' || e.code === 22 || /quota/i.test(e.message || ''));

/** 사진(data URL)은 빼고 그림으로 보이게 (백업 크기 줄이기) */
function stripPhotos(data) {
  const out = {};
  Object.entries(data).forEach(([k, v]) => {
    if (!k.startsWith('fridgeon_items_')) { out[k] = v; return; }
    try {
      const list = JSON.parse(v);
      out[k] = JSON.stringify(Array.isArray(list)
        ? list.map(i => (String(i?.imageUrl || '').startsWith('data:') ? { ...i, imageUrl: '' } : i))
        : list);
    } catch (e) {
      out[k] = v;
    }
  });
  return out;
}

/**
 * 로그인 전 이 기기 데이터를 따로 보관 (로그아웃하면 되돌려 놓음)
 * 브라우저 저장 공간(보통 5MB)이 모자라면: 사진 뺀 백업 → 저장해 둔 레시피까지 뺀 백업 → 백업 없이 진행
 * @returns {'full'|'light'|'none'}
 */
function saveOfflineBackup() {
  const full = collectLocalData();
  const noPhotos = stripPhotos(full);
  const noRecipes = Object.fromEntries(Object.entries(noPhotos).filter(([k]) => !k.startsWith('fridgeon_recipes_')));
  const attempts = [['full', full], ['light', noPhotos], ['light', noRecipes]];
  for (const [level, data] of attempts) {
    try {
      localStorage.setItem(OFFLINE_BACKUP, JSON.stringify(data));
      return level;
    } catch (e) {
      if (!isQuotaError(e)) throw e;
    }
  }
  return 'none';
}

/** 저장 공간이 모자라도 앱이 멈추지 않게 (계정 데이터는 서버와 Firebase 캐시에 있음) */
export function safeSetItem(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (e) {
    if (isQuotaError(e)) {
      console.warn('[저장 공간 부족] 이 기기 사본을 저장하지 못했어요:', key);
      return false;
    }
    throw e;
  }
}

function restoreOfflineBackup() {
  clearMirroredData();
  try {
    const backup = JSON.parse(localStorage.getItem(OFFLINE_BACKUP) || '{}');
    Object.entries(backup).forEach(([k, v]) => localStorage.setItem(k, v));
  } catch (e) {
    // 보관 데이터가 깨져 있으면 빈 상태로 시작
  }
  localStorage.removeItem(OFFLINE_BACKUP);
}

/** 계정에 올릴 이 기기 데이터 (냉장고 id는 계정끼리 겹치지 않게 새로 만듦) */
function readOfflineDataForUpload() {
  let raw;
  try {
    raw = JSON.parse(localStorage.getItem(OFFLINE_BACKUP) || 'null') || collectLocalData();
  } catch (e) {
    raw = collectLocalData();
  }
  const parse = (k, fallback) => {
    try { return JSON.parse(raw[k] ?? 'null') ?? fallback; } catch (e) { return fallback; }
  };
  const oldFridges = parse('fridgeon_users', []);
  const idMap = {};
  const fridges = oldFridges.map(f => {
    idMap[f.id] = newFridgeId();
    return { id: idMap[f.id], name: f.name || '냉장고' };
  });
  const itemsByFridge = {};
  oldFridges.forEach(f => { itemsByFridge[idMap[f.id]] = parse(`fridgeon_items_${f.id}`, []); });
  const oldDefault = (oldFridges.find(f => f.isDefault) || oldFridges[0])?.id;
  const totalItems = Object.values(itemsByFridge).reduce((n, list) => n + (Array.isArray(list) ? list.length : 0), 0);
  return {
    fridges,
    itemsByFridge,
    defaultFridgeId: idMap[oldDefault] || fridges[0]?.id,
    customCategories: parse('fridgeon_custom_categories', []),
    totalItems
  };
}

/**
 * @param ctx 앱 상태와 바꾸는 함수들 (AppContext에서 전달)
 */
export function useAccountSync(ctx) {
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;

  const [account, setAccount] = useState({
    status: isFirebaseConfigured ? 'loading' : 'unconfigured', // unconfigured | loading | signedOut | syncing | signedIn
    user: null,
    profile: null,
    error: ''
  });
  const [itemsVersion, setItemsVersion] = useState(0); // 다른 냉장고 사본이 바뀐 횟수 (개수 다시 세기용)

  const uidRef = useRef(null);
  const profileRef = useRef(null);
  const fridgesRef = useRef([]);
  const lastSynced = useRef({}); // fridgeId → Map(itemId → 내용)
  const unsubs = useRef({ user: null, fridges: null, items: {} });
  const pendingNickname = useRef('');
  const remoteRef = useRef(null); // 로그인 중일 때만 서버 쓰기 함수들
  const pendingSwitch = useRef(null); // 초대 코드로 들어간 냉장고 (목록에 나타나면 그 냉장고로 전환)

  // label: 어떤 작업에서 막혔는지 (예: '식재료 저장') — 원인 찾기용으로 메시지 앞에 붙임
  const reportError = useCallback((err, label = '') => {
    console.error('[동기화]', label, err);
    const msg = `${label ? `[${label}] ` : ''}${api.friendlyError(err)}`;
    setAccount(a => ({ ...a, error: msg }));
    ctxRef.current.setToastMessage(`동기화 오류: ${msg}`);
    setTimeout(() => ctxRef.current.setToastMessage(null), 5000);
  }, []);

  const stopListeners = useCallback(() => {
    const u = unsubs.current;
    u.user?.();
    u.fridges?.();
    Object.values(u.items).forEach(fn => fn?.());
    unsubs.current = { user: null, fridges: null, items: {} };
    lastSynced.current = {};
    remoteRef.current = null;
  }, []);

  // 서버의 냉장고 목록 + 내 기본 냉장고 → 앱의 냉장고 목록(users)
  const publishFridgeList = useCallback(() => {
    const defaultId = profileRef.current?.defaultFridgeId;
    const list = fridgesRef.current
      .slice()
      .sort((a, b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0))
      .map(f => ({
        id: f.id,
        name: f.name,
        isDefault: f.id === defaultId,
        ownerUid: f.ownerUid,
        isOwner: f.ownerUid === uidRef.current,
        memberCount: (f.members || []).length
      }));
    const c = ctxRef.current;
    if (stableStringify(list) !== stableStringify(c.users)) c.setUsers(list);
    if (pendingSwitch.current && list.some(f => f.id === pendingSwitch.current)) {
      c.setCurrentUser(pendingSwitch.current);
      pendingSwitch.current = null;
    } else if (list.length && !pendingSwitch.current && !list.some(f => f.id === c.currentUser)) {
      c.setCurrentUser((list.find(f => f.isDefault) || list[0]).id);
    }
  }, []);

  const handleItems = useCallback((fridgeId, items) => {
    safeSetItem(`fridgeon_items_${fridgeId}`, JSON.stringify(items));
    lastSynced.current[fridgeId] = toSnapshotMap(items);
    const c = ctxRef.current;
    if (fridgeId === c.currentUser) {
      c.ingredientsFidRef.current = fridgeId;
      if (stableStringify(items) !== stableStringify(c.ingredients)) c.setIngredients(items);
    }
    setItemsVersion(v => v + 1);
  }, []);

  const startListeners = useCallback(async (uid) => {
    stopListeners();
    unsubs.current.user = await api.subscribeUserDoc(uid, (profile) => {
      profileRef.current = profile;
      setAccount(a => ({ ...a, profile }));
      const remoteCats = Array.isArray(profile?.customCategories) ? profile.customCategories : [];
      if (stableStringify(remoteCats) !== stableStringify(ctxRef.current.customCategories)) {
        ctxRef.current.setCustomCategories(remoteCats);
      }
      publishFridgeList();
    });

    unsubs.current.fridges = await api.subscribeFridges(uid, async (fridges) => {
      fridgesRef.current = fridges;
      publishFridgeList();

      // 장보기 목록·다 먹음/버림 기록 (냉장고 문서에 함께 저장됨) → 이 기기 사본과 화면에 반영
      fridges.forEach(f => {
        const remote = normalizeExtras({ shopping: f.shopping, log: f.log, frequent: f.frequent });
        saveExtrasLocal(f.id, remote);
        const c = ctxRef.current;
        if (f.id === c.currentUser && stableStringify(remote) !== stableStringify(c.extras)) c.setExtras(remote);
      });

      // 냉장고마다 식재료 구독 (새로 생긴 것은 구독 시작, 없어진 것은 정리)
      const ids = new Set(fridges.map(f => f.id));
      for (const f of fridges) {
        if (!unsubs.current.items[f.id]) {
          unsubs.current.items[f.id] = () => {}; // 구독 준비 중 표시 (같은 냉장고를 두 번 구독하지 않도록)
          const unsub = await api.subscribeItems(f.id, items => handleItems(f.id, items), (e) => reportError(e, '식재료 받기'));
          if (unsubs.current.items[f.id]) unsubs.current.items[f.id] = unsub;
          else unsub();
        }
      }
      Object.keys(unsubs.current.items).forEach(id => {
        if (!ids.has(id)) {
          unsubs.current.items[id]?.();
          delete unsubs.current.items[id];
          delete lastSynced.current[id];
          localStorage.removeItem(`fridgeon_items_${id}`);
          localStorage.removeItem(`fridgeon_recipes_${id}`);
        }
      });
      setAccount(a => (a.status === 'signedIn' ? a : { ...a, status: 'signedIn' }));
    }, (e) => reportError(e, '냉장고 목록 받기'));

    remoteRef.current = {
      createFridge: (f) => api.createFridge(uid, f).catch((e) => reportError(e, '냉장고 만들기')),
      renameFridge: (id, name) => api.renameFridgeRemote(id, name).catch((e) => reportError(e, '냉장고 이름 바꾸기')),
      removeFridge: (id) => api.removeFridgeRemote(id, uid).catch((e) => reportError(e, '냉장고 삭제·나가기')),
      setDefaultFridge: (id) => api.updateUserDoc(uid, { defaultFridgeId: id }).catch((e) => reportError(e, '기본 냉장고 저장')),
      reassignCategory: (fridgeIds, from, to) => api.reassignCategoryRemote(fridgeIds, from, to).catch((e) => reportError(e, '카테고리 옮기기')),
      updateExtras: (fridgeId, extras) => api.updateFridgeExtras(fridgeId, extras).catch((e) => reportError(e, '장보기·기록 저장'))
    };
  }, [stopListeners, publishFridgeList, handleItems, reportError]);

  // 처음 로그인한 기기라면: 이 기기 데이터 보관 → (계정이 비어 있으면) 올릴지 묻기
  const prepareAccount = useCallback(async (user) => {
    const mirroredUid = localStorage.getItem(MIRROR_FLAG);
    if (mirroredUid === user.uid) return;

    if (!mirroredUid && !localStorage.getItem(OFFLINE_BACKUP)) {
      const level = saveOfflineBackup();
      if (level !== 'full') {
        ctxRef.current.setToastMessage(level === 'light'
          ? '브라우저 저장 공간이 부족해 이 기기 데이터를 사진 없이 보관했어요. (로그아웃하면 그림으로 보여요)'
          : '브라우저 저장 공간이 부족해 로그인 전 데이터를 따로 보관하지 못했어요. 계정에 올린 데이터는 그대로예요.');
        setTimeout(() => ctxRef.current.setToastMessage(null), 6000);
      }
    }
    await api.ensureUserDoc(user, pendingNickname.current);
    pendingNickname.current = '';

    if ((await api.countMyFridges(user.uid)) === 0) {
      const local = readOfflineDataForUpload();
      const ask = local.fridges.length > 0 && local.totalItems > 0 &&
        window.confirm(`이 기기에 있는 냉장고 ${local.fridges.length}개와 식재료 ${local.totalItems}가지를 계정에 올릴까요?\n\n· 확인: 지금 데이터를 그대로 계정에 저장 (다른 기기에서도 보임)\n· 취소: 빈 냉장고로 시작 (이 기기 데이터는 로그아웃하면 다시 보여요)`);
      if (ask) {
        ctxRef.current.setToastMessage('이 기기의 데이터를 계정에 올리는 중...');
        await api.uploadLocalData(user.uid, local);
      } else {
        const id = newFridgeId();
        await api.createFridge(user.uid, { id, name: '우리집 냉장고' });
        await api.updateUserDoc(user.uid, { defaultFridgeId: id });
      }
    }
    clearMirroredData();
    localStorage.setItem(MIRROR_FLAG, user.uid);
  }, []);

  // 로그인 상태 지켜보기
  useEffect(() => {
    if (!isFirebaseConfigured) return undefined;
    let unsubscribeAuth = null;
    let cancelled = false;

    api.watchAuth(async (user) => {
      if (cancelled) return;
      if (user) {
        uidRef.current = user.uid;
        setAccount(a => ({ ...a, status: 'syncing', user: { uid: user.uid, email: user.email, displayName: user.displayName }, error: '' }));
        try {
          await prepareAccount(user);
        } catch (err) {
          // 처음 로그인 준비(이 기기 데이터 보관)가 끝나지 않았으면 이 기기 데이터를 덮어쓰지 않도록 연결하지 않음
          reportError(err, '로그인 준비');
          setAccount(a => ({ ...a, status: 'signedIn' }));
          return;
        }
        try {
          await startListeners(user.uid);
        } catch (err) {
          reportError(err, '계정 연결');
          setAccount(a => ({ ...a, status: 'signedIn' }));
        }
      } else {
        uidRef.current = null;
        stopListeners();
        if (localStorage.getItem(MIRROR_FLAG)) {
          // 로그아웃: 계정 사본을 지우고 이 기기 데이터로 돌아가기
          localStorage.removeItem(MIRROR_FLAG);
          restoreOfflineBackup();
          window.location.reload();
          return;
        }
        setAccount({ status: 'signedOut', user: null, profile: null, error: '' });
      }
    }).then(fn => { unsubscribeAuth = fn; }).catch(err => {
      reportError(err, '로그인 확인');
      setAccount(a => ({ ...a, status: 'signedOut' }));
    });

    return () => {
      cancelled = true;
      unsubscribeAuth?.();
      stopListeners();
    };
  }, [prepareAccount, startListeners, stopListeners, reportError]);

  // 화면에서 바뀐 식재료 → 서버 (바뀐 것만)
  useEffect(() => {
    if (!remoteRef.current) return;
    const fid = ctx.ingredientsFidRef.current;
    const prev = lastSynced.current[fid];
    if (!fid || !prev) return; // 아직 서버 목록을 받기 전이면 쓰지 않음 (잘못 덮어쓰기 방지)
    const { upserts, deletes } = diffItems(prev, ctx.ingredients);
    if (!upserts.length && !deletes.length) return;
    lastSynced.current[fid] = toSnapshotMap(ctx.ingredients);
    api.writeItemsDiff(fid, upserts, deletes).catch((e) => reportError(e, '식재료 저장'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.ingredients]);

  // 내가 만든 카테고리 → 서버
  useEffect(() => {
    const uid = uidRef.current;
    if (!remoteRef.current || !uid || !profileRef.current) return;
    const remote = profileRef.current.customCategories || [];
    if (stableStringify(remote) === stableStringify(ctx.customCategories)) return;
    profileRef.current = { ...profileRef.current, customCategories: ctx.customCategories };
    api.updateUserDoc(uid, { customCategories: ctx.customCategories }).catch((e) => reportError(e, '카테고리 저장'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.customCategories]);

  // ---------- 화면에서 쓰는 계정 기능 ----------
  const actions = {
    signInWithGoogle: () => api.signInWithGoogle(),
    signInWithEmail: (email, pw) => api.signInWithEmail(email, pw),
    signUpWithEmail: (email, pw, nickname) => {
      pendingNickname.current = String(nickname || '').trim();
      return api.signUpWithEmail(email, pw);
    },
    sendPasswordReset: (email) => api.sendPasswordReset(email),
    signOut: async () => {
      // 로그아웃한 기기로 계정 알림이 계속 가지 않도록 이 기기의 푸시를 먼저 끔
      if (uidRef.current) await disablePush(uidRef.current).catch(() => {});
      return api.signOutUser();
    },
    updateNickname: async (nickname) => {
      const n = String(nickname || '').trim();
      if (!n) throw new Error('닉네임을 입력해 주세요.');
      if (n.length > 20) throw new Error('닉네임은 20자까지 쓸 수 있어요.');
      await api.updateUserDoc(uidRef.current, { nickname: n });
    },
    createInvite: (fridgeId, fridgeName) => api.createInvite(fridgeId, fridgeName, uidRef.current),
    joinWithInvite: async (code) => {
      const result = await api.joinWithInvite(uidRef.current, code);
      pendingSwitch.current = result.fridgeId;
      publishFridgeList();
      return result;
    },
    friendlyError: api.friendlyError
  };

  return { account, accountActions: actions, remoteRef, itemsVersion };
}
