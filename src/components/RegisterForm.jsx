import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { CATEGORIES, STORAGE_TYPES, UNITS } from '../data/constants';
import { compressImage, THUMBNAIL_IMAGE } from '../utils/imageUtils';

export default function RegisterForm() {
  const { addIngredient, setCurrentTab } = useApp();

  const [name, setName] = useState('');
  const [category, setCategory] = useState('채소류');
  const [storage, setStorage] = useState('냉장실');
  const [quantity, setQuantity] = useState(1);
  const [unit, setUnit] = useState('개');
  const [expiryDate, setExpiryDate] = useState(() => {
    const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    return d.toISOString().split('T')[0];
  });
  const [imageUrl, setImageUrl] = useState('');
  const [memo, setMemo] = useState('');
  const [imagePreview, setImagePreview] = useState('');

  const handleImageFileChange = async (e) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      // 큰 사진을 그대로 저장하면 브라우저 저장 공간이 부족해지므로 작게 줄여서 저장
      const small = await compressImage(file, THUMBNAIL_IMAGE);
      setImagePreview(small);
      setImageUrl(small);
    } catch (err) {
      console.warn('사진 변환 오류:', err);
      alert(err.message || '사진을 불러오지 못했습니다. 다른 사진으로 다시 시도해 주세요.');
    }
    input.value = '';
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) {
      alert('식재료 이름을 입력해 주세요.');
      return;
    }

    addIngredient({
      name: name.trim(),
      category,
      storage,
      quantity: Number(quantity) || 1,
      unit,
      expiryDate,
      imageUrl: imageUrl || '',
      memo: memo.trim()
    });

    setCurrentTab('dashboard');
  };

  return (
    <div className="max-w-xl mx-auto bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
      <div className="flex items-center justify-between border-b pb-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-800 flex items-center gap-1.5">
            <span className="material-symbols-outlined text-light-primary text-xl">add_circle</span>
            식재료 직접 등록
          </h2>
          <p className="text-xs text-slate-500">
            구입한 식재료의 보관 정보와 소비기한을 입력하세요.
          </p>
        </div>
        <button
          onClick={() => setCurrentTab('scanner')}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-mint-surface text-light-primary border border-sage-tint text-xs font-bold hover:bg-sage-tint cursor-pointer"
        >
          <span className="material-symbols-outlined text-base">photo_camera</span>
          <span>AI 사진 분석</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Photo Upload with object-fit: contain */}
        <div>
          <label className="block text-slate-700 font-bold mb-1.5">
            식재료 사진 (선택)
          </label>
          <div className="flex items-center gap-3">
            <div className="w-20 h-20 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0 relative p-1">
              {imagePreview ? (
                <>
                  <img src={imagePreview} alt="미리보기" className="w-full h-full object-contain" />
                  <button
                    type="button"
                    onClick={() => {
                      setImagePreview('');
                      setImageUrl('');
                    }}
                    className="absolute inset-0 bg-black/40 text-white flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity"
                  >
                    <span className="material-symbols-outlined text-lg">delete</span>
                  </button>
                </>
              ) : (
                <span className="material-symbols-outlined text-2xl text-slate-300">add_photo_alternate</span>
              )}
            </div>
            <div className="space-y-1.5 flex-1">
              <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer transition-colors">
                <span className="material-symbols-outlined text-sm">upload_file</span>
                <span>사진 선택</span>
                <input type="file" accept="image/*" onChange={handleImageFileChange} className="hidden" />
              </label>
              <input
                type="url"
                placeholder="또는 이미지 웹 URL 입력"
                value={imageUrl.startsWith('data:') ? '' : imageUrl}
                onChange={(e) => {
                  setImageUrl(e.target.value);
                  setImagePreview(e.target.value);
                }}
                className="w-full px-2.5 py-1 text-[11px] border border-slate-200 rounded-lg focus:outline-none focus:border-light-primary"
              />
            </div>
          </div>
        </div>

        {/* Name */}
        <div>
          <label className="block text-slate-700 font-bold mb-1">
            식재료 이름 <span className="text-error">*</span>
          </label>
          <input
            type="text"
            required
            placeholder="예: 완숙 토마토, 서울우유, 찌개용 두부"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-light-primary"
          />
        </div>

        {/* Category & Storage */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-slate-700 font-bold mb-1">카테고리</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
            >
              {CATEGORIES.filter(c => c !== '전체').map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">보관 장소</label>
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

        {/* Quantity & Unit */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-slate-700 font-bold mb-1">수량</label>
            <input
              type="number"
              min="0.1"
              step="any"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">단위</label>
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

        {/* Expiry Date */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-slate-700 font-bold">
              소비기한 <span className="text-error">*</span>
            </label>
            <div className="flex gap-1 text-[10px]">
              {[3, 7, 14, 30].map(days => (
                <button
                  type="button"
                  key={days}
                  onClick={() => {
                    const target = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
                    setExpiryDate(target.toISOString().split('T')[0]);
                  }}
                  className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                >
                  +{days}일
                </button>
              ))}
            </div>
          </div>
          <input
            type="date"
            required
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
          />
        </div>

        {/* Memo */}
        <div>
          <label className="block text-slate-700 font-bold mb-1">메모 (선택)</label>
          <input
            type="text"
            placeholder="예: 찌개용, 개봉 후 즉시 섭취"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
          />
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t">
          <button
            type="button"
            onClick={() => setCurrentTab('dashboard')}
            className="px-4 py-2 rounded-lg border border-slate-300 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
          >
            취소
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-light-primary text-white font-bold hover:opacity-95 shadow-xs cursor-pointer"
          >
            등록 완료
          </button>
        </div>
      </form>
    </div>
  );
}
