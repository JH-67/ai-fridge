import React from 'react';
import { useApp } from '../context/AppContext';

export default function MobileNav() {
  const { currentTab, setCurrentTab } = useApp();

  const navItems = [
    { id: 'dashboard', label: 'Home', icon: 'dashboard' },
    { id: 'register', label: 'Add', icon: 'add_circle' },
    { id: 'scanner', label: 'AI Scan', icon: 'photo_camera' },
    { id: 'recipes', label: 'AI Recipes', icon: 'auto_awesome' },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))] flex items-center justify-around shadow-lg">
      {navItems.map(item => {
        const isActive = currentTab === item.id;
        return (
          <button
            key={item.id}
            onClick={() => setCurrentTab(item.id)}
            className={`flex flex-col items-center justify-center flex-1 py-1 px-1 rounded-xl transition-all cursor-pointer active:scale-95 touch-manipulation min-h-[48px] ${
              isActive
                ? 'text-light-primary font-bold bg-mint-surface/80'
                : 'text-slate-500 hover:text-light-primary'
            }`}
          >
            <span className="material-symbols-outlined text-2xl leading-none">{item.icon}</span>
            <span className="text-[11px] mt-1 leading-none tracking-tight">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
