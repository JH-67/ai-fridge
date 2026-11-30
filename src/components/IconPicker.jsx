import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../context/AppContext';
import { getIconGroups, getFoodIcon } from '../data/foodIcons';
import FoodThumb from './FoodThumb';

const GROUPS = getIconGroups();

/**
 * 식재료 그림 고르기 창 (상세 화면에서 그림을 누르면 열림)
 * - 그림을 고르면 이 식재료에 저장, '같은 이름에도 쓰기'를 켜 두면 같은 이름의 다른 식재료와 다음 등록에도 적용
 * - '자동'을 누르면 이름으로 찾는 기본 방식으로 되돌림
 */
export default function IconPicker({ item, onClose }) {
  const { setItemIcon, setToastMessage } = useApp();
  const [rememberName, setRememberName] = useState(true);
  const auto = getFoodIcon({ ...item, icon: '' }, {}); // 직접 고른 그림이 없을 때 나올 그림

  if (typeof document === 'undefined') return null;

  const choose = (emoji) => {
    setItemIcon(item.id, emoji, rememberName);
    setToastMessage(emoji
      ? `${item.name} 그림을 ${emoji}(으)로 바꿨어요.${rememberName ? ' 같은 이름에도 써요.' : ''}`
      : `${item.name} 그림을 자동(이름으로 찾기)으로 되돌렸어요.`);
    setTimeout(() => setToastMessage(null), 2500);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] bg-black/60 flex items-end sm:items-center justify-center sm:p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="그림 고르기"
        className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-4 shadow-2xl max-h-[85dvh] flex flex-col gap-3 pb-[max(1rem,env(safe-area-inset-bottom))] sheet-safe-bottom"
      >
        <div className="flex items-center gap-3 shrink-0">
          <FoodThumb item={item} size="sm" forceIcon />
          <div className="flex-1 min-w-0">
            <h3 className="text-base font-bold text-slate-800 truncate">{item.name} 그림 고르기</h3>
            <p className="text-xs text-slate-500">마음에 드는 그림을 누르세요.</p>
          </div>
          <button onClick={onClose} aria-label="닫기" className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer shrink-0">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <button
          onClick={() => choose('')}
          className="shrink-0 w-full h-11 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-2 cursor-pointer"
        >
          <span className="text-xl">{auto.value}</span>
          자동 (이름으로 찾기)
        </button>

        <div className="overflow-y-auto flex-1 space-y-3 pr-1">
          {GROUPS.map(g => (
            <div key={g.name}>
              <p className="text-xs font-bold text-slate-500 mb-1">{g.name}</p>
              <div className="grid grid-cols-6 sm:grid-cols-8 gap-1">
                {g.icons.map(emoji => (
                  <button
                    key={emoji}
                    onClick={() => choose(emoji)}
                    aria-label={`${emoji} 고르기`}
                    className={`h-11 rounded-lg text-2xl flex items-center justify-center cursor-pointer hover:bg-mint-surface ${item.icon === emoji ? 'bg-mint-surface ring-2 ring-light-primary' : 'bg-slate-50'}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <label className="shrink-0 flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={rememberName}
            onChange={(e) => setRememberName(e.target.checked)}
            className="w-5 h-5 accent-emerald-600"
          />
          같은 이름의 식재료에도 이 그림 쓰기 (다음 등록 포함)
        </label>
      </div>
    </div>,
    document.body
  );
}
