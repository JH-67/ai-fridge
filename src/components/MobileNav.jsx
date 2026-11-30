import React from 'react';
import { useApp } from '../context/AppContext';
import { NAV_ITEMS } from '../data/constants';

// 스마트폰 하단 고정 메뉴: 홈 / 상품 등록 / 레시피 / 마이페이지
export default function MobileNav() {
  const { currentTab, setCurrentTab } = useApp();

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] app-bottom-nav flex items-center justify-around shadow-lg">
      {NAV_ITEMS.map(item => {
        const isActive = item.activeFor.includes(currentTab);
        return (
          <button
            key={item.id}
            onClick={() => setCurrentTab(item.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`flex flex-col items-center justify-center flex-1 py-1 px-1 rounded-xl transition-all cursor-pointer active:scale-95 touch-manipulation min-h-[52px] ${
              isActive
                ? 'text-light-primary font-bold'
                : 'text-slate-500 hover:text-light-primary'
            }`}
          >
            <span
              className="material-symbols-outlined text-[26px] leading-none"
              style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
            >
              {item.icon}
            </span>
            <span className="text-[11px] mt-1 leading-none tracking-tight whitespace-nowrap">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
