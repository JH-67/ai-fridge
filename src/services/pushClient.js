/**
 * 앱이 닫혀 있어도 알림 받기 (Firebase 클라우드 메시징 웹 푸시) — 앱 쪽
 *
 * 켜기: 알림 권한 → 이 기기의 푸시 주소(토큰) 받기 → users/{uid}/pushTokens/{id}에 저장
 *       (알림 설정도 함께 저장해서, 매일 9시 서버 함수가 이 기준으로 계산)
 * 끄기: 토큰 삭제 + 저장한 문서 삭제
 *
 * 필요한 환경 변수: VITE_FIREBASE_VAPID_KEY (Firebase 콘솔 > 프로젝트 설정 > 클라우드 메시징 > 웹 푸시 인증서)
 */
import { getFirebase, isFirebaseConfigured } from './firebase';

const VAPID_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY;
const LOCAL_KEY = 'fridgeon_push'; // 이 기기에서 푸시를 켠 계정과 문서 id

export const isPushConfigured = Boolean(isFirebaseConfigured && VAPID_KEY);

export function browserSupportsPush() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** 이 기기에서 이 계정으로 푸시가 켜져 있는지 */
export function getLocalPush(uid) {
  try {
    const saved = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null');
    return saved && (!uid || saved.uid === uid) ? saved : null;
  } catch (e) {
    return null;
  }
}

export function isPushOnThisDevice() {
  return Boolean(getLocalPush());
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
}

function deviceLabel() {
  const ua = navigator.userAgent || '';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : '기타';
  const browser = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /Firefox\//.test(ua) ? 'Firefox' : '';
  return `${os} ${browser}`.trim();
}

const pushSettingsOf = (s) => ({
  warningDays: s.warningDays,
  notifySoon: !!s.notifySoon,
  notifyExpired: !!s.notifyExpired
});

async function getMessagingParts() {
  const { app, db, fsMod } = await getFirebase();
  const msgMod = await import('firebase/messaging');
  if (!(await msgMod.isSupported())) {
    throw new Error('이 브라우저(환경)는 푸시 알림을 지원하지 않아요. 아이폰은 홈 화면에 추가한 앱에서 시도해 주세요.');
  }
  return { messaging: msgMod.getMessaging(app), msgMod, db, fsMod };
}

/** 이 기기에서 푸시 켜기 */
export async function enablePush(uid, settings) {
  if (!isPushConfigured) throw new Error('푸시 설정값(VITE_FIREBASE_VAPID_KEY)이 아직 없어요. FIREBASE_SETUP.md 7단계를 확인해 주세요.');
  if (!browserSupportsPush()) throw new Error('이 브라우저는 푸시 알림을 지원하지 않아요.');

  const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('알림 권한이 허용되지 않았어요. 브라우저(또는 휴대폰) 설정에서 알림을 허용해 주세요.');

  const registration = await navigator.serviceWorker.ready;
  const { messaging, msgMod, db, fsMod } = await getMessagingParts();
  const token = await msgMod.getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration });
  if (!token) throw new Error('푸시 주소를 받지 못했어요. 잠시 후 다시 시도해 주세요.');

  const id = await sha256Hex(token);
  const ref = fsMod.doc(db, 'users', uid, 'pushTokens', id);
  const existing = await fsMod.getDoc(ref);
  await fsMod.setDoc(ref, {
    token,
    settings: pushSettingsOf(settings),
    device: deviceLabel(),
    updatedAt: fsMod.serverTimestamp(),
    ...(existing.exists() ? {} : { sent: {}, createdAt: fsMod.serverTimestamp() })
  }, { merge: true });

  localStorage.setItem(LOCAL_KEY, JSON.stringify({ uid, id }));
  return { id };
}

/** 이 기기에서 푸시 끄기 (로그아웃할 때도 호출) */
export async function disablePush(uid) {
  const local = getLocalPush(uid);
  localStorage.removeItem(LOCAL_KEY);
  if (!local) return;
  const { db, fsMod } = await getFirebase();
  // 서버 문서를 먼저 지워서, 토큰 삭제가 실패해도 더 이상 보내지 않게 함
  await fsMod.deleteDoc(fsMod.doc(db, 'users', local.uid, 'pushTokens', local.id)).catch(() => {});
  try {
    const { messaging, msgMod } = await getMessagingParts();
    await msgMod.deleteToken(messaging);
  } catch (e) {
    // 지원하지 않는 환경이면 토큰도 없으므로 무시
  }
}

/** 알림 설정(임박 기준 등)이 바뀌면 서버에도 반영 */
export async function updatePushSettings(uid, settings) {
  const local = getLocalPush(uid);
  if (!local) return;
  const { db, fsMod } = await getFirebase();
  await fsMod.setDoc(fsMod.doc(db, 'users', uid, 'pushTokens', local.id), {
    settings: pushSettingsOf(settings),
    updatedAt: fsMod.serverTimestamp()
  }, { merge: true });
}

/**
 * 서버에서 푸시 보내 보기
 * @param {'test'|'check'} mode test: 시험 푸시 / check: 매일 9시와 같은 계산으로 지금 보내기
 */
export async function requestServerPush(mode = 'test') {
  const { auth } = await getFirebase();
  if (!auth.currentUser) throw new Error('로그인이 필요해요.');
  const idToken = await auth.currentUser.getIdToken();
  let res;
  try {
    res = await fetch('/.netlify/functions/push-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ mode })
    });
  } catch (e) {
    throw new Error('서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.');
  }
  const data = await res.json().catch(() => null);
  if (!data) throw new Error('서버 푸시 기능을 찾을 수 없어요. (내 컴퓨터 실행에서는 동작하지 않아요. 배포된 사이트에서 시험해 주세요.)');
  if (!res.ok) throw new Error(data.error?.message || `요청 실패 (HTTP ${res.status})`);
  return data;
}
