import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { analyzeIngredientImage } from '../services/geminiService';
import { CATEGORIES, STORAGE_TYPES, UNITS } from '../data/constants';

export default function AiScanner() {
  const { addMultipleIngredients, setCurrentTab, apiKey } = useApp();

  const [imagePreview, setImagePreview] = useState('');
  const [mimeType, setMimeType] = useState('image/jpeg');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('Gemini AI가 사진을 분석하고 있습니다...');
  const [errorMessage, setErrorMessage] = useState('');
  const [detectedItems, setDetectedItems] = useState([]);
  const [isAnalyzed, setIsAnalyzed] = useState(false);

  // 파일 업로드
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setErrorMessage('');
      setMimeType(file.type || 'image/jpeg');
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result);
        setIsAnalyzed(false);
        setDetectedItems([]);
      };
      reader.readAsDataURL(file);
    }
  };

  // 샘플 이미지 선택
  const handleSampleImage = async (url) => {
    setErrorMessage('');
    setImagePreview(url);
    setIsAnalyzed(false);
    setDetectedItems([]);
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      setMimeType(blob.type || 'image/jpeg');
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result);
      };
      reader.readAsDataURL(blob);
    } catch (e) {
      console.warn("샘플 이미지 변환 오류:", e);
    }
  };

  // Gemini Vision AI 분석 실행
  const handleRunAnalysis = async () => {
    if (!imagePreview) {
      setErrorMessage('사진에서 식재료를 분석하려면 사진을 먼저 업로드해 주세요.');
      return;
    }

    setIsLoading(true);
    setLoadingMessage('Gemini AI가 사진을 분석하고 있습니다...');
    setErrorMessage('');

    try {
      const results = await analyzeIngredientImage(imagePreview, mimeType, apiKey, (msg) => {
        setLoadingMessage(msg);
      });

      if (!results || results.length === 0) {
        throw new Error("사진에서 인식 가능한 식재료를 찾지 못했습니다. 다른 사진으로 다시 시도해 보세요.");
      }

      // 결과 포맷팅
      const formatted = results.map(item => {
        let validDate = "";
        if (item.expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(item.expiryDate)) {
          validDate = item.expiryDate;
        } else {
          // 사진에서 소비기한을 인식하지 못한 경우 기본값 7일 후
          const defaultTarget = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
          validDate = defaultTarget.toISOString().split('T')[0];
        }

        return {
          name: item.name || '식재료',
          category: CATEGORIES.includes(item.category) ? item.category : '채소류',
          storage: STORAGE_TYPES.includes(item.storage) ? item.storage : '냉장실',
          quantity: item.quantity || 1,
          unit: UNITS.includes(item.unit) ? item.unit : '개',
          expiryDate: validDate,
          confidence: item.confidence || 90,
          memo: item.memo || 'Gemini AI 자동 인식',
          imageUrl: imagePreview,
          selected: true
        };
      });

      setDetectedItems(formatted);
      setIsAnalyzed(true);
    } catch (err) {
      console.error(err);
      setErrorMessage(
        err.message || '이미지 분석에 실패했습니다. Gemini API 및 네트워크 설정을 확인해 주세요.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleItemFieldChange = (index, field, value) => {
    setDetectedItems(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleToggleSelect = (index) => {
    setDetectedItems(prev => {
      const next = [...prev];
      next[index] = { ...next[index], selected: !next[index].selected };
      return next;
    });
  };

  const handleRegisterConfirmed = () => {
    const toRegister = detectedItems.filter(i => i.selected);
    if (toRegister.length === 0) {
      alert('냉장고에 등록할 식재료를 최소 1가지 이상 선택해 주세요.');
      return;
    }

    addMultipleIngredients(toRegister);
    alert(`성공적으로 ${toRegister.length}가지 식재료를 냉장고에 등록했습니다.`);
    setCurrentTab('dashboard');
  };

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* 제목 */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="p-2 rounded-lg bg-mint-surface text-light-primary border border-sage-tint flex items-center justify-center">
            <span className="material-symbols-outlined text-2xl">photo_camera</span>
          </span>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-800">Gemini AI 식재료 사진 자동 분석</h2>
            <p className="text-xs text-slate-500">
              사진을 업로드하면 식재료 이름, 카테고리, 수량, 소비기한을 자동으로 인식합니다. 확인 후 등록하세요.
            </p>
          </div>
        </div>
        <button
          onClick={() => setCurrentTab('register')}
          className="text-xs font-semibold text-slate-600 hover:text-light-primary border px-2.5 py-1.5 rounded-lg"
        >
          직접 입력
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 왼쪽: 이미지 업로드 & 미리보기 */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">식재료 사진</span>
              {imagePreview && (
                <button
                  onClick={() => {
                    setImagePreview('');
                    setIsAnalyzed(false);
                    setDetectedItems([]);
                  }}
                  className="text-xs text-rose-500 hover:underline"
                >
                  사진 지우기
                </button>
              )}
            </div>

            {/* 미리보기 박스 */}
            <div className="h-60 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50 flex flex-col items-center justify-center overflow-hidden p-2 relative">
              {imagePreview ? (
                <img
                  src={imagePreview}
                  alt="업로드한 식재료 사진"
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-center p-4 space-y-2">
                  <span className="material-symbols-outlined text-4xl text-slate-300">add_a_photo</span>
                  <p className="text-xs font-semibold text-slate-600">사진을 선택하거나 촬영하세요</p>
                  <label className="inline-flex items-center gap-1 px-3 py-1.5 bg-light-primary text-white text-xs font-bold rounded-lg hover:opacity-90 cursor-pointer shadow-xs">
                    <span className="material-symbols-outlined text-sm">cloud_upload</span>
                    <span>사진 선택</span>
                    <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                  </label>
                </div>
              )}
            </div>

            {/* 샘플 이미지 */}
            <div>
              <span className="text-[11px] font-semibold text-slate-400 block mb-1.5">빠른 샘플 이미지:</span>
              <div className="grid grid-cols-3 gap-1.5 text-xs">
                {[
                  { name: "토마토", url: "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=400&auto=format&fit=crop&q=80" },
                  { name: "우유", url: "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400&auto=format&fit=crop&q=80" },
                  { name: "연어", url: "https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=400&auto=format&fit=crop&q=80" }
                ].map((sample, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSampleImage(sample.url)}
                    className="p-1.5 border border-slate-200 rounded-lg text-center hover:border-light-primary bg-slate-50 text-[11px] font-medium"
                  >
                    {sample.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 분석 실행 버튼 */}
          <div className="pt-2 border-t">
            {errorMessage && (
              <div className="mb-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-1.5">
                <span className="material-symbols-outlined text-sm text-error mt-0.5">error</span>
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              onClick={handleRunAnalysis}
              disabled={isLoading || !imagePreview}
              className={`w-full py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer ${
                isLoading || !imagePreview
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  : 'bg-light-primary text-white hover:opacity-95'
              }`}
            >
              {isLoading ? (
                <>
                  <span className="material-symbols-outlined text-base animate-spin">progress_activity</span>
                  <span>{loadingMessage}</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-base">auto_awesome</span>
                  <span>AI 사진 분석 시작 (식재료 인식)</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 오른쪽: 인식 결과 확인 및 수정 */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col justify-between space-y-3">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-bold text-slate-800">
                분석 결과 확인 및 수정
              </h3>
              {isAnalyzed && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-light-primary font-bold">
                  {detectedItems.length}가지 인식
                </span>
              )}
            </div>

            {!isAnalyzed ? (
              <div className="py-16 text-center space-y-2">
                <span className="material-symbols-outlined text-3xl text-slate-300">troubleshoot</span>
                <p className="text-xs text-slate-500">
                  사진을 업로드하고 'AI 사진 분석 시작'을 누르면 결과가 여기에 표시됩니다.
                </p>
                <p className="text-[11px] text-slate-400">
                  식재료 이름, 수량, 소비기한 등을 직접 확인하고 수정할 수 있습니다.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {detectedItems.map((item, index) => (
                  <div
                    key={index}
                    className={`p-3 rounded-lg border transition-all text-xs space-y-2 ${
                      item.selected ? 'border-light-primary bg-mint-surface/20' : 'border-slate-200 opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-1.5 font-bold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.selected}
                          onChange={() => handleToggleSelect(index)}
                          className="w-3.5 h-3.5 text-light-primary rounded"
                        />
                        <span>식재료 #{index + 1}</span>
                      </label>
                      <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded font-bold border border-emerald-200">
                        신뢰도 {item.confidence}%
                      </span>
                    </div>

                    <div>
                      <label className="text-slate-400 block mb-0.5 font-medium">식재료 이름</label>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => handleItemFieldChange(index, 'name', e.target.value)}
                        className="w-full px-2 py-1 border border-slate-200 rounded bg-white font-medium focus:border-light-primary"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-slate-400 block mb-0.5 font-medium">카테고리</label>
                        <select
                          value={item.category}
                          onChange={(e) => handleItemFieldChange(index, 'category', e.target.value)}
                          className="w-full px-2 py-1 border border-slate-200 rounded bg-white focus:border-light-primary"
                        >
                          {CATEGORIES.filter(c => c !== '전체').map(c => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-slate-400 block mb-0.5 font-medium">보관 장소</label>
                        <select
                          value={item.storage}
                          onChange={(e) => handleItemFieldChange(index, 'storage', e.target.value)}
                          className="w-full px-2 py-1 border border-slate-200 rounded bg-white focus:border-light-primary"
                        >
                          {STORAGE_TYPES.map(s => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-slate-400 block mb-0.5 font-medium">수량 / 단위</label>
                        <div className="flex gap-1">
                          <input
                            type="number"
                            min="0.1"
                            value={item.quantity}
                            onChange={(e) => handleItemFieldChange(index, 'quantity', Number(e.target.value))}
                            className="w-14 px-2 py-1 border border-slate-200 rounded bg-white"
                          />
                          <select
                            value={item.unit}
                            onChange={(e) => handleItemFieldChange(index, 'unit', e.target.value)}
                            className="flex-1 px-1.5 py-1 border border-slate-200 rounded bg-white"
                          >
                            {UNITS.map(u => (
                              <option key={u} value={u}>{u}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="text-slate-400 block mb-0.5 font-medium">소비기한</label>
                        <input
                          type="date"
                          value={item.expiryDate}
                          onChange={(e) => handleItemFieldChange(index, 'expiryDate', e.target.value)}
                          className="w-full px-2 py-1 border border-slate-200 rounded bg-white"
                        />
                      </div>
                    </div>

                    {item.memo && (
                      <p className="text-[10px] text-slate-500 bg-white p-1 rounded border border-slate-100">
                        📝 {item.memo}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 확인 등록 버튼 */}
          {isAnalyzed && (
            <div className="pt-2 border-t flex items-center justify-between">
              <span className="text-xs text-slate-500 font-medium">
                선택됨: {detectedItems.filter(i => i.selected).length}가지
              </span>
              <button
                onClick={handleRegisterConfirmed}
                className="px-4 py-2 bg-light-primary text-white rounded-lg text-xs font-bold hover:opacity-95 shadow-xs cursor-pointer flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-sm">check</span>
                <span>확인 완료 후 등록</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
