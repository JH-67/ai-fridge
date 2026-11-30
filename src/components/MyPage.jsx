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
    displaySettings,
    updateDisplaySettings,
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

      {/* 화면 설정 */}
      <Section icon="image" title="화면 설정">
        <div>
          <p className="text-sm font-semibold text-slate-800">식재료 목록 그림</p>
          <p className="text-xs text-slate-500 mb-2">간단한 그림은 이름을 보고 음식 그림을 골라 보여 줘요. 상세 화면에서 그림을 눌러 직접 바꿀 수도 있어요.</p>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl" role="radiogroup" aria-label="식재료 목록 그림">
            {[['icon', '🥬 간단한 그림'], ['photo', '📷 찍은 사진']].map(([id, label]) => (
              <button
                key={id}
                role="radio"
                aria-checked={displaySettings.listImage === id}
                onClick={() => updateDisplaySettings({ listImage: id })}
                className={`py-2.5 rounded-lg text-sm font-bold cursor-pointer ${displaySettings.listImage === id ? 'bg-white text-light-primary shadow-xs' : 'text-slate-600'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5">찍은 사진은 지우지 않고 그대로 보관돼요. 사진이 없는 식재료는 &apos;찍은 사진&apos;을 골라도 그림으로 보여요.</p>
        </div>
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
