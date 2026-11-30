import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { isFirebaseConfigured } from '../services/firebase';
import {
  isPushConfigured, browserSupportsPush, getLocalPush,
  enablePush, disablePush, updatePushSettings, requestServerPush
} from '../services/pushClient';

/**
 * 마이페이지 > 소비기한 알림 > 앱이 닫혀 있어도 알림 받기 (매일 오전 9시 서버 푸시)
 * - 동작하지 않는 환경에서는 스위치 대신 이유와 필요한 설정을 그대로 안내
 */
export default function PushSettings() {
  const { account, notifySettings, setToastMessage } = useApp();
  const uid = account.user?.uid;
  const [enabled, setEnabled] = useState(() => Boolean(uid && getLocalPush(uid)));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  // 로그인 계정이 바뀌면 이 기기의 상태 다시 읽기
  useEffect(() => {
    setEnabled(Boolean(uid && getLocalPush(uid)));
  }, [uid]);

  // 임박 기준 등 알림 설정이 바뀌면 서버에도 반영
  useEffect(() => {
    if (enabled && uid) updatePushSettings(uid, notifySettings).catch(() => {});
  }, [enabled, uid, notifySettings]);

  if (!isFirebaseConfigured) return null;

  const notify = (text) => {
    setToastMessage(text);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const run = async (fn) => {
    setBusy(true);
    setMessage({ type: '', text: '' });
    try {
      await fn();
    } catch (err) {
      setMessage({ type: 'error', text: err.message || String(err) });
    } finally {
      setBusy(false);
    }
  };

  const toggle = () => run(async () => {
    if (enabled) {
      await disablePush(uid);
      setEnabled(false);
      notify('앱이 닫혀 있을 때 알림을 껐어요.');
    } else {
      await enablePush(uid, notifySettings);
      setEnabled(true);
      notify('앱이 닫혀 있어도 매일 오전 9시에 알려드릴게요.');
    }
  });

  const serverPush = (mode) => run(async () => {
    const r = await requestServerPush(mode);
    if (mode === 'test') {
      setMessage({ type: 'ok', text: `기기 ${r.devices}대 중 ${r.sent}대에 시험 푸시를 보냈어요. 잠시 후 알림이 오는지 확인해 보세요.${r.removed ? ` (더 이상 쓸 수 없는 기기 ${r.removed}대는 정리했어요)` : ''}` });
    } else {
      setMessage({
        type: 'ok',
        text: r.sent > 0
          ? `오늘 알릴 식재료를 ${r.sent}대 기기에 보냈어요.`
          : '지금 새로 알릴 식재료가 없어요. (이미 알린 식재료는 단계가 바뀔 때 다시 알려요)'
      });
    }
  });

  let blocked = '';
  if (account.status !== 'signedIn') blocked = '로그인하면 쓸 수 있어요. 서버가 계정의 냉장고를 보고 알림을 보내기 때문이에요.';
  else if (!isPushConfigured) blocked = '아직 설정되지 않았어요. 앱 관리자가 FIREBASE_SETUP.md 7단계(푸시 키 설정)를 마치면 쓸 수 있어요.';
  else if (!browserSupportsPush()) blocked = '이 브라우저는 푸시 알림을 지원하지 않아요. 아이폰은 사파리에서 "홈 화면에 추가"로 설치한 앱에서 켜 주세요.';

  return (
    <div className="rounded-xl border border-slate-200 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-800">앱이 닫혀 있어도 알림 받기</p>
          <p className="text-xs text-slate-500">매일 오전 9시, 새로 임박했거나 기한이 지난 식재료를 푸시로 알려줘요</p>
        </div>
        {!blocked && (
          <button
            role="switch"
            aria-checked={enabled}
            aria-label="앱이 닫혀 있어도 알림 받기"
            onClick={toggle}
            disabled={busy}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${enabled ? 'bg-light-primary' : 'bg-slate-300'}`}
          >
            <span className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${enabled ? 'translate-x-5' : ''}`} />
          </button>
        )}
      </div>

      {blocked && <p className="text-xs text-slate-600 bg-slate-50 rounded-lg p-2.5 leading-relaxed">{blocked}</p>}

      {!blocked && enabled && (
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => serverPush('test')}
            disabled={busy}
            className="h-10 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            서버 푸시 시험
          </button>
          <button
            onClick={() => serverPush('check')}
            disabled={busy}
            className="h-10 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            지금 알림 확인
          </button>
        </div>
      )}

      {busy && <p className="text-xs text-slate-500">처리 중...</p>}
      {message.text && (
        <p className={`text-xs rounded-lg p-2.5 leading-relaxed ${message.type === 'error' ? 'text-rose-700 bg-rose-50' : 'text-emerald-800 bg-mint-surface'}`}>
          {message.text}
        </p>
      )}
      {!blocked && enabled && (
        <p className="text-[11px] text-slate-500">
          이 기기에서는 서버 푸시로만 알려드려요. (앱을 열 때 같은 알림이 한 번 더 오지 않도록)
        </p>
      )}
    </div>
  );
}
