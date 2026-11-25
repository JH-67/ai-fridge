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

  const currentUserName = users.find(u => u.id === currentUser)?.name || 'User';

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
        {/* Brand & Desktop Navigation */}
        <div className="flex items-center gap-4 sm:gap-6">
          <button
            onClick={() => setCurrentTab('dashboard')}
            className="flex items-center gap-2 group text-left cursor-pointer"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-light-primary text-white flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
              <span className="material-symbols-outlined text-xl sm:text-2xl">kitchen</span>
            </div>
            <div>
              <span className="font-extrabold text-lg sm:text-xl tracking-tight text-light-primary">
                AI Fridge <span className="text-emerald-500">ON</span>
              </span>
            </div>
          </button>

          {/* Current Refrigerator Name Tag */}
          <button
            onClick={() => setShowUserModal(true)}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-mint-surface border border-sage-tint text-light-primary hover:bg-sage-tint text-xs font-bold transition-all cursor-pointer"
            title="Change refrigerator"
          >
            <span className="material-symbols-outlined text-sm">home</span>
            <span>{currentUserName}</span>
            <span className="material-symbols-outlined text-xs">arrow_drop_down</span>
          </button>

          {/* Desktop Nav */}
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
              <span>Dashboard</span>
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
              <span>Add Ingredient</span>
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
              <span>AI Scan</span>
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
              <span>AI Recipes</span>
            </button>
          </nav>
        </div>

        {/* Header Right Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2.5">
          {/* Notification Toggle Button */}
          <button
            onClick={toggleNotifications}
            className={`p-1.5 sm:px-2.5 sm:py-1 rounded-lg text-xs font-semibold border flex items-center gap-1 transition-all cursor-pointer ${
              notificationsEnabled
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
            }`}
            title={notificationsEnabled ? '釉뚮씪?곗? ?뚮퉬湲고븳 ?뚮┝ 耳쒖쭚' : '釉뚮씪?곗? ?뚮퉬湲고븳 ?뚮┝ ?꾧린/耳쒓린'}
          >
            <span className="material-symbols-outlined text-base">
              {notificationsEnabled ? 'notifications_active' : 'notifications_off'}
            </span>
            <span className="hidden sm:inline">
              {notificationsEnabled ? '?뚮┝ ON' : '?뚮┝ OFF'}
            </span>
          </button>

          {/* Gemini API Key Setting Button */}
          <button
            onClick={() => {
              setTempApiKey(apiKey);
              setShowKeyModal(true);
            }}
            className="p-1.5 sm:px-2.5 sm:py-1 rounded-lg text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center gap-1 transition-all cursor-pointer"
            title="Gemini API Key ?ㅼ젙"
          >
            <span className="material-symbols-outlined text-base text-light-primary">key</span>
            <span className="hidden lg:inline">{apiKey ? 'API Connected' : 'API Settings'}</span>
          </button>

          {/* Quick Add Button */}
          <button
            onClick={() => setCurrentTab('register')}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-light-primary text-white hover:opacity-95 active:scale-95 rounded-lg text-xs sm:text-sm font-semibold shadow-xs transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">add</span>
            <span>?앹옱猷?異붽?</span>
          </button>

          {/* Refrigerator Switcher for Mobile */}
          <button
            onClick={() => setShowUserModal(true)}
            className="sm:hidden p-1.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 cursor-pointer"
            title="Change refrigerator"
          >
            <span className="material-symbols-outlined text-base">kitchen</span>
          </button>
        </div>
      </header>

      {/* 1. User / Refrigerator Selection Modal (Rendered to document.body via Portal) */}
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
            {/* Header */}
            <div className="flex items-center justify-between border-b pb-3 shrink-0">
              <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                <span className="material-symbols-outlined text-light-primary">kitchen</span>
                ?됱옣怨??좏깮 諛?蹂寃?              </h3>
              <button
                onClick={() => setShowUserModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer rounded-lg hover:bg-slate-100"
                aria-label="?リ린"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <p className="text-xs text-slate-500 shrink-0">
              ?좏깮???됱옣怨좊퀎濡??앹옱猷?諛??뚮퉬湲고븳 紐⑸줉???낅┰?곸쑝濡?遺꾨━ 蹂닿??⑸땲??
            </p>

            {/* Scrollable User List (overflow-y: auto) */}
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

            {/* Add New Refrigerator Form (Always anchored at bottom, shrink-0) */}
            <form onSubmit={handleCreateUser} className="pt-3 border-t flex gap-2 shrink-0">
              <input
                type="text"
                placeholder="???됱옣怨??대쫫 (?? 源移섎깋?κ퀬)"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                className="flex-1 px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-light-primary"
              />
              <button
                type="submit"
                className="px-3.5 py-2 bg-light-primary text-white text-xs font-semibold rounded-lg hover:opacity-90 shrink-0 cursor-pointer"
              >
                異붽?
              </button>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* 2. API Key Modal (Rendered to document.body via Portal) */}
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
            {/* Header */}
            <div className="flex items-center justify-between border-b pb-3 shrink-0">
              <h3 className="font-bold text-slate-800 text-base sm:text-lg flex items-center gap-2">
                <span className="material-symbols-outlined text-light-primary">key</span>
                Gemini API Key ?ㅼ젙
              </h3>
              <button
                onClick={() => setShowKeyModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer rounded-lg hover:bg-slate-100"
                aria-label="?リ린"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {/* Scrollable Content Body */}
            <div className="space-y-3 overflow-y-auto flex-1 pr-1 text-xs">
              <div className="text-slate-600 space-y-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <p className="font-bold text-slate-800 flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm text-light-primary">verified_user</span>
                  蹂댁븞 諛?Netlify Serverless ?곕룞 ?덈궡:
                </p>
                <p>
                  1. <strong>Netlify 諛고룷 ??</strong> Netlify ?섍꼍蹂??<code>GEMINI_API_KEY</code>)???깅줉?섎㈃ 釉뚮씪?곗??????몄텧 ?놁씠 ?덉쟾?섍쾶 ?쒕쾭由ъ뒪 ?⑥닔(<code>/.netlify/functions/gemini</code>)濡??몄텧?⑸땲??
                </p>
                <p>
                  2. <strong>濡쒖뺄/?꾩떆 ?ъ슜 ??</strong> ?꾨옒 ?낅젰???Google Gemini API Key瑜??낅젰?섏떆硫?釉뚮씪?곗? 濡쒖뺄 ??μ냼?먮쭔 ??λ릺??利됱떆 ?숈옉?⑸땲??
                </p>
              </div>

              <form id="apiKeyForm" onSubmit={handleSaveKey} className="space-y-2 pt-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Google Gemini API Key (AIzaSy...)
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

            {/* Footer Buttons (Always visible at bottom, shrink-0) */}
            <div className="flex justify-end gap-2 pt-3 border-t shrink-0">
              <button
                type="button"
                onClick={() => setShowKeyModal(false)}
                className="px-3.5 py-1.5 border border-slate-300 text-slate-600 rounded-lg text-xs sm:text-sm hover:bg-slate-50 cursor-pointer"
              >
                痍⑥냼
              </button>
              <button
                type="submit"
                form="apiKeyForm"
                className="px-4 py-1.5 bg-light-primary text-white rounded-lg text-xs sm:text-sm font-semibold hover:opacity-90 cursor-pointer shadow-xs"
              >
                ??ν븯湲?              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
