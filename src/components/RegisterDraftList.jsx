import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { STORAGE_TYPES, UNITS } from '../data/constants';
import CategoryOptions from './CategoryOptions';
import { formatDate } from '../utils/dateUtils';
import { addQty, canConvert } from '../utils/quantityUtils';

const compactName = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();

/**
 * 등록 대기 목록 (직접 입력·바코드 공용)
 * - 담아 둔 식재료를 확인·수정·삭제한 뒤 한 번에 등록
 * - 냉장고에 같은 이름이 있으면: '수량 합치기' 또는 '따로 등록' 선택 (중복 등록 방지)
 */
export default function RegisterDraftList() {
  const {
    draftItems, updateDraft, removeDraft, clearDrafts,
    ingredients, addMultipleIngredients, updateIngredient,
    users, currentUser, setCurrentTab, setToastMessage
  } = useApp();
  const [editingId, setEditingId] = useState(null);

  const fridgeName = users.find(u => u.id === currentUser)?.name || '냉장고';

  // 이름이 같은 기존 식재료 찾기 (소비기한이 빠른 것 우선)
  const findExisting = useMemo(() => {
    const map = {};
    [...ingredients]
      .sort((a, b) => (a.expiryDate || '9999').localeCompare(b.expiryDate || '9999'))
      .forEach(i => {
        const key = compactName(i.name);
        if (key && !map[key]) map[key] = i;
      });
    return (name) => map[compactName(name)] || null;
  }, [ingredients]);

  if (draftItems.length === 0) return null;

  // 대기 목록 안에서 이름이 겹치는 항목
  const nameCounts = draftItems.reduce((acc, d) => {
    const k = compactName(d.name);
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});

  const handleCommit = () => {
    const toAdd = [];
    const totals = {}; // 같은 기존 항목에 여러 번 합칠 때 누적값
    let merged = 0;

    draftItems.forEach(({ draftId, duplicateAction, barcodeSource, ...item }) => {
      const existing = findExisting(item.name);
      const wantsMerge = existing && (duplicateAction || 'merge') === 'merge' && canConvert(item.unit, existing.unit);
      if (wantsMerge) {
        const base = totals[existing.id] || { quantity: existing.quantity, unit: existing.unit };
        const total = addQty(base.quantity, base.unit, item.quantity, item.unit);
        totals[existing.id] = total;
        updateIngredient(existing.id, { quantity: total.quantity, unit: total.unit });
        merged++;
      } else {
        toAdd.push(item);
      }
    });

    if (toAdd.length > 0) addMultipleIngredients(toAdd);
    clearDrafts();
    const parts = [];
    if (toAdd.length) parts.push(`${toAdd.length}가지 새로 등록`);
    if (merged) parts.push(`${merged}가지 수량 합침`);
    setToastMessage(`${fridgeName}: ${parts.join(', ')}`);
    setTimeout(() => setToastMessage(null), 3500);
    setCurrentTab('dashboard');
  };

  return (
    <section className="max-w-xl mx-auto mt-3 bg-white rounded-xl border-2 border-light-primary/40 p-3 sm:p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1">
          <span className="material-symbols-outlined text-light-primary text-lg">playlist_add_check</span>
          등록 대기 목록 <span className="text-light-primary">{draftItems.length}</span>
        </h3>
        <button
          onClick={() => {
            if (window.confirm('등록 대기 목록을 모두 비울까요?')) clearDrafts();
          }}
          className="text-xs font-semibold text-slate-500 hover:text-rose-600 px-2 py-1.5 cursor-pointer"
        >
          모두 비우기
        </button>
      </div>

      <ul className="space-y-2">
        {draftItems.map(d => {
          const existing = findExisting(d.name);
          const mergeable = existing && canConvert(d.unit, existing.unit);
          const action = d.duplicateAction || (mergeable ? 'merge' : 'separate');
          const isEditing = editingId === d.draftId;

          return (
            <li key={d.draftId} className="rounded-lg border border-slate-200 p-2.5 space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="w-11 h-11 rounded-md bg-slate-50 border border-slate-100 flex items-center justify-center overflow-hidden shrink-0">
                  {d.imageUrl ? (
                    <img src={d.imageUrl} alt={d.name} className="w-full h-full object-contain" />
                  ) : (
                    <span className="material-symbols-outlined text-xl text-slate-300">
                      {d.barcode ? 'barcode' : 'restaurant'}
                    </span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-slate-800 truncate">{d.name}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {d.quantity}{d.unit} · {d.storage} · {d.category} · {formatDate(d.expiryDate)}
                    {d.expiryEstimated ? ' (추정)' : ''}
                  </p>
                </div>
                <button
                  onClick={() => setEditingId(isEditing ? null : d.draftId)}
                  aria-label={isEditing ? '수정 닫기' : '수정'}
                  className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-lg">{isEditing ? 'expand_less' : 'edit'}</span>
                </button>
                <button
                  onClick={() => removeDraft(d.draftId)}
                  aria-label="목록에서 빼기"
                  className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-lg">close</span>
                </button>
              </div>

              {nameCounts[compactName(d.name)] > 1 && (
                <p className="text-xs text-amber-700 bg-amber-50 rounded px-2 py-1">
                  대기 목록에 같은 이름이 또 있어요. 중복이면 하나를 빼 주세요.
                </p>
              )}

              {existing && (
                <div className="text-xs bg-sky-50 text-sky-800 rounded-lg px-2.5 py-2 space-y-1.5">
                  <p>냉장고에 이미 있어요: <strong>{existing.name} {existing.quantity}{existing.unit}</strong></p>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => updateDraft(d.draftId, { duplicateAction: 'merge' })}
                      disabled={!mergeable}
                      className={`flex-1 py-1.5 rounded-md font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        action === 'merge' ? 'bg-sky-600 text-white' : 'bg-white border border-sky-200'
                      }`}
                    >
                      수량 합치기
                    </button>
                    <button
                      onClick={() => updateDraft(d.draftId, { duplicateAction: 'separate' })}
                      className={`flex-1 py-1.5 rounded-md font-bold cursor-pointer ${
                        action === 'separate' ? 'bg-sky-600 text-white' : 'bg-white border border-sky-200'
                      }`}
                    >
                      따로 등록
                    </button>
                  </div>
                  {!mergeable && <p className="text-[11px]">단위가 달라서({existing.unit} / {d.unit}) 합칠 수 없어요.</p>}
                </div>
              )}

              {isEditing && (
                <div className="grid grid-cols-2 gap-2 text-sm pt-1">
                  <label className="col-span-2 text-xs text-slate-500">
                    이름
                    <input
                      value={d.name}
                      onChange={(e) => updateDraft(d.draftId, { name: e.target.value })}
                      className="mt-0.5 w-full px-2.5 py-2 border border-slate-200 rounded-lg text-sm text-slate-800"
                    />
                  </label>
                  <label className="text-xs text-slate-500">
                    수량
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="any"
                      value={d.quantity}
                      onChange={(e) => updateDraft(d.draftId, { quantity: e.target.value === '' ? '' : Number(e.target.value) })}
                      className="mt-0.5 w-full px-2.5 py-2 border border-slate-200 rounded-lg text-sm text-slate-800"
                    />
                  </label>
                  <label className="text-xs text-slate-500">
                    단위
                    <select
                      value={d.unit}
                      onChange={(e) => updateDraft(d.draftId, { unit: e.target.value })}
                      className="mt-0.5 w-full px-2 py-2 border border-slate-200 rounded-lg bg-white text-sm text-slate-800"
                    >
                      {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </label>
                  <label className="text-xs text-slate-500">
                    카테고리
                    <select
                      value={d.category}
                      onChange={(e) => updateDraft(d.draftId, { category: e.target.value })}
                      className="mt-0.5 w-full px-2 py-2 border border-slate-200 rounded-lg bg-white text-sm text-slate-800"
                    >
                      <CategoryOptions current={d.category} />
                    </select>
                  </label>
                  <label className="text-xs text-slate-500">
                    보관 장소
                    <select
                      value={d.storage}
                      onChange={(e) => updateDraft(d.draftId, { storage: e.target.value })}
                      className="mt-0.5 w-full px-2 py-2 border border-slate-200 rounded-lg bg-white text-sm text-slate-800"
                    >
                      {STORAGE_TYPES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </label>
                  <label className="col-span-2 text-xs text-slate-500">
                    소비기한
                    <input
                      type="date"
                      value={d.expiryDate}
                      onChange={(e) => updateDraft(d.draftId, { expiryDate: e.target.value, expiryEstimated: false })}
                      className="mt-0.5 w-full px-2.5 py-2 border border-slate-200 rounded-lg text-sm text-slate-800"
                    />
                  </label>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <button
        onClick={handleCommit}
        disabled={draftItems.some(d => !String(d.name).trim() || !(Number(d.quantity) > 0))}
        className="w-full h-12 rounded-xl bg-light-primary text-white text-base font-bold hover:opacity-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1"
      >
        <span className="material-symbols-outlined">kitchen</span>
        {fridgeName}에 {draftItems.length}가지 등록
      </button>
    </section>
  );
}
