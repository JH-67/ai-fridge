import React from 'react';
import { useApp } from '../context/AppContext';
import { NAV_ITEMS } from '../data/constants';

/**
 * 상단 막대: 로고 + 현재 냉장고(눌러서 전환) + PC용 메뉴
 * 알림·API 키 설정은 마이페이지로 옮겼습니다.
 */
export default function Header() {
  const { currentTab, setCurrentTab, users, currentUser, setFridgeModalOpen } = useApp();
  const currentUserName = users.find(u => u.id === currentUser)?.name || '냉장고';

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-6 py-2 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 sm:gap-5 min-w-0">
        <button
          onClick={() => setCurrentTab('dashboard')}
          className="flex items-center gap-2 group text-left cursor-pointer shrink-0"
          aria-label="홈으로"
        >
          <div className="w-9 h-9 rounded-xl bg-light-primary text-white flex items-center justify-center shadow-xs">
            <span className="material-symbols-outlined text-xl">kitchen</span>
          </div>
          <span className="hidden sm:inline font-extrabold text-xl tracking-tight text-light-primary whitespace-nowrap">
            냉장고 <span className="text-emerald-500">ON</span>
          </span>
        </button>

        {/* 현재 냉장고 (눌러서 전환) */}
        <button
          onClick={() => setFridgeModalOpen(true)}
          className="inline-flex items-center gap-1 min-w-0 h-10 pl-3 pr-2 rounded-full bg-mint-surface border border-sage-tint text-light-primary hover:bg-sage-tint text-sm font-bold transition-all cursor-pointer"
          title="냉장고 전환"
        >
          <span className="material-symbols-outlined text-base shrink-0">door_sliding</span>
          <span className="truncate max-w-[45vw] sm:max-w-[200px]">{currentUserName}</span>
          <span className="material-symbols-outlined text-base shrink-0">expand_more</span>
        </button>

        {/* PC 메뉴 (스마트폰에서는 하단 메뉴 사용) */}
        <nav className="hidden md:flex items-center gap-1 text-sm font-semibold">
          {NAV_ITEMS.map(item => {
            const isActive = item.activeFor.includes(currentTab);
            return (
              <button
                key={item.id}
                onClick={() => setCurrentTab(item.id)}
                className={`px-3 py-2 rounded-lg flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-light-primary text-white shadow-xs'
                    : 'text-slate-600 hover:text-light-primary hover:bg-slate-100'
                }`}
              >
                <span className="material-symbols-outlined text-base">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
