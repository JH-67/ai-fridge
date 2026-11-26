import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import FridgeManager from './FridgeManager';
import CategoryManager from './CategoryManager';
import AccountSection from './AccountSection';
import ShareSection from './ShareSection';
import NotificationSettings from './NotificationSettings';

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

/**
 * 마이페이지: 지금 실제로 동작하는 설정만 모아 둡니다.
 * (계정 로그인·동기화는 계정 연동 단계에서 추가)
 */
export default function MyPage() {
  const {
    users,
    account,
    apiKey,
    setApiKey,
    setToastMessage
  } = useApp();

  const [tempApiKey, setTempApiKey] = useState(apiKey);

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
        <NotificationSettings />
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
