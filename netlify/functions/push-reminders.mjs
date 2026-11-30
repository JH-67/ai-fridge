/**
 * 매일 아침 소비기한 푸시 알림 (Netlify 예약 함수)
 *
 * 실행 시각: 매일 00:00 UTC = 한국 시간 오전 9시
 * 푸시를 켠 모든 기기(users/{uid}/pushTokens)에 대해, 그 사람이 쓰는 냉장고의 식재료를 보고
 * 새로 임박했거나 기한이 지난 식재료를 묶어서 1개의 푸시로 보냅니다.
 *
 * 앱이 꺼져 있어도 휴대폰에 알림이 오는 부분이 바로 이 함수입니다.
 */
import { isPushConfigured, getAdmin, runForUser } from '../lib/pushServer.mjs';
import { todayInSeoul } from '../../src/shared/pushPlan.js';

export default async () => {
  if (!isPushConfigured()) {
    console.log('[매일 푸시] FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY가 없어 건너뜁니다.');
    return new Response('push not configured', { status: 200 });
  }

  const { db } = getAdmin();
  const today = todayInSeoul();
  const tokens = await db.collectionGroup('pushTokens').get();

  // 사용자별로 묶기
  const byUser = new Map();
  tokens.docs.forEach(doc => {
    const uid = doc.ref.parent.parent?.id;
    if (!uid) return;
    if (!byUser.has(uid)) byUser.set(uid, []);
    byUser.get(uid).push(doc);
  });

  const fridgeCache = new Map();
  const total = { users: byUser.size, devices: 0, sent: 0, skipped: 0, removed: 0, failedUsers: 0 };
  for (const [uid, docs] of byUser) {
    try {
      const r = await runForUser(uid, docs, today, fridgeCache);
      total.devices += r.devices;
      total.sent += r.sent;
      total.skipped += r.skipped;
      total.removed += r.removed;
    } catch (err) {
      total.failedUsers++;
      console.error('[매일 푸시] 사용자 처리 실패:', uid, err.message);
    }
  }

  console.log(`[매일 푸시] ${today}`, JSON.stringify(total));
  return new Response(JSON.stringify({ today, ...total }), { status: 200 });
};

export const config = {
  schedule: '0 0 * * *'
};
