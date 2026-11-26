import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../context/AppContext';

export default function Header() {
  const {
    currentTab,
    setCurrentTab,
    users,
    currentUser,
    switchUser,
    addNewUser,
    apiKey,
    setApiKey,
    notificationsEnabled,
    toggleNotifications
  } = useApp();

  const [showUserModal, setShowUserModal] = useState(false);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [tempApiKey, setTempApiKey] = useState(apiKey);
  const [newUserName, setNewUserName] = useState('');

  const currentUserName = users.find(u => u.id === currentUser)?.name || '사용자';

  const handleSaveKey = (e) => {
    e.preventDefault();
    setApiKey(tempApiKey.trim());
    setShowKeyModal(false);
  };

  const handleCreateUser = (e) => {
    e.preventDefault();
    if (newUserName.trim()) {
      addNewUser(newUserName.trim());
      setNewUserName('');
      setShowUserModal(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-6 py-2.5 flex items-center justify-between">
        {/* 브랜드 & 데스크탑 네비게이션 */}
        <div className="flex items-center gap-4 sm:gap-6">
          <button
            onClick={() => setCurrentTab('dashboard')}
            className="flex items-center gap-2 group text-left cursor-pointer"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-light-primary text-white flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
              <span className="material-symbols-outlined text-xl sm:text-2xl">kitchen</span>
            </div>
            <div>
              <span className="font-extrabold text-lg sm:text-xl tracking-tight text-light-primary whitespace-nowrap">
                냉장고 <span className="text-emerald-500">ON</span>
              </span>
            </div>
          </button>

          {/* 현재 냉장고 이름 태그 */}
          <button
            onClick={() => setShowUserModal(true)}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-mint-surface border border-sage-tint text-light-primary hover:bg-sage-tint text-xs font-bold transition-all cursor-pointer"
            title="냉장고 변경"
          >
            <span className="material-symbols-outlined text-sm">home</span>
            <span>{currentUserName}</span>
            <span className="material-symbols-outlined text-xs">arrow_drop_down</span>
          </button>

          {/* 데스크탑 네비게이션 */}
          <nav className="hidden md:flex items-center gap-1 text-xs sm:text-sm font-semibold">
            <button
              onClick={() => setCurrentTab('dashboard')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1 transition-colors cursor-pointer ${
                currentTab === 'dashboard'
                  ? 'bg-light-primary text-white shadow-xs'
                  : 'text-slate-600 hover:text-light-primary hover:bg-slate-100'
              }`}
            >
              <span className="material-symbols-outlined text-base">dashboard</span>
              <span>대시보드</span>
            </button>

            <button
              onClick={() => setCurrentTab('register')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1 transition-colors cursor-pointer ${
                currentTab === 'register'
                  ? 'bg-light-primary text-white shadow-xs'
                  : 'text-slate-600 hover:text-light-primary hover:bg-slate-100'
              }`}
            >
              <span className="material-symbols-outlined text-base">add_circle</span>
              <span>식재료 등록</span>
            </button>

            <button
              onClick={() => setCurrentTab('scanner')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1 transition-colors cursor-pointer ${
                currentTab === 'scanner'
                  ? 'bg-light-primary text-white shadow-xs'
                  : 'text-slate-600 hover:text-light-primary hover:bg-slate-100'
              }`}
            >
              <span className="material-symbols-outlined text-base">photo_camera</span>
              <span>AI 스캔</span>
            </button>

            <button
              onClick={() => setCurrentTab('recipes')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1 transition-colors cursor-pointer ${
                currentTab === 'recipes'
                  ? 'bg-light-primary text-white shadow-xs'
                  : 'text-slate-600 hover:text-light-primary hover:bg-slate-100'
              }`}
            >
              <span className="material-symbols-outlined text-base">auto_awesome</span>
              <span>AI 레시피</span>
            </button>
          </nav>
        </div>

        {/* 헤더 우측 액션 버튼 */}
        <div className="flex items-center gap-1.5 sm:gap-2.5">
          {/* 알림 토글 버튼 */}
          <button
            onClick={toggleNotifications}
            className={`w-10 h-10 sm:w-auto sm:h-auto sm:px-2.5 sm:py-1.5 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1 transition-all cursor-pointer shrink-0 ${
              notificationsEnabled
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
            }`}
            title={notificationsEnabled ? '소비기한 알림 끄기' : '소비기한 알림 켜기/끄기'}
          >
            <span className="material-symbols-outlined text-base">
              {notificationsEnabled ? 'notifications_active' : 'notifications_off'}
            </span>
            <span className="hidden sm:inline">
              {notificationsEnabled ? '알림 ON' : '알림 OFF'}
            </span>
          </button>

          {/* Gemini API 키 설정 버튼 */}
          <button
            onClick={() => {
              setTempApiKey(apiKey);
              setShowKeyModal(true);
            }}
            className="w-10 h-10 sm:w-auto sm:h-auto sm:px-2.5 sm:py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center gap-1 transition-all cursor-pointer shrink-0"
            title="Gemini API 키 설정"
          >
            <span className="material-symbols-outlined text-base text-light-primary">key</span>
            <span className="hidden lg:inline">{apiKey ? 'API 연결됨' : 'API 설정'}</span>
          </button>

          {/* 빠른 등록 버튼 (스마트폰에서는 하단 메뉴의 '등록'을 사용) */}
          <button
            onClick={() => setCurrentTab('register')}
            className="hidden sm:inline-flex whitespace-nowrap items-center gap-1 px-3 py-1.5 bg-light-primary text-white hover:opacity-95 active:scale-95 rounded-lg text-xs sm:text-sm font-semibold shadow-xs transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">add</span>
            <span>식재료 추가</span>
          </button>

          {/* 모바일 냉장고 전환 */}
          <button
            onClick={() => setShowUserModal(true)}
            className="sm:hidden w-10 h-10 flex items-center justify-center rounded-lg bg-slate-100 border border-slate-200 text-slate-700 cursor-pointer shrink-0"
            title="냉장고 변경"
          >
            <span className="material-symbols-outlined text-base">kitchen</span>
          </button>
        </div>
      </header>

      {/* 1. 냉장고 선택 모달 */}
      {showUserModal && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowUserModal(false);
          }}
        >
          <div
            className="bg-white rounded-2xl max-w-sm w-full p-4 sm:p-5 shadow-2xl space-y-3.5 my-auto max-h-[calc(100dvh-32px)] flex flex-col border border-slate-200"
            role="dialog"
            aria-modal="true"
          >
            {/* 헤더 */}
            <div className="flex items-center justify-between border-b pb-3 shrink-0">
              <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                <span className="material-symbols-outlined text-light-primary">kitchen</span>
                냉장고 선택 및 관리
              </h3>
              <button
                onClick={() => setShowUserModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer rounded-lg hover:bg-slate-100"
                aria-label="닫기"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <p className="text-xs text-slate-500 shrink-0">
              선택한 냉장고별로 식재료와 소비기한 목록이 독립적으로 관리됩니다.
            </p>

            {/* 냉장고 목록 */}
            <div className="space-y-2 overflow-y-auto flex-1 min-h-[120px] max-h-[40dvh] pr-1">
              {users.map(u => (
                <button
                  key={u.id}
                  onClick={() => {
                    switchUser(u.id);
                    setShowUserModal(false);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl border flex items-center justify-between transition-colors cursor-pointer text-xs sm:text-sm ${
                    u.id === currentUser
                      ? 'bg-mint-surface border-light-primary text-light-primary font-bold shadow-xs'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-base">door_sliding</span>
                    {u.name}
                  </span>
                  {u.id === currentUser && (
                    <span className="material-symbols-outlined text-sm text-light-primary">check_circle</span>
                  )}
                </button>
              ))}
            </div>

            {/* 새 냉장고 추가 폼 */}
            <form onSubmit={handleCreateUser} className="pt-3 border-t flex gap-2 shrink-0">
              <input
                type="text"
                placeholder="새 냉장고 이름 (예: 거실 김치냉장고)"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                className="flex-1 px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-light-primary"
              />
              <button
                type="submit"
                className="px-3.5 py-2 bg-light-primary text-white text-xs font-semibold rounded-lg hover:opacity-90 shrink-0 cursor-pointer"
              >
                추가
              </button>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* 2. API 키 설정 모달 */}
      {showKeyModal && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowKeyModal(false);
          }}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-2xl space-y-3.5 my-auto max-h-[calc(100dvh-32px)] flex flex-col border border-slate-200"
            role="dialog"
            aria-modal="true"
          >
            {/* 헤더 */}
            <div className="flex items-center justify-between border-b pb-3 shrink-0">
              <h3 className="font-bold text-slate-800 text-base sm:text-lg flex items-center gap-2">
                <span className="material-symbols-outlined text-light-primary">key</span>
                Gemini API 키 설정
              </h3>
              <button
                onClick={() => setShowKeyModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer rounded-lg hover:bg-slate-100"
                aria-label="닫기"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {/* 안내 내용 */}
            <div className="space-y-3 overflow-y-auto flex-1 pr-1 text-xs">
              <div className="text-slate-600 space-y-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <p className="font-bold text-slate-800 flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm text-light-primary">verified_user</span>
                  보안 및 Netlify 서버리스 동작 안내:
                </p>
                <p>
                  1. <strong>Netlify 배포 시</strong> — Netlify 환경 변수에 <code>GEMINI_API_KEY</code>를 등록하면 사용자에게 키를 노출하지 않고 서버리스 함수(<code>/.netlify/functions/gemini</code>)를 통해 호출됩니다.
                </p>
                <p>
                  2. <strong>로컬/테스트 사용 시</strong> — 아래에 Google Gemini API 키를 직접 입력하면 브라우저 로컬 환경에서 바로 작동합니다.
                </p>
              </div>

              <form id="apiKeyForm" onSubmit={handleSaveKey} className="space-y-2 pt-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Google Gemini API 키 (AIzaSy...)
                </label>
                <input
                  type="password"
                  placeholder="AIzaSy..."
                  value={tempApiKey}
                  onChange={(e) => setTempApiKey(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary font-mono"
                />
              </form>
            </div>

            {/* 하단 버튼 */}
            <div className="flex justify-end gap-2 pt-3 border-t shrink-0">
              <button
                type="button"
                onClick={() => setShowKeyModal(false)}
                className="px-3.5 py-1.5 border border-slate-300 text-slate-600 rounded-lg text-xs sm:text-sm hover:bg-slate-50 cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                form="apiKeyForm"
                className="px-4 py-1.5 bg-light-primary text-white rounded-lg text-xs sm:text-sm font-semibold hover:opacity-90 cursor-pointer shadow-xs"
              >
                저장하기
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
