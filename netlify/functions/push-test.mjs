/**
 * 푸시 시험 (마이페이지 > 소비기한 알림 의 버튼에서 호출)
 *
 * POST /.netlify/functions/push-test   (Authorization: Bearer <Firebase 로그인 토큰>)
 *   body { mode: 'test' }  → 내 기기들에 "시험 푸시" 보내기
 *   body { mode: 'check' } → 매일 9시에 보내는 것과 같은 계산으로 '지금' 보내기
 *
 * 로그인 토큰을 서버에서 확인하므로, 다른 사람의 기기에는 보낼 수 없습니다.
 */
import { isPushConfigured, getAdmin, sendToDevice, runForUser } from '../lib/pushServer.mjs';
import { todayInSeoul } from '../../src/shared/pushPlan.js';

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8' }
});

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: { message: 'POST로 호출해 주세요.' } });
  if (!isPushConfigured()) {
    return json(503, { error: { code: 'NOT_CONFIGURED', message: '서버 푸시 설정이 아직 안 됐어요. Netlify 환경 변수에 FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY를 등록해 주세요.' } });
  }

  const idToken = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!idToken) return json(401, { error: { message: '로그인이 필요해요.' } });

  const { auth, db } = getAdmin();
  let uid;
  try {
    uid = (await auth.verifyIdToken(idToken)).uid;
  } catch (e) {
    return json(401, { error: { message: '로그인 정보를 확인할 수 없어요. 다시 로그인해 주세요.' } });
  }

  const body = await req.json().catch(() => ({}));
  const tokens = await db.collection('users').doc(uid).collection('pushTokens').get();
  if (tokens.empty) {
    return json(404, { error: { code: 'NO_DEVICES', message: '이 계정에 푸시를 켠 기기가 없어요. 먼저 "앱이 닫혀 있어도 알림 받기"를 켜 주세요.' } });
  }

  if (body.mode === 'check') {
    const r = await runForUser(uid, tokens.docs, todayInSeoul());
    return json(200, { mode: 'check', ...r });
  }

  let sent = 0;
  let removed = 0;
  const errors = [];
  for (const doc of tokens.docs) {
    const r = await sendToDevice(doc, {
      title: '[냉장고ON] 서버 푸시 시험',
      body: '앱이 닫혀 있어도 이렇게 알림이 와요. 매일 아침 9시에 확인할 식재료를 알려드릴게요.',
      data: { tag: 'push-test' }
    });
    if (r.ok) sent++;
    else if (r.removed) removed++;
    else errors.push(r.code);
  }
  return json(200, { mode: 'test', devices: tokens.size, sent, removed, errors });
};
