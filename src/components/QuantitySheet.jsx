import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../context/AppContext';
import { UNITS } from '../data/constants';
import { compatibleUnits, subtractQty, defaultStep, roundQty } from '../utils/quantityUtils';

const QUICK_AMOUNTS = {
  g: [50, 100, 200, 500],
  kg: [0.1, 0.5, 1],
  ml: [100, 200, 500],
  L: [0.2, 0.5, 1]
};

/**
 * 수량 조절 창 (홈 카드와 상세 화면에서 함께 사용)
 * - 사용한 양 빼기: 우유 1L 중 200ml → 800ml, 달걀 10개 중 2개 → 8개
 * - 남은 양 직접 수정
 * - 완전히 삭제 (확인 후)
 */
export default function QuantitySheet({ item, onClose }) {
  const { updateIngredient, deleteIngredient, finishIngredients, setToastMessage } = useApp();
  const [mode, setMode] = useState('use'); // 'use' | 'edit'
  const [usedAmount, setUsedAmount] = useState(() => (item.unit === 'ml' || item.unit === 'g' ? 100 : 1));
  const [usedUnit, setUsedUnit] = useState(item.unit);
  const [editQty, setEditQty] = useState(item.quantity);
  const [editUnit, setEditUnit] = useState(item.unit);

  const unitOptions = compatibleUnits(item.unit);
  const quickAmounts = QUICK_AMOUNTS[usedUnit] || [1, 2, 3];

  const remain = useMemo(
    () => subtractQty(item.quantity, item.unit, Number(usedAmount) || 0, usedUnit),
    [item.quantity, item.unit, usedAmount, usedUnit]
  );

  if (typeof document === 'undefined') return null;

  const notify = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // usedUp: 다 써서 0이 된 경우 → '다 먹음'으로 기록 (한 달 리포트용)
  const removeItem = (message, usedUp = false) => {
    if (!window.confirm(message)) return;
    if (usedUp) {
      finishIngredients([item.id], 'eaten');
      notify(`${item.name}을(를) 다 먹음으로 기록하고 목록에서 뺐어요.`);
    } else {
      deleteIngredient(item.id);
      notify(`${item.name}을(를) 목록에서 삭제했어요.`);
    }
    onClose();
  };

  const handleApply = () => {
    if (mode === 'use') {
      const amount = Number(usedAmount);
      if (!amount || amount <= 0 || !remain) return;
      if (remain.quantity <= 0) {
        removeItem(`${item.name}을(를) 모두 사용했어요.\n목록에서 삭제할까요?`, true);
        return;
      }
      updateIngredient(item.id, { quantity: remain.quantity, unit: remain.unit });
      notify(`${item.name} ${roundQty(amount)}${usedUnit} 사용 → 남은 양 ${remain.quantity}${remain.unit}`);
      onClose();
      return;
    }

    const qty = roundQty(Number(editQty));
    if (!(qty > 0)) {
      removeItem(`남은 양을 0으로 하면 ${item.name}이(가) 목록에서 삭제돼요.\n삭제할까요?`, true);
      return;
    }
    updateIngredient(item.id, { quantity: qty, unit: editUnit });
    notify(`${item.name} 수량을 ${qty}${editUnit}(으)로 바꿨어요.`);
    onClose();
  };

  const applyDisabled = mode === 'use'
    ? !(Number(usedAmount) > 0) || !remain
    : editQty === '' || Number(editQty) < 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] bg-black/60 flex items-end sm:items-center justify-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${item.name} 수량 조절`}
        className="bg-white w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl p-4 space-y-4 shadow-2xl pb-[max(1rem,env(safe-area-inset-bottom))] sheet-safe-bottom"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-800 truncate">{item.name}</h3>
            <p className="text-sm text-slate-500">
              지금 보관량 <strong className="text-slate-800">{item.quantity}{item.unit}</strong>
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="닫기"
            className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl" role="tablist">
          {[['use', '사용한 양 빼기'], ['edit', '남은 양 수정']].map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={mode === id}
              onClick={() => setMode(id)}
              className={`py-2.5 rounded-lg text-sm font-bold cursor-pointer ${
                mode === id ? 'bg-white text-light-primary shadow-xs' : 'text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === 'use' ? (
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-600">사용한 양</label>
            <div className="flex gap-2">
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step={defaultStep(usedUnit)}
                value={usedAmount}
                onChange={(e) => setUsedAmount(e.target.value)}
                className="flex-1 min-w-0 px-3 py-3 text-lg font-bold border border-slate-300 rounded-xl focus:outline-none focus:border-light-primary"
              />
              <select
                value={usedUnit}
                onChange={(e) => setUsedUnit(e.target.value)}
                disabled={unitOptions.length === 1}
                aria-label="사용한 양 단위"
                className="w-24 px-2 py-3 text-base border border-slate-300 rounded-xl bg-white disabled:bg-slate-50"
              >
                {unitOptions.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {quickAmounts.map(n => (
                <button
                  key={n}
                  onClick={() => setUsedAmount(n)}
                  className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-sm font-semibold text-slate-700 cursor-pointer"
                >
                  {n}{usedUnit}
                </button>
              ))}
              <button
                onClick={() => {
                  setUsedUnit(item.unit);
                  setUsedAmount(item.quantity);
                }}
                className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-sm font-semibold text-slate-700 cursor-pointer"
              >
                전부
              </button>
            </div>
            <p className={`text-sm rounded-lg px-3 py-2 ${remain && remain.quantity === 0 ? 'bg-rose-50 text-rose-700' : 'bg-mint-surface text-emerald-800'}`}>
              {remain
                ? remain.quantity === 0
                  ? '모두 사용하게 돼요. 적용하면 목록에서 삭제할지 물어볼게요.'
                  : <>사용 후 남는 양: <strong>{remain.quantity}{remain.unit}</strong></>
                : '이 단위로는 계산할 수 없어요.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600">남은 양</label>
            <div className="flex gap-2">
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={editQty}
                onChange={(e) => setEditQty(e.target.value)}
                className="flex-1 min-w-0 px-3 py-3 text-lg font-bold border border-slate-300 rounded-xl focus:outline-none focus:border-light-primary"
              />
              <select
                value={editUnit}
                onChange={(e) => setEditUnit(e.target.value)}
                aria-label="남은 양 단위"
                className="w-24 px-2 py-3 text-base border border-slate-300 rounded-xl bg-white"
              >
                {(UNITS.includes(item.unit) ? UNITS : [item.unit, ...UNITS]).map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button
            onClick={() => removeItem(`${item.name}을(를) 냉장고에서 완전히 삭제할까요?\n삭제하면 되돌릴 수 없어요.`)}
            className="h-12 px-4 rounded-xl border border-rose-300 text-rose-600 text-sm font-bold hover:bg-rose-50 cursor-pointer flex items-center gap-1 shrink-0"
          >
            <span className="material-symbols-outlined text-base">delete</span>
            삭제
          </button>
          <button
            onClick={handleApply}
            disabled={applyDisabled}
            className="flex-1 h-12 rounded-xl bg-light-primary text-white text-base font-bold hover:opacity-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            적용
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
