import React, { useState, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { STORAGE_TYPES, UNITS } from '../data/constants';
import CategoryOptions from './CategoryOptions';
import { compressImage, THUMBNAIL_IMAGE } from '../utils/imageUtils';
import { localDateStr, estimateExpiryDate } from '../utils/scanUtils';
import ExpiryPhotoButton from './ExpiryPhotoButton';

// 오늘부터 N일 뒤 (기기 시간 기준)
const daysFromToday = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return localDateStr(d);
};

export default function RegisterForm() {
  const { addDraft, setCurrentTab, setToastMessage, frequentItems } = useApp();
  const nameInputRef = useRef(null);

  const quickAdd = (f) => {
    const storage = f.storage || (['가공식품', '곡류/잡곡', '양념/소스'].includes(f.category) ? '실온보관' : '냉장실');
    addDraft({
      name: f.name,
      category: f.category || '기타',
      storage,
      quantity: 1,
      unit: f.unit || '개',
      expiryDate: estimateExpiryDate(f.name, f.category || '기타', storage),
      imageUrl: '',
      memo: '자주 사는 재료로 등록 (소비기한 추정)'
    });
    setToastMessage(`${f.name}을(를) 등록 대기 목록에 담았어요. 아래에서 수량·날짜를 확인해 주세요.`);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const [name, setName] = useState('');
  const [category, setCategory] = useState('채소류');
  const [storage, setStorage] = useState('냉장실');
  const [quantity, setQuantity] = useState(1);
  const [unit, setUnit] = useState('개');
  const [expiryDate, setExpiryDate] = useState(() => daysFromToday(7));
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

    // 바로 등록하지 않고 아래 '등록 대기 목록'에 담습니다. (여러 개를 연속으로 입력한 뒤 한 번에 등록)
    addDraft({
      name: name.trim(),
      category,
      storage,
      quantity: Number(quantity) > 0 ? Number(quantity) : 1,
      unit,
      expiryDate,
      imageUrl: imageUrl || '',
      memo: memo.trim()
    });
    setToastMessage(`${name.trim()}을(를) 등록 대기 목록에 담았어요.`);
    setTimeout(() => setToastMessage(null), 2500);

    // 다음 식재료를 바로 입력할 수 있도록 이름·수량·사진·메모만 비우고, 카테고리·보관 장소·단위는 유지
    setName('');
    setQuantity(1);
    setImageUrl('');
    setImagePreview('');
    setMemo('');
    setExpiryDate(daysFromToday(7));
    nameInputRef.current?.focus();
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
            입력한 식재료는 아래 목록에 담기고, 여러 개를 담은 뒤 한 번에 등록할 수 있어요.
          </p>
        </div>
      </div>

      {/* 자주 사는 재료: 한 번 누르면 등록 대기 목록에 바로 담김 (보통 보관 기간으로 소비기한 추정) */}
      {frequentItems.length > 0 && (
        <div>
          <p className="text-[11px] font-bold text-slate-600 mb-1.5">자주 사는 재료 (눌러서 바로 담기)</p>
          <div className="flex flex-wrap gap-1.5">
            {frequentItems.slice(0, 10).map(f => (
              <button
                key={f.name}
                type="button"
                onClick={() => quickAdd(f)}
                className={`px-2.5 py-1.5 rounded-full border text-xs hover:border-light-primary cursor-pointer ${f.pinned ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-slate-50 text-slate-700'}`}
              >
                {f.pinned ? '★' : '+'} {f.name}
              </button>
            ))}
          </div>
        </div>
      )}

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
            ref={nameInputRef}
            placeholder="예: 완숙 토마토, 우유, 찌개용 두부"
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
              <CategoryOptions current={category} />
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
                  onClick={() => setExpiryDate(daysFromToday(days))}
                  className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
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
          <div className="mt-2">
            <ExpiryPhotoButton onDate={(date) => setExpiryDate(date)} />
          </div>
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
            className="px-4 py-3 rounded-lg border border-slate-300 text-slate-600 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
          >
            홈으로
          </button>
          <button
            type="submit"
            className="px-5 py-3 rounded-lg bg-light-primary text-white text-sm font-bold hover:opacity-95 shadow-xs cursor-pointer flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-base">playlist_add</span>
            목록에 담기
          </button>
        </div>
      </form>
    </div>
  );
}
