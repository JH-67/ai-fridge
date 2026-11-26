import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import FridgeManager from './FridgeManager';
import CategoryManager from './CategoryManager';
import AccountSection from './AccountSection';
import ShareSection from './ShareSection';

function Section({ icon, title, children }) {
  return (
    <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
      <h2 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
        <span className="material-symbols-outlined text-lg text-light-primary">{icon}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

const PERMISSION_LABEL = {
  granted: '허용됨',
  denied: '차단됨 (브라우저 설정에서 허용 필요)',
  default: '아직 묻지 않음'
};

/**
 * 마이페이지: 지금 실제로 동작하는 설정만 모아 둡니다.
 * (계정 로그인·동기화는 계정 연동 단계에서 추가)
 */
export default function MyPage() {
  const {
    users,
    account,
    notificationsEnabled,
    toggleNotifications,
    apiKey,
    setApiKey,
    setToastMessage
  } = useApp();

  const [tempApiKey, setTempApiKey] = useState(apiKey);
  const notificationSupported = typeof window !== 'undefined' && 'Notification' in window;
  const permission = notificationSupported ? Notification.permission : 'unsupported';

  const handleSaveKey = (e) => {
    e.preventDefault();
    setApiKey(tempApiKey.trim());
    setToastMessage(tempApiKey.trim() ? 'API 키를 저장했어요.' : 'API 키를 지웠어요. 서버(Netlify)에 등록된 키를 사용합니다.');
    setTimeout(() => setToastMessage(null), 3000);
  };

  return (
    <div className="max-w-xl mx-auto space-y-3">
      <h1 className="text-lg font-bold text-slate-800 px-1">마이페이지</h1>

      {/* 계정 */}
      <Section icon="account_circle" title="계정">
        <AccountSection />
      </Section>

      {account.status === 'signedIn' && (
        <Section icon="group" title="가족과 냉장고 함께 쓰기">
          <ShareSection />
        </Section>
      )}

      {/* 냉장고 */}
      <Section icon="kitchen" title={`냉장고 관리 (${users.length}개)`}>
        <FridgeManager />
      </Section>

      {/* 카테고리 */}
      <Section icon="category" title="카테고리 관리">
        <CategoryManager />
      </Section>

      {/* 알림 */}
      <Section icon="notifications" title="소비기한 알림">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-800">브라우저 알림</p>
            <p className="text-xs text-slate-500">
              권한: {notificationSupported ? PERMISSION_LABEL[permission] || permission : '이 브라우저는 알림을 지원하지 않아요'}
            </p>
          </div>
          <button
            role="switch"
            aria-checked={notificationsEnabled}
            onClick={toggleNotifications}
            disabled={!notificationSupported}
            className={`relative w-14 h-8 rounded-full transition-colors shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              notificationsEnabled ? 'bg-light-primary' : 'bg-slate-300'
            }`}
          >
            <span className="sr-only">알림 {notificationsEnabled ? '끄기' : '켜기'}</span>
            <span
              className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                notificationsEnabled ? 'translate-x-6' : ''
              }`}
            />
          </button>
        </div>
        <ul className="text-xs text-slate-500 space-y-1 list-disc pl-4">
          <li>소비기한 3일 이내, 하루 전, 당일, 기한이 지났을 때 식재료마다 한 번씩 알려드려요.</li>
          <li>알림은 <strong>앱을 열었을 때와 켜 둔 동안</strong> 확인해요. 앱을 완전히 닫으면 오지 않아요.</li>
          <li>아이폰은 사파리에서 ‘홈 화면에 추가’로 설치한 앱에서만 알림을 받을 수 있어요.</li>
        </ul>
      </Section>

      {/* AI 설정 */}
      <Section icon="key" title="Gemini AI 설정">
        <p className="text-xs text-slate-500 leading-relaxed">
          Netlify에 <code className="bg-slate-100 px-1 rounded">GEMINI_API_KEY</code>를 등록했다면 비워 두세요.
          로컬에서 테스트하거나 서버 키가 없을 때만 직접 입력한 키를 사용합니다. 입력한 키는 이 기기에만 저장돼요.
        </p>
        <form onSubmit={handleSaveKey} className="flex gap-2">
          <input
            type="password"
            autoComplete="off"
            placeholder="AIzaSy... (선택)"
            value={tempApiKey}
            onChange={(e) => setTempApiKey(e.target.value)}
            className="flex-1 min-w-0 px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-light-primary font-mono"
          />
          <button
            type="submit"
            className="px-4 py-2.5 bg-light-primary text-white rounded-lg text-sm font-bold hover:opacity-90 cursor-pointer shrink-0"
          >
            저장
          </button>
        </form>
        <p className="text-xs text-slate-500">
          상태: {apiKey ? '직접 입력한 키가 저장되어 있어요' : '서버(Netlify) 키 사용'}
        </p>
      </Section>
    </div>
  );
}
