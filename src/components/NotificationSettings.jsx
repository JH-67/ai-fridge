import React from 'react';
import { useApp } from '../context/AppContext';
import { WARNING_DAY_OPTIONS } from '../utils/notifySettings';
import { showSystemNotification } from '../utils/notificationUtils';
import { getLocalPush } from '../services/pushClient';
import PushSettings from './PushSettings';

function Switch({ checked, onChange, disabled, label }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      disabled={disabled}
      className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
        checked ? 'bg-light-primary' : 'bg-slate-300'
      }`}
    >
      <span className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </button>
  );
}

function Row({ title, desc, children }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-800">{title}</p>
        {desc && <p className="text-xs text-slate-500">{desc}</p>}
      </div>
      {children}
    </div>
  );
}

/** 이 기기에서 알림을 받을 수 있는지 판단 (안 되는 경우 이유와 방법을 그대로 안내) */
function getDeviceSupport() {
  if (typeof window === 'undefined') return { ok: false };
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

  if (isIOS && !standalone) {
    return {
      ok: false,
      reason: 'ios-browser',
      message: '아이폰·아이패드는 사파리에서 공유 버튼 → "홈 화면에 추가"로 설치한 앱에서만 알림을 받을 수 있어요. (iOS 16.4 이상) 설치한 앱을 열고 여기서 알림을 켜 주세요.'
    };
  }
  if (!('Notification' in window)) {
    return { ok: false, reason: 'unsupported', message: '이 브라우저는 알림을 지원하지 않아요. 크롬, 엣지, 사파리(홈 화면 앱) 등에서 사용해 주세요.' };
  }
  if (!window.isSecureContext) {
    return { ok: false, reason: 'insecure', message: '알림은 https 주소(배포된 사이트)나 localhost에서만 쓸 수 있어요.' };
  }
  return { ok: true, isIOS };
}

const PERMISSION_TEXT = {
  granted: '허용됨',
  denied: '차단됨',
  default: '아직 묻지 않음'
};

export default function NotificationSettings() {
  const {
    notificationsEnabled, toggleNotifications, notifySettings, updateNotifySettings,
    openIngredientFromNotification, setToastMessage, account
  } = useApp();

  const support = getDeviceSupport();
  const permission = support.ok ? Notification.permission : 'unsupported';
  const s = notifySettings;
  // 이 기기에서 서버 푸시가 켜져 있는지 (켜고 끌 때 화면이 다시 그려지며 반영됨)
  const pushOn = Boolean(account.user?.uid && getLocalPush(account.user.uid));

  const sendTest = async () => {
    const ok = await showSystemNotification(
      '[냉장고ON] 시험 알림',
      `알림이 잘 와요! 소비기한 ${s.warningDays}일 이내 식재료가 생기면 이렇게 알려드릴게요.`,
      { tag: 'fridgeon-test' },
      openIngredientFromNotification
    );
    setToastMessage(ok ? '시험 알림을 보냈어요. 화면 위나 알림 센터를 확인해 보세요.' : '알림을 보내지 못했어요. 권한과 기기 설정을 확인해 주세요.');
    setTimeout(() => setToastMessage(null), 3500);
  };

  return (
    <div className="space-y-3">
      {/* 이 기기 알림 켜기 */}
      <div className="rounded-xl border border-slate-200 px-3">
        <Row
          title="이 기기에서 알림 받기"
          desc={support.ok ? `브라우저 권한: ${PERMISSION_TEXT[permission] || permission}` : '이 환경에서는 알림을 켤 수 없어요'}
        >
          <Switch
            checked={notificationsEnabled && permission === 'granted'}
            onChange={toggleNotifications}
            disabled={!support.ok}
            label="이 기기에서 알림 받기"
          />
        </Row>
      </div>

      {!support.ok && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5 leading-relaxed">{support.message}</p>
      )}
      {support.ok && permission === 'denied' && (
        <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5 leading-relaxed">
          알림이 차단되어 있어요. 주소창 왼쪽의 자물쇠(또는 설정) 아이콘 → 권한 → <strong>알림 허용</strong>으로 바꾼 뒤 새로고침해 주세요.
          폰에 설치한 앱이라면 휴대폰 설정 → 앱 → 크롬(또는 이 앱) → 알림에서 허용해 주세요.
        </p>
      )}
      {support.ok && permission === 'granted' && notificationsEnabled && (
        <button
          onClick={sendTest}
          className="w-full h-10 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1 cursor-pointer"
        >
          <span className="material-symbols-outlined text-base">notifications</span>
          시험 알림 보내기
        </button>
      )}

      {/* 임박 기준 */}
      <div>
        <p className="text-sm font-semibold text-slate-800">임박 기준</p>
        <p className="text-xs text-slate-500 mb-2">며칠 남았을 때부터 '임박'으로 볼까요? 홈 화면 색상, 임박 개수, 레시피 추천에도 같은 기준이 쓰여요.</p>
        <div className="grid grid-cols-5 gap-1.5">
          {WARNING_DAY_OPTIONS.map(d => (
            <button
              key={d}
              onClick={() => updateNotifySettings({ warningDays: d })}
              aria-pressed={s.warningDays === d}
              className={`h-10 rounded-lg text-sm font-bold cursor-pointer ${
                s.warningDays === d ? 'bg-warning text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {d}일
            </button>
          ))}
        </div>
      </div>

      {/* 알림 종류 */}
      <div className="rounded-xl border border-slate-200 px-3 divide-y divide-slate-100">
        <Row title="임박 알림" desc={`${s.warningDays}일 이내, 하루 전, 당일에 식재료마다 한 번씩`}>
          <Switch checked={s.notifySoon} onChange={() => updateNotifySettings({ notifySoon: !s.notifySoon })} label="임박 알림" />
        </Row>
        <Row title="기한 지남 알림" desc="소비기한이 지난 식재료를 한 번 알려줌">
          <Switch checked={s.notifyExpired} onChange={() => updateNotifySettings({ notifyExpired: !s.notifyExpired })} label="기한 지남 알림" />
        </Row>
        <Row title="모든 냉장고 알림" desc="끄면 지금 보고 있는 냉장고만 알려줌">
          <Switch checked={s.allFridges} onChange={() => updateNotifySettings({ allFridges: !s.allFridges })} label="모든 냉장고 알림" />
        </Row>
        <Row title="앱을 열 때 오늘의 안내" desc="하루 한 번 화면 위에 확인할 식재료 개수 표시 (권한 필요 없음)">
          <Switch checked={s.dailySummary} onChange={() => updateNotifySettings({ dailySummary: !s.dailySummary })} label="앱을 열 때 오늘의 안내" />
        </Row>
      </div>

      {/* 앱이 닫혀 있어도: 매일 오전 9시 서버 푸시 */}
      <PushSettings />

      {/* 할 수 있는 것과 없는 것 (사실대로) */}
      <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5 leading-relaxed">
        <p className="font-bold text-slate-700">알림이 오는 때</p>
        {pushOn ? (
          <p>✅ 이 기기는 <strong>매일 오전 9시 서버 푸시</strong>로 알려드려요. 앱이 닫혀 있어도 와요.</p>
        ) : (
          <>
            <p>✅ 앱을 열 때, 앱을 켜 둔 동안(30분마다), 다른 앱에서 돌아올 때 확인해서 알려드려요.</p>
            <p>⚠️ 앱을 완전히 닫아 둔 동안에는 오지 않아요. 닫혀 있을 때도 받으려면 위의 <strong>"앱이 닫혀 있어도 알림 받기"</strong>를 켜 주세요. (로그인과 관리자 설정이 필요해요)</p>
          </>
        )}
        <p>설정은 기기마다 따로 저장돼요. 다른 기기에서도 알림을 받으려면 그 기기에서 따로 켜 주세요.</p>
      </div>
    </div>
  );
}
