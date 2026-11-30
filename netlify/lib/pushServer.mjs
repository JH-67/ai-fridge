/**
 * 서버 푸시 공용 코드 (Netlify 함수 전용 — 브라우저에는 포함되지 않음)
 *
 * 필요한 Netlify 환경 변수 (Firebase 콘솔 > 프로젝트 설정 > 서비스 계정 > 새 비공개 키 생성)
 *   FIREBASE_CLIENT_EMAIL   서비스 계정 이메일
 *   FIREBASE_PRIVATE_KEY    비공개 키 (-----BEGIN PRIVATE KEY----- 로 시작, "Contains secret values" 체크)
 *   (프로젝트 ID는 VITE_FIREBASE_PROJECT_ID 값을 함께 사용)
 *
 * 데이터 위치: users/{uid}/pushTokens/{id} = { token, settings, sent, device, updatedAt }
 */
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { getAuth } from 'firebase-admin/auth';
import { planDevicePush } from '../../src/shared/pushPlan.js';

const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;

export function isPushConfigured() {
  return Boolean(projectId && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY);
}

let cached = null;
export function getAdmin() {
  if (cached) return cached;
  const app = getApps()[0] || initializeApp({
    credential: cert({
      projectId,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      // Netlify에 붙여 넣을 때 줄바꿈이 "\n" 글자로 들어가는 경우를 처리
      privateKey: String(process.env.FIREBASE_PRIVATE_KEY).replace(/\\n/g, '\n')
    })
  });
  cached = { db: getFirestore(app), messaging: getMessaging(app), auth: getAuth(app) };
  return cached;
}

// 더 이상 쓸 수 없는 기기 토큰 (앱 삭제, 알림 끔 등) → 지움
const DEAD_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument'
]);

/** 기기 하나에 푸시 보내기. 쓸 수 없는 토큰이면 문서를 지우고 false */
export async function sendToDevice(tokenDoc, message) {
  const { messaging } = getAdmin();
  const data = {};
  Object.entries({ title: message.title, body: message.body, ...(message.data || {}) }).forEach(([k, v]) => {
    if (v !== undefined && v !== null) data[k] = String(v);
  });
  try {
    await messaging.send({
      token: tokenDoc.get('token'),
      data,
      webpush: { headers: { Urgency: 'high', TTL: String(24 * 60 * 60) } }
    });
    return { ok: true };
  } catch (err) {
    if (DEAD_TOKEN_CODES.has(err.code)) {
      await tokenDoc.ref.delete().catch(() => {});
      return { ok: false, removed: true, code: err.code };
    }
    return { ok: false, code: err.code || err.message };
  }
}

/** 한 사용자의 냉장고와 식재료 읽기 (fridgeCache: 같은 냉장고를 여러 사람이 쓰면 한 번만 읽기) */
async function loadFridges(db, uid, fridgeCache) {
  const snap = await db.collection('fridges').where('members', 'array-contains', uid).get();
  const fridges = [];
  for (const doc of snap.docs) {
    if (!fridgeCache.has(doc.id)) {
      const items = await doc.ref.collection('items').get();
      fridgeCache.set(doc.id, { id: doc.id, name: doc.get('name') || '냉장고', items: items.docs.map(d => ({ ...d.data(), id: d.id })) });
    }
    fridges.push(fridgeCache.get(doc.id));
  }
  return fridges;
}

/**
 * 한 사용자의 기기들에 오늘 알릴 내용을 계산해서 보냄
 * @returns {{ devices, sent, skipped, removed }}
 */
export async function runForUser(uid, tokenDocs, today, fridgeCache = new Map()) {
  const { db } = getAdmin();
  const fridges = await loadFridges(db, uid, fridgeCache);
  const result = { devices: tokenDocs.length, sent: 0, skipped: 0, removed: 0 };

  for (const tokenDoc of tokenDocs) {
    const plan = planDevicePush({
      fridges,
      settings: tokenDoc.get('settings'),
      sent: tokenDoc.get('sent') || {},
      today
    });
    if (!plan.message) {
      result.skipped++;
      continue;
    }
    const r = await sendToDevice(tokenDoc, plan.message);
    if (r.ok) {
      result.sent++;
      // 보낸 기록 저장 (보낸 경우에만 → 실패하면 다음 날 다시 시도)
      await tokenDoc.ref.update({ sent: plan.nextSent, lastPushAt: FieldValue.serverTimestamp() });
    } else if (r.removed) {
      result.removed++;
    } else {
      console.error('[푸시] 전송 실패:', uid, r.code);
    }
  }
  return result;
}
