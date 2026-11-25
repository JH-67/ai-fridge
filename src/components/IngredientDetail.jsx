import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { getExpiryStatus, formatDate } from '../utils/dateUtils';
import { CATEGORIES, STORAGE_TYPES, UNITS } from '../data/constants';

export default function IngredientDetail() {
  const {
    ingredients,
    selectedIngredientId,
    setSelectedIngredientId,
    updateIngredient,
    deleteIngredient,
    consumeIngredient,
    setCurrentTab
  } = useApp();

  const item = ingredients.find(i => i.id === selectedIngredientId);

  const [isEditing, setIsEditing] = useState(false);
  const [useAmount, setUseAmount] = useState(1);

  // Edit form state
  const [name, setName] = useState(item?.name || '');
  const [category, setCategory] = useState(item?.category || 'Vegetables');
  const [storage, setStorage] = useState(item?.storage || 'Refrigerator');
  const [quantity, setQuantity] = useState(item?.quantity || 1);
  const [unit, setUnit] = useState(item?.unit || 'pcs');
  const [expiryDate, setExpiryDate] = useState(item?.expiryDate || '');
  const [memo, setMemo] = useState(item?.memo || '');

  if (!item) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
        <p className="text-slate-600 text-sm">?좏깮???앹옱猷뚮? 李얠쓣 ???놁뒿?덈떎.</p>
        <button
          onClick={() => setCurrentTab('dashboard')}
          className="px-4 py-2 bg-light-primary text-white rounded-lg text-xs font-bold"
        >
          ??쒕낫?쒕줈 ?뚯븘媛湲?        </button>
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

  const handleConsume = () => {
    const amount = Number(useAmount) || 1;
    consumeIngredient(item.id, amount);
  };

  const handleDelete = () => {
    if (window.confirm(`'${item.name}' ?앹옱猷뚮? ?됱옣怨좎뿉????젣?섏떆寃좎뒿?덇퉴?`)) {
      deleteIngredient(item.id);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => {
            setSelectedIngredientId(null);
            setCurrentTab('dashboard');
          }}
          className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-light-primary cursor-pointer"
        >
          <span className="material-symbols-outlined text-base">arrow_back</span>
          <span>Back to list</span>
        </button>

        <div className="flex items-center gap-2">
          {!isEditing && (
            <button
              onClick={() => setIsEditing(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">edit</span>
              <span>Edit</span>
            </button>
          )}
          <button
            onClick={handleDelete}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm">delete</span>
            <span>Delete</span>
          </button>
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
        {isEditing ? (
          <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
            <h3 className="text-base font-bold text-slate-800 border-b pb-2">Edit Ingredient Information</h3>

            <div>
              <label className="block text-slate-600 font-bold mb-1">Ingredient Name</label>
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
                <label className="block text-slate-600 font-bold mb-1">遺꾨쪟</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                >
                  {CATEGORIES.filter(c => c !== '?꾩껜').map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-bold mb-1">蹂닿? ?μ냼</label>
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
                <label className="block text-slate-600 font-bold mb-1">?섎웾</label>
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
                <label className="block text-slate-600 font-bold mb-1">?⑥쐞</label>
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
              <label className="block text-slate-600 font-bold mb-1">?뚮퉬湲고븳</label>
              <input
                type="date"
                required
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-slate-600 font-bold mb-1">硫붾え</label>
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
                痍⑥냼
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-light-primary text-white rounded-lg font-bold hover:opacity-95 shadow-xs"
              >
                ????꾨즺
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-5">
            {/* Top Info with object-fit: contain to prevent crop/distortion */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0 p-1.5 shadow-xs">
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="material-symbols-outlined text-4xl text-slate-300">restaurant</span>
                )}
              </div>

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
                  Storage Location: <strong className="text-slate-700">{item.storage || "Refrigerator"}</strong>
                </p>
              </div>
            </div>

            {/* Info Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <span className="text-slate-400 block mb-0.5">Quantity</span>
                <span className="text-base font-bold text-slate-800">
                  {item.quantity} <span className="text-xs font-normal text-slate-500">{item.unit}</span>
                </span>
              </div>

              <div>
                <span className="text-slate-400 block mb-0.5">Expiration Date</span>
                <span className="text-sm font-bold text-slate-800">
                  {formatDate(item.expiryDate)}
                </span>
              </div>

              <div className="col-span-2 sm:col-span-1">
                <span className="text-slate-400 block mb-0.5">Date Added</span>
                <span className="text-xs text-slate-600">
                  {formatDate(item.createdAt?.split("T")[0]) || "Recently"}
                </span>
              </div>
            </div>

            {item.memo && (
              <div className="p-3 rounded-lg bg-emerald-50/50 border border-emerald-200/60 text-xs text-emerald-900 flex items-start gap-1.5">
                <span className="material-symbols-outlined text-base text-light-primary">notes</span>
                <div>
                  <span className="font-bold block mb-0.5">Ingredient Memo:</span>
                  <span>{item.memo}</span>
                </div>
              </div>
            )}

            {/* Consume/Use Controller */}
            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5">
              <div>
                <h4 className="font-bold text-slate-800 text-xs sm:text-sm flex items-center gap-1">
                  <span className="material-symbols-outlined text-light-primary text-base">soup_kitchen</span>
                  Ingredient Usage and Quantity Adjustment
                </h4>
                <p className="text-[11px] text-slate-400">
                  The quantity decreases by the amount used. When it reaches zero, the ingredient is automatically removed.
                </p>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                  <button
                    onClick={() => setUseAmount(Math.max(1, useAmount - 1))}
                    className="px-2.5 py-1.5 hover:bg-slate-200 text-slate-600 font-bold"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min="1"
                    max={item.quantity}
                    value={useAmount}
                    onChange={(e) => setUseAmount(Math.max(1, Number(e.target.value)))}
                    className="w-12 text-center text-xs font-bold bg-transparent focus:outline-none"
                  />
                  <button
                    onClick={() => setUseAmount(Math.min(item.quantity, useAmount + 1))}
                    className="px-2.5 py-1.5 hover:bg-slate-200 text-slate-600 font-bold"
                  >
                    +
                  </button>
                </div>

                <button
                  onClick={handleConsume}
                  className="px-4 py-2 bg-light-primary text-white rounded-lg text-xs font-bold hover:opacity-95 shadow-xs cursor-pointer flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-sm">check</span>
                  <span>{useAmount}{item.unit} Use</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
