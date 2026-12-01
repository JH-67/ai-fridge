/**
 * 계정·동기화 기능 (Firebase Authentication + Cloud Firestore)
 *
 * 데이터 구조
 *   users/{uid}                     닉네임, 이메일, 기본 냉장고, 내가 만든 카테고리
 *   fridges/{fridgeId}              이름, ownerUid(만든 사람), members(함께 쓰는 사람 uid 목록)
 *   fridges/{fridgeId}/items/{id}   식재료 (앱의 식재료 모양 그대로)
 *   invites/{code}                  냉장고 초대 코드 (7일 유효)
 *
 * 보안: firestore.rules 에서 "members에 들어 있는 사람만" 냉장고와 식재료를 읽고 쓸 수 있게 막습니다.
 */
import { getFirebase } from './firebase';
import { cleanForFirestore, makeInviteCode } from '../utils/syncUtils';

const BATCH_LIMIT = 400; // Firestore 한 번에 최대 500개 쓰기 → 여유 있게

const AUTH_ERRORS = {
  'auth/invalid-email': '이메일 형식이 올바르지 않아요.',
  'auth/missing-password': '비밀번호를 입력해 주세요.',
  'auth/weak-password': '비밀번호는 6자 이상이어야 해요.',
  'auth/email-already-in-use': '이미 가입된 이메일이에요. 로그인해 주세요.',
  'auth/invalid-credential': '이메일 또는 비밀번호가 맞지 않아요.',
  'auth/wrong-password': '이메일 또는 비밀번호가 맞지 않아요.',
  'auth/user-not-found': '가입되지 않은 이메일이에요.',
  'auth/too-many-requests': '시도가 너무 많아요. 잠시 후 다시 시도해 주세요.',
  'auth/network-request-failed': '인터넷 연결을 확인해 주세요.',
  'auth/popup-closed-by-user': '로그인 창이 닫혔어요. 다시 시도해 주세요.',
  'auth/cancelled-popup-request': '로그인 창이 닫혔어요. 다시 시도해 주세요.',
  'auth/popup-blocked': '브라우저가 로그인 창을 막았어요. 팝업을 허용하거나 이메일로 로그인해 주세요.',
  'auth/operation-not-supported-in-this-environment': '이 환경(홈 화면 앱 등)에서는 구글 로그인 창을 열 수 없어요. 브라우저에서 로그인하거나 이메일로 로그인해 주세요.',
  'auth/unauthorized-domain': '이 사이트 주소가 Firebase에 등록되지 않았어요. Firebase 콘솔 > Authentication > 설정 > 승인된 도메인에 주소를 추가해 주세요.',
  'auth/operation-not-allowed': 'Firebase 콘솔에서 이 로그인 방식이 꺼져 있어요. Authentication > 로그인 방법에서 켜 주세요.',
  'permission-denied': '권한이 없어요. Firestore 보안 규칙이 올바르게 게시되었는지 확인해 주세요.'
};

export function friendlyError(err) {
  const code = String(err?.code || '');
  if (AUTH_ERRORS[code]) return AUTH_ERRORS[code];
  if (code.includes('api-key-not-valid') || code === 'auth/invalid-api-key') {
    return 'Firebase 설정값(API 키)이 올바르지 않아요. FIREBASE_SETUP.md 5단계의 값을 다시 확인해 주세요.';
  }
  if (code === 'auth/configuration-not-found') {
    return 'Firebase에서 로그인 기능이 아직 켜지지 않았어요. FIREBASE_SETUP.md 3단계를 확인해 주세요.';
  }
  return err?.message || '알 수 없는 오류가 발생했어요.';
}

async function runInBatches(db, fsMod, ops) {
  for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
    const batch = fsMod.writeBatch(db);
    ops.slice(i, i + BATCH_LIMIT).forEach(op => op(batch));
    await batch.commit();
  }
}

// ---------------- 로그인 ----------------

export async function watchAuth(callback) {
  const { auth, authMod } = await getFirebase();
  return authMod.onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle() {
  const { auth, authMod } = await getFirebase();
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  await authMod.signInWithPopup(auth, provider);
}

export async function signUpWithEmail(email, password) {
  const { auth, authMod } = await getFirebase();
  await authMod.createUserWithEmailAndPassword(auth, email.trim(), password);
}

export async function signInWithEmail(email, password) {
  const { auth, authMod } = await getFirebase();
  await authMod.signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function sendPasswordReset(email) {
  const { auth, authMod } = await getFirebase();
  await authMod.sendPasswordResetEmail(auth, email.trim());
}

export async function signOutUser() {
  const { auth, authMod } = await getFirebase();
  await authMod.signOut(auth);
}

// ---------------- 사용자 정보 ----------------

/** users/{uid} 문서가 없으면 만들고, 내용을 돌려줍니다. */
export async function ensureUserDoc(user, nickname = '') {
  const { db, fsMod } = await getFirebase();
  const ref = fsMod.doc(db, 'users', user.uid);
  const snap = await fsMod.getDoc(ref);
  if (snap.exists()) return snap.data();
  const data = {
    nickname: nickname || user.displayName || (user.email ? user.email.split('@')[0] : '사용자'),
    email: user.email || '',
    defaultFridgeId: null,
    customCategories: [],
    createdAt: fsMod.serverTimestamp()
  };
  await fsMod.setDoc(ref, data);
  return data;
}

export async function updateUserDoc(uid, fields) {
  const { db, fsMod } = await getFirebase();
  await fsMod.setDoc(fsMod.doc(db, 'users', uid), cleanForFirestore(fields), { merge: true });
}

export async function subscribeUserDoc(uid, callback) {
  const { db, fsMod } = await getFirebase();
  return fsMod.onSnapshot(fsMod.doc(db, 'users', uid), snap => callback(snap.exists() ? snap.data() : null));
}

// ---------------- 냉장고 ----------------

export async function subscribeFridges(uid, callback, onError) {
  const { db, fsMod } = await getFirebase();
  const q = fsMod.query(fsMod.collection(db, 'fridges'), fsMod.where('members', 'array-contains', uid));
  return fsMod.onSnapshot(q, snap => {
    callback(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  }, onError);
}

export async function countMyFridges(uid) {
  const { db, fsMod } = await getFirebase();
  const q = fsMod.query(fsMod.collection(db, 'fridges'), fsMod.where('members', 'array-contains', uid));
  const snap = await fsMod.getDocs(q);
  return snap.size;
}

export async function createFridge(uid, fridge) {
  const { db, fsMod } = await getFirebase();
  await fsMod.setDoc(fsMod.doc(db, 'fridges', fridge.id), {
    name: fridge.name,
    ownerUid: uid,
    members: [uid],
    createdAt: fsMod.serverTimestamp()
  });
}

export async function renameFridgeRemote(fridgeId, name) {
  const { db, fsMod } = await getFirebase();
  await fsMod.updateDoc(fsMod.doc(db, 'fridges', fridgeId), { name });
}

/**
 * 장보기 목록·다 먹음/버림 기록 저장 (냉장고 문서의 shopping·log 필드)
 * 보안 규칙상 멤버는 만든 사람·멤버 목록만 그대로 두면 다른 필드를 고칠 수 있어서 규칙을 바꿀 필요가 없어요.
 */
export async function updateFridgeExtras(fridgeId, extras) {
  const { db, fsMod } = await getFirebase();
  await fsMod.updateDoc(fsMod.doc(db, 'fridges', fridgeId), {
    shopping: extras.shopping || [],
    log: extras.log || [],
    frequent: extras.frequent || []
  });
}

/** 만든 사람이면 냉장고와 식재료를 모두 삭제, 함께 쓰는 사람이면 나만 빠지기 */
export async function removeFridgeRemote(fridgeId, uid) {
  const { db, fsMod } = await getFirebase();
  const ref = fsMod.doc(db, 'fridges', fridgeId);
  const snap = await fsMod.getDoc(ref);
  if (!snap.exists()) return;
  if (snap.data().ownerUid !== uid) {
    await fsMod.updateDoc(ref, { members: fsMod.arrayRemove(uid) });
    return;
  }
  const items = await fsMod.getDocs(fsMod.collection(db, 'fridges', fridgeId, 'items'));
  await runInBatches(db, fsMod, items.docs.map(d => batch => batch.delete(d.ref)));
  await fsMod.deleteDoc(ref);
}

// ---------------- 식재료 ----------------

export async function subscribeItems(fridgeId, callback, onError) {
  const { db, fsMod } = await getFirebase();
  return fsMod.onSnapshot(fsMod.collection(db, 'fridges', fridgeId, 'items'), snap => {
    const items = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    items.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    callback(items);
  }, onError);
}

/** 바뀐 식재료만 서버에 쓰기 */
export async function writeItemsDiff(fridgeId, upserts, deletes) {
  if (!upserts.length && !deletes.length) return;
  const { db, fsMod } = await getFirebase();
  const col = (id) => fsMod.doc(db, 'fridges', fridgeId, 'items', id);
  await runInBatches(db, fsMod, [
    ...upserts.map(item => batch => batch.set(col(item.id), cleanForFirestore(item))),
    ...deletes.map(id => batch => batch.delete(col(id)))
  ]);
}

/** 여러 냉장고에서 카테고리 이름 바꾸기 (카테고리 수정·삭제용) */
export async function reassignCategoryRemote(fridgeIds, from, to) {
  const { db, fsMod } = await getFirebase();
  const ops = [];
  for (const fid of fridgeIds) {
    const q = fsMod.query(fsMod.collection(db, 'fridges', fid, 'items'), fsMod.where('category', '==', from));
    const snap = await fsMod.getDocs(q);
    snap.docs.forEach(d => ops.push(batch => batch.update(d.ref, { category: to })));
  }
  await runInBatches(db, fsMod, ops);
}

// ---------------- 처음 로그인: 이 기기 데이터 올리기 ----------------

/**
 * @param {string} uid
 * @param {{fridges: {id, name}[], itemsByFridge: Record<string, object[]>, defaultFridgeId, customCategories}} local
 */
export async function uploadLocalData(uid, local) {
  const { db, fsMod } = await getFirebase();
  const ops = [];
  local.fridges.forEach(f => {
    ops.push(batch => batch.set(fsMod.doc(db, 'fridges', f.id), {
      name: f.name, ownerUid: uid, members: [uid], createdAt: fsMod.serverTimestamp()
    }));
  });
  // 냉장고 문서를 먼저 만들어야 보안 규칙상 식재료를 쓸 수 있으므로 두 번에 나눠 씀
  await runInBatches(db, fsMod, ops);

  const itemOps = [];
  local.fridges.forEach(f => {
    (local.itemsByFridge[f.id] || []).forEach(item => {
      if (item && item.id) itemOps.push(batch => batch.set(fsMod.doc(db, 'fridges', f.id, 'items', item.id), cleanForFirestore(item)));
    });
  });
  await runInBatches(db, fsMod, itemOps);

  await updateUserDoc(uid, {
    defaultFridgeId: local.defaultFridgeId || local.fridges[0]?.id || null,
    customCategories: local.customCategories || []
  });
}

// ---------------- 가족 공유: 초대 코드 ----------------

export async function createInvite(fridgeId, fridgeName, uid) {
  const { db, fsMod } = await getFirebase();
  const code = makeInviteCode();
  const expiresAt = fsMod.Timestamp.fromDate(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
  await fsMod.setDoc(fsMod.doc(db, 'invites', code), { fridgeId, fridgeName, createdBy: uid, expiresAt });
  return { code, expiresAt: expiresAt.toDate() };
}

export async function joinWithInvite(uid, rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (code.length !== 6) throw new Error('초대 코드는 6자리예요.');
  const { db, fsMod } = await getFirebase();
  const inviteSnap = await fsMod.getDoc(fsMod.doc(db, 'invites', code));
  if (!inviteSnap.exists()) throw new Error('초대 코드를 찾을 수 없어요. 코드를 다시 확인해 주세요.');
  const invite = inviteSnap.data();
  if (invite.expiresAt?.toDate() < new Date()) throw new Error('기간이 지난 초대 코드예요. 새 코드를 받아 주세요.');

  // 이미 함께 쓰는 냉장고면 그대로 끝 (멤버가 아니면 읽기 권한이 없어 오류가 나는 것이 정상)
  try {
    const fridgeSnap = await fsMod.getDoc(fsMod.doc(db, 'fridges', invite.fridgeId));
    if (fridgeSnap.exists() && (fridgeSnap.data().members || []).includes(uid)) {
      return { fridgeId: invite.fridgeId, fridgeName: invite.fridgeName, alreadyMember: true };
    }
  } catch (e) {
    // 아직 멤버가 아님
  }

  await fsMod.updateDoc(fsMod.doc(db, 'fridges', invite.fridgeId), {
    members: fsMod.arrayUnion(uid),
    joinCode: code
  });
  return { fridgeId: invite.fridgeId, fridgeName: invite.fridgeName };
}
