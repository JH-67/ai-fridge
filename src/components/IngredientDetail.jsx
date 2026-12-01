import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { getExpiryStatus, formatDate } from '../utils/dateUtils';
import { STORAGE_TYPES, UNITS } from '../data/constants';
import CategoryOptions from './CategoryOptions';
import QuantitySheet from './QuantitySheet';
import FoodThumb from './FoodThumb';
import IconPicker from './IconPicker';

export default function IngredientDetail() {
  const {
    ingredients,
    selectedIngredientId,
    setSelectedIngredientId,
    updateIngredient,
    deleteIngredient,
    finishIngredients,
    toggleFavorite,
    setCurrentTab,
    setToastMessage,
    isPinnedFrequent,
    pinFrequentItems,
    unpinFrequentItem
  } = useApp();

  const item = ingredients.find(i => i.id === selectedIngredientId);

  const [isEditing, setIsEditing] = useState(false);
  const [alsoShopping, setAlsoShopping] = useState(false);
  const [showQuantitySheet, setShowQuantitySheet] = useState(false);
  const [showIconPicker, setShowIconPicker] = useState(false);

  // 편집 폼 상태
  const [name, setName] = useState(item?.name || '');
  const [category, setCategory] = useState(item?.category || '채소류');
  const [storage, setStorage] = useState(item?.storage || '냉장실');
  const [quantity, setQuantity] = useState(item?.quantity || 1);
  const [unit, setUnit] = useState(item?.unit || '개');
  const [expiryDate, setExpiryDate] = useState(item?.expiryDate || '');
  const [memo, setMemo] = useState(item?.memo || '');

  if (!item) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
        <p className="text-slate-600 text-sm">선택한 식재료를 찾을 수 없습니다.</p>
        <button
          onClick={() => setCurrentTab('dashboard')}
          className="px-4 py-2 bg-light-primary text-white rounded-lg text-xs font-bold"
        >
          대시보드로 돌아가기
        </button>
      </div>
    );
  }

  const { label, badgeClass } = getExpiryStatus(item.expiryDate);

  const handleSaveEdit = (e) => {
    e.preventDefault();
    updateIngredient(item.id, {
      name,
      category,
      storage,
      quantity: Number(quantity) || 1,
      unit,
      expiryDate,
      memo
    });
    setIsEditing(false);
  };

  // 잘못 넣은 것: 기록 없이 삭제
  const handleDelete = () => {
    if (window.confirm(`'${item.name}'을(를) 기록 없이 삭제할까요?\n(다 먹었거나 버렸다면 아래 '다 먹었어요 / 버렸어요'를 눌러 주세요. 한 달 리포트에 들어가요.)`)) {
      deleteIngredient(item.id);
    }
  };

  // 자주 사는 재료로 고정 / 빼기 (장보기·직접 입력 화면의 버튼에 맨 앞으로 나옴)
  const pinned = isPinnedFrequent(item.name);
  const togglePinned = () => {
    if (pinned) unpinFrequentItem(item.name);
    else pinFrequentItems([item]);
    setToastMessage(pinned ? `${item.name}을(를) 자주 사는 재료에서 뺐어요.` : `${item.name}을(를) 자주 사는 재료로 등록했어요.`);
    setTimeout(() => setToastMessage(null), 2500);
  };

  // 다 먹음 / 버림: 한 달 리포트용 기록을 남기고 냉장고에서 뺌
  const handleFinish = (type) => {
    const name = item.name;
    finishIngredients([item.id], type, { toShopping: alsoShopping });
    setToastMessage(`${name}: ${type === 'eaten' ? '다 먹음' : '버림'}으로 기록했어요.${alsoShopping ? ' 장보기 목록에도 넣었어요.' : ''}`);
    setTimeout(() => setToastMessage(null), 3000);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* 상단 액션 바 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          onClick={() => {
            setSelectedIngredientId(null);
            setCurrentTab('dashboard');
          }}
          className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-light-primary cursor-pointer whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-base">arrow_back</span>
          <span>목록으로</span>
        </button>

        <div className="flex flex-wrap items-center justify-end gap-1.5 [&>button]:whitespace-nowrap">
          <button
            onClick={() => toggleFavorite(item.id)}
            aria-pressed={!!item.favorite}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${item.favorite ? "border-yellow-300 bg-yellow-50 text-yellow-700" : "border-slate-300 text-slate-700 hover:bg-slate-50"}`}
          >
            <span className="material-symbols-outlined text-sm" style={item.favorite ? { fontVariationSettings: "'FILL' 1" } : undefined}>star</span>
            <span>{item.favorite ? "즐겨찾기됨" : "즐겨찾기"}</span>
          </button>
          <button
            onClick={togglePinned}
            aria-pressed={pinned}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${pinned ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-slate-300 text-slate-700 hover:bg-slate-50"}`}
          >
            <span className="material-symbols-outlined text-sm" style={pinned ? { fontVariationSettings: "'FILL' 1" } : undefined}>shopping_basket</span>
            <span>{pinned ? "자주 사는 재료" : "자주 사요"}</span>
          </button>
          {!isEditing && (
            <button
              onClick={() => {
                // 수량 조절 창 등으로 바뀐 '지금 값'으로 수정 칸을 채움 (예전 값으로 덮어쓰지 않도록)
                setName(item.name || '');
                setCategory(item.category || '채소류');
                setStorage(item.storage || '냉장실');
                setQuantity(item.quantity || 1);
                setUnit(item.unit || '개');
                setExpiryDate(item.expiryDate || '');
                setMemo(item.memo || '');
                setIsEditing(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">edit</span>
              <span>수정</span>
            </button>
          )}
          <button
            onClick={handleDelete}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm">delete</span>
            <span>삭제</span>
          </button>
        </div>
      </div>

      {/* 메인 카드 */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
        {isEditing ? (
          <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
            <h3 className="text-base font-bold text-slate-800 border-b pb-2">식재료 정보 수정</h3>

            <div>
              <label className="block text-slate-600 font-bold mb-1">식재료 이름</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-light-primary text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 font-bold mb-1">카테고리</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                >
                  <CategoryOptions current={category} />
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-bold mb-1">보관 장소</label>
                <select
                  value={storage}
                  onChange={(e) => setStorage(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                >
                  {STORAGE_TYPES.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 font-bold mb-1">수량</label>
                <input
                  type="number"
                  min="0.1"
                  step="any"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-bold mb-1">단위</label>
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                >
                  {UNITS.map(u => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-slate-600 font-bold mb-1">소비기한</label>
              <input
                type="date"
                required
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-slate-600 font-bold mb-1">메모</label>
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-3.5 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-600 hover:bg-slate-50"
              >
                취소
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-light-primary text-white rounded-lg font-bold hover:opacity-95 shadow-xs"
              >
                수정 완료
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-5">
            {/* 상단 정보 (object-fit: contain) */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              {/* 그림을 누르면 직접 고르기 */}
              <button
                type="button"
                onClick={() => setShowIconPicker(true)}
                className="relative shrink-0 cursor-pointer rounded-2xl focus:outline-none focus:ring-2 focus:ring-light-primary"
                title="그림 바꾸기"
              >
                <FoodThumb item={item} size="lg" />
                <span className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-white border border-slate-200 shadow flex items-center justify-center">
                  <span className="material-symbols-outlined text-base text-slate-600">edit</span>
                </span>
              </button>

              <div className="space-y-1.5 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${badgeClass}`}>
                    {label}
                  </span>
                  <span className="text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                    {item.category}
                  </span>
                </div>

                <h2 className="text-xl sm:text-2xl font-bold text-slate-800">{item.name}</h2>
                <p className="text-xs text-slate-500">
                  보관 장소: <strong className="text-slate-700">{item.storage || "냉장실"}</strong>
                </p>
              </div>
            </div>

            {/* 정보 그리드 */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <span className="text-slate-400 block mb-0.5">수량</span>
                <span className="text-base font-bold text-slate-800">
                  {item.quantity} <span className="text-xs font-normal text-slate-500">{item.unit}</span>
                </span>
              </div>

              <div>
                <span className="text-slate-400 block mb-0.5">소비기한</span>
                <span className="text-sm font-bold text-slate-800">
                  {formatDate(item.expiryDate)}
                </span>
              </div>

              <div className="col-span-2 sm:col-span-1">
                <span className="text-slate-400 block mb-0.5">등록일</span>
                <span className="text-xs text-slate-600">
                  {formatDate(item.createdAt?.split("T")[0]) || "최근"}
                  {item.addedBy && <> · <strong className="text-slate-700">{item.addedBy}</strong> 등록</>}
                </span>
              </div>
            </div>

            {item.memo && (
              <div className="p-3 rounded-lg bg-emerald-50/50 border border-emerald-200/60 text-xs text-emerald-900 flex items-start gap-1.5">
                <span className="material-symbols-outlined text-base text-light-primary">notes</span>
                <div>
                  <span className="font-bold block mb-0.5">식재료 메모:</span>
                  <span>{item.memo}</span>
                </div>
              </div>
            )}

            {/* 사용량 조절 */}
            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5">
              <div>
                <h4 className="font-bold text-slate-800 text-xs sm:text-sm flex items-center gap-1">
                  <span className="material-symbols-outlined text-light-primary text-base">soup_kitchen</span>
                  식재료 사용 및 수량 차감
                </h4>
                <p className="text-[11px] text-slate-400">
                  예) 우유 1L 중 200ml 사용 → 800ml, 달걀 10개 중 2개 사용 → 8개. 모두 사용하면 삭제할지 물어봐요.
                </p>
              </div>

              <button
                onClick={() => setShowQuantitySheet(true)}
                className="w-full h-12 bg-light-primary text-white rounded-xl text-sm font-bold hover:opacity-95 shadow-xs cursor-pointer flex items-center justify-center gap-1"
              >
                <span className="material-symbols-outlined text-base">tune</span>
                <span>사용한 양 빼기 · 수량 수정</span>
              </button>
            </div>

            {/* 다 먹음 / 버림 */}
            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5">
              <div>
                <h4 className="font-bold text-slate-800 text-xs sm:text-sm flex items-center gap-1">
                  <span className="material-symbols-outlined text-light-primary text-base">task_alt</span>
                  다 먹었거나 버렸나요?
                </h4>
                <p className="text-[11px] text-slate-400">냉장고에서 빼면서 기록해요. 장보기 탭의 한 달 리포트에서 버린 식재료 수를 볼 수 있어요.</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handleFinish('eaten')}
                  className="h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-bold cursor-pointer flex items-center justify-center gap-1 hover:bg-emerald-100"
                >
                  <span className="material-symbols-outlined text-base">restaurant</span>
                  다 먹었어요
                </button>
                <button
                  onClick={() => handleFinish('discarded')}
                  className="h-11 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-bold cursor-pointer flex items-center justify-center gap-1 hover:bg-rose-100"
                >
                  <span className="material-symbols-outlined text-base">delete_sweep</span>
                  버렸어요
                </button>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input type="checkbox" checked={alsoShopping} onChange={(e) => setAlsoShopping(e.target.checked)} className="w-4 h-4 accent-emerald-600" />
                장보기 목록에도 넣기 (다시 사야 할 때)
              </label>
            </div>
          </div>
        )}
      </div>
      {showQuantitySheet && <QuantitySheet item={item} onClose={() => setShowQuantitySheet(false)} />}
      {showIconPicker && <IconPicker item={item} onClose={() => setShowIconPicker(false)} />}
    </div>
  );
}
