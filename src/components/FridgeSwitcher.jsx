import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../context/AppContext';

/**
 * 냉장고 선택 및 추가 창
 * (예전에 Header 안에 있던 창을 따로 분리해서 홈 상단·헤더·마이페이지 어디서나 열 수 있게 함)
 */
export default function FridgeSwitcher() {
  const {
    users, currentUser, switchUser, addNewUser, fridgeModalOpen, setFridgeModalOpen,
    defaultFridgeId, fridgeItemCounts, setCurrentTab
  } = useApp();
  const [newUserName, setNewUserName] = useState('');

  if (!fridgeModalOpen || typeof document === 'undefined') return null;

  const close = () => setFridgeModalOpen(false);

  const handleCreateUser = (e) => {
    e.preventDefault();
    const name = newUserName.trim();
    if (!name) return;
    addNewUser(name);
    setNewUserName('');
    close();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        className="bg-white w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 shadow-2xl space-y-3.5 max-h-[85dvh] flex flex-col border border-slate-200 pb-[max(1rem,env(safe-area-inset-bottom))] sheet-safe-bottom"
        role="dialog"
        aria-modal="true"
        aria-label="냉장고 선택"
      >
        <div className="flex items-center justify-between border-b pb-3 shrink-0">
          <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
            <span className="material-symbols-outlined text-light-primary">kitchen</span>
            냉장고 선택
          </h3>
          <button
            onClick={close}
            className="text-slate-400 hover:text-slate-600 w-10 h-10 flex items-center justify-center cursor-pointer rounded-lg hover:bg-slate-100"
            aria-label="닫기"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <p className="text-xs text-slate-500 shrink-0">
          냉장고마다 식재료, 임박 목록, 레시피 추천이 따로 관리됩니다.
        </p>

        <div className="space-y-2 overflow-y-auto flex-1 min-h-[120px] pr-1">
          {users.map(u => (
            <button
              key={u.id}
              onClick={() => {
                switchUser(u.id);
                close();
              }}
              className={`w-full text-left px-4 py-3 rounded-xl border flex items-center justify-between transition-colors cursor-pointer text-sm ${
                u.id === currentUser
                  ? 'bg-mint-surface border-light-primary text-light-primary font-bold'
                  : 'border-slate-200 hover:bg-slate-50 text-slate-700'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-base">door_sliding</span>
                <span className="truncate">{u.name}</span>
                {u.id === defaultFridgeId && (
                  <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded-full bg-slate-800 text-white font-semibold">기본</span>
                )}
                <span className="shrink-0 text-xs font-normal text-slate-400">{fridgeItemCounts[u.id] ?? 0}가지</span>
              </span>
              {u.id === currentUser && (
                <span className="material-symbols-outlined text-base text-light-primary shrink-0">check_circle</span>
              )}
            </button>
          ))}
        </div>

        <button
          onClick={() => {
            setCurrentTab('mypage');
            close();
          }}
          className="shrink-0 w-full py-2.5 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-50 flex items-center justify-center gap-1 cursor-pointer"
        >
          <span className="material-symbols-outlined text-base">settings</span>
          이름 수정 · 삭제 · 기본 냉장고는 마이페이지에서
        </button>

        <form onSubmit={handleCreateUser} className="pt-3 border-t flex gap-2 shrink-0">
          <input
            type="text"
            placeholder="새 냉장고 이름 (예: 김치냉장고)"
            value={newUserName}
            onChange={(e) => setNewUserName(e.target.value)}
            className="flex-1 min-w-0 px-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-light-primary"
          />
          <button
            type="submit"
            disabled={!newUserName.trim()}
            className="px-4 py-2.5 bg-light-primary text-white text-sm font-bold rounded-lg hover:opacity-90 shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            추가
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
}
