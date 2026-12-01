import React, { useState, useEffect } from 'react';
import { useApp } from './context/AppContext';
import Header from './components/Header';
import MobileNav from './components/MobileNav';
import Dashboard from './components/Dashboard';
import RegisterForm from './components/RegisterForm';
import AiScanner from './components/AiScanner';
import RecipeRecommendations from './components/RecipeRecommendations';
import IngredientDetail from './components/IngredientDetail';
import MyPage from './components/MyPage';
import ShoppingPage from './components/ShoppingPage';
import FridgeSwitcher from './components/FridgeSwitcher';
import RegisterDraftList from './components/RegisterDraftList';
import { useNetlifyBadgeOffset } from './utils/useNetlifyBadgeOffset';
import BarcodeScanner from './components/BarcodeScanner';

// '상품 등록' 메뉴 안의 등록 방법 선택 (사진 AI 인식 / 바코드 / 직접 입력)
const REGISTER_MODES = [
  { id: 'scanner', label: '사진(AI)', icon: 'photo_camera' },
  { id: 'barcode', label: '바코드', icon: 'barcode_scanner' },
  { id: 'register', label: '직접 입력', icon: 'edit_note' }
];
const REGISTER_TABS = REGISTER_MODES.map(m => m.id);

function RegisterModeTabs({ currentTab, setCurrentTab }) {
  return (
    <div className="max-w-4xl mx-auto mb-3 grid grid-cols-3 gap-1 p-1 bg-slate-200/70 rounded-xl" role="tablist">
      {REGISTER_MODES.map(mode => {
        const active = currentTab === mode.id;
        return (
          <button
            key={mode.id}
            role="tab"
            aria-selected={active}
            onClick={() => setCurrentTab(mode.id)}
            className={`py-2.5 rounded-lg text-sm font-bold flex items-center justify-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
              active ? 'bg-white text-light-primary shadow-xs' : 'text-slate-600 hover:text-slate-800'
            }`}
          >
            <span className="material-symbols-outlined text-base">{mode.icon}</span>
            {mode.label}
          </button>
        );
      })}
    </div>
  );
}

export default function App() {
  const { currentTab, setCurrentTab, toastMessage, selectedIngredientId } = useApp();
  // Netlify 표시가 아래쪽 메뉴를 가리지 않게 비켜 주기
  useNetlifyBadgeOffset();
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    // Online / Offline status listener
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Check if running in standalone mode (already installed)
    if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true) {
      setIsInstalled(true);
    }

    // PWA BeforeInstallPrompt listener (Android Chrome / PC Chrome)
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!installPrompt) {
      alert("iOS Safari에서는 하단 공유 버튼(네모+화살표)을 누른 후 '홈 화면에 추가'를 선택해 주세요.");
      return;
    }
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
    }
    setInstallPrompt(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-surface-container text-light-on-surface antialiased pt-[env(safe-area-inset-top)]">
      {/* Offline Status Warning Banner */}
      {isOffline && (
        <div className="bg-amber-600 text-white text-xs font-semibold py-1.5 px-4 text-center flex items-center justify-center gap-1.5 shadow-sm sticky top-0 z-50">
          <span className="material-symbols-outlined text-sm">wifi_off</span>
          <span>오프라인 상태입니다. 저장된 식재료 목록은 정상 확인 가능하며, AI 기능은 연결 복구 시 재개됩니다.</span>
        </div>
      )}

      {/* PWA Install Banner (When available and not yet installed in standalone) */}
      {!isInstalled && installPrompt && (
        <div className="bg-emerald-900 text-white px-4 py-2.5 flex items-center justify-between gap-3 text-xs shadow-md border-b border-emerald-800">
          <div className="flex items-center gap-2">
            <img src="/icon-192.png" alt="AI 냉장고" className="w-6 h-6 rounded-md object-contain" />
            <span className="font-medium">
              <strong className="font-bold text-emerald-200">AI 냉장고</strong> 앱을 홈 화면에 추가하고 더 빠르게 사용하세요!
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleInstallClick}
              className="px-2.5 py-1 bg-white text-emerald-900 font-bold rounded-lg hover:bg-emerald-50 active:scale-95 cursor-pointer shadow-xs text-xs"
            >
              앱 설치
            </button>
            <button
              onClick={() => setInstallPrompt(null)}
              className="text-emerald-300 hover:text-white p-0.5 cursor-pointer"
              title="닫기"
            >
              <span className="material-symbols-outlined text-base">close</span>
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 bg-slate-900/90 text-white px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold shadow-lg backdrop-blur-xs flex items-center gap-2 animate-bounce">
          <span className="material-symbols-outlined text-emerald-400 text-base">notifications_active</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Global Shared Header */}
      <Header />

      {/* Main Content View Switcher */}
      <main className="app-main flex-1 max-w-6xl w-full mx-auto p-3 sm:p-5 lg:p-6 pb-24 md:pb-8">
        {REGISTER_TABS.includes(currentTab) && (
          <RegisterModeTabs currentTab={currentTab} setCurrentTab={setCurrentTab} />
        )}
        {currentTab === 'dashboard' && <Dashboard />}
        {currentTab === 'register' && <RegisterForm />}
        {currentTab === 'scanner' && <AiScanner />}
        {currentTab === 'barcode' && <BarcodeScanner />}
        {currentTab === 'recipes' && <RecipeRecommendations />}
        {/* key: 다른 식재료로 바뀌면 상세 화면을 새로 그려서 이전 식재료의 수정 값이 남지 않게 */}
        {currentTab === 'detail' && <IngredientDetail key={selectedIngredientId} />}
        {currentTab === 'mypage' && <MyPage />}
        {currentTab === 'shopping' && <ShoppingPage />}
        {REGISTER_TABS.includes(currentTab) && <RegisterDraftList />}
      </main>

      {/* 냉장고 선택 창 (어느 화면에서든 열림) */}
      <FridgeSwitcher />

      {/* Footer */}
      <footer className="app-footer border-t border-slate-200 bg-white/60 py-4 text-center text-[11px] text-slate-400 mb-16 md:mb-0">
        <p>© 2026 AI 냉장고 (FridgeON) — 스마트 AI 냉장고 식재료 관리 PWA</p>
        <p className="mt-0.5">Gemini AI & Netlify Serverless PWA</p>
      </footer>

      {/* Mobile Sticky Navigation */}
      <MobileNav />
    </div>
  );
}
