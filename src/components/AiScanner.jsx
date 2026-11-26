import React, { useState, useRef, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { analyzeIngredientImage } from '../services/geminiService';
import { CATEGORIES, STORAGE_TYPES, UNITS } from '../data/constants';
import { compressImage, ANALYSIS_IMAGE, THUMBNAIL_IMAGE } from '../utils/imageUtils';
import { normalizeScannedItem } from '../utils/scanUtils';

const compactName = (s) => String(s || '').replace(/\s+/g, '');

export default function AiScanner() {
  const { addMultipleIngredients, setCurrentTab, apiKey, ingredients, setToastMessage } = useApp();
  const resultRef = useRef(null);

  // 이미 냉장고에 있는 식재료 이름 → 수량 (중복 등록 안내용)
  const existingByName = useMemo(() => {
    const map = {};
    ingredients.forEach(i => {
      const key = compactName(i.name);
      if (!key) return;
      map[key] = map[key] ? `${map[key]}, ${i.quantity}${i.unit}` : `${i.quantity}${i.unit}`;
    });
    return map;
  }, [ingredients]);

  const [imagePreview, setImagePreview] = useState(''); // AI 분석용 (줄인 사진)
  const [thumbnail, setThumbnail] = useState(''); // 냉장고 목록에 저장할 작은 사진
  const [mimeType, setMimeType] = useState('image/jpeg');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('Gemini AI가 사진을 분석하고 있습니다...');
  const [errorMessage, setErrorMessage] = useState('');
  const [detectedItems, setDetectedItems] = useState([]);
  const [isAnalyzed, setIsAnalyzed] = useState(false);

  // 사진(파일 또는 Blob)을 작게 줄여서 분석용/썸네일용으로 준비
  const preparePhoto = async (fileOrBlob) => {
    setErrorMessage('');
    setIsAnalyzed(false);
    setDetectedItems([]);
    try {
      const [forAnalysis, forThumbnail] = await Promise.all([
        compressImage(fileOrBlob, ANALYSIS_IMAGE),
        compressImage(fileOrBlob, THUMBNAIL_IMAGE)
      ]);
      setImagePreview(forAnalysis);
      setThumbnail(forThumbnail);
      setMimeType('image/jpeg'); // 줄인 사진은 항상 JPEG
    } catch (err) {
      console.warn('사진 변환 오류:', err);
      setImagePreview('');
      setThumbnail('');
      setErrorMessage(err.message || '사진을 불러오지 못했습니다. 다른 사진으로 다시 시도해 주세요.');
    }
  };

  // 파일 업로드
  const handleFileChange = async (e) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    await preparePhoto(file);
    input.value = ''; // 같은 사진을 다시 선택해도 동작하도록 초기화
  };

  // 샘플 이미지 선택
  const handleSampleImage = async (url) => {
    setErrorMessage('');
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      await preparePhoto(blob);
    } catch (e) {
      console.warn('샘플 이미지 불러오기 오류:', e);
      setErrorMessage('샘플 사진을 불러오지 못했습니다. 인터넷 연결을 확인하거나 직접 사진을 선택해 주세요.');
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

      // 결과 정리: 이름·카테고리·보관 장소·단위·날짜 형식을 앱 형식으로 맞추고,
      // 사진에서 기한을 못 읽었으면 종류별 기본 기간으로 추정 (큰 사진 대신 작은 썸네일만 저장)
      const formatted = results
        .filter(item => item && typeof item === 'object')
        .map(item => normalizeScannedItem(item, thumbnail));

      if (formatted.length === 0) {
        throw new Error('사진에서 인식 가능한 식재료를 찾지 못했습니다. 다른 사진으로 다시 시도해 보세요.');
      }

      setDetectedItems(formatted);
      setIsAnalyzed(true);
      // 스마트폰에서는 결과가 아래에 있으므로 결과 위치로 이동
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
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
      // 사용자가 날짜를 직접 고치면 더 이상 '추정'이 아님
      if (field === 'expiryDate') next[index].expiryEstimated = false;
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

    // 화면용 값(selected)은 빼고 저장합니다. 추정 기한이면 메모에 표시를 남깁니다.
    const cleaned = toRegister.map(({ selected, ...item }) => ({
      ...item,
      name: item.name.trim() || '이름 확인 필요',
      quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1,
      memo: item.expiryEstimated && !String(item.memo).includes('소비기한 추정')
        ? `${item.memo} (소비기한 추정)`
        : item.memo
    }));

    addMultipleIngredients(cleaned);
    setToastMessage(`${cleaned.length}가지 식재료를 냉장고에 등록했어요.`);
    setTimeout(() => setToastMessage(null), 3500);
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
                    setThumbnail('');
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
                <div className="text-center p-4 space-y-2.5">
                  <span className="material-symbols-outlined text-4xl text-slate-300">add_a_photo</span>
                  <p className="text-xs font-semibold text-slate-600">사진을 선택하거나 촬영하세요</p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {/* 스마트폰에서는 바로 카메라가 열립니다 */}
                    <label className="inline-flex items-center gap-1 px-3.5 py-2.5 bg-light-primary text-white text-sm font-bold rounded-lg hover:opacity-90 cursor-pointer shadow-xs">
                      <span className="material-symbols-outlined text-base">photo_camera</span>
                      <span>카메라로 찍기</span>
                      <input type="file" accept="image/*" capture="environment" onChange={handleFileChange} className="hidden" />
                    </label>
                    <label className="inline-flex items-center gap-1 px-3.5 py-2.5 bg-white border border-slate-300 text-slate-700 text-sm font-bold rounded-lg hover:bg-slate-50 cursor-pointer">
                      <span className="material-symbols-outlined text-base">photo_library</span>
                      <span>앨범에서 선택</span>
                      <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                    </label>
                  </div>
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
                <span className="whitespace-pre-line">{errorMessage}</span>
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
        <div ref={resultRef} className="scroll-mt-20 bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col justify-between space-y-3">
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
                        className="w-full px-2 py-1.5 border border-slate-200 rounded bg-white font-medium text-sm focus:border-light-primary"
                      />
                      {existingByName[compactName(item.name)] && (
                        <p className="mt-1 text-[11px] text-sky-700 flex items-center gap-1">
                          <span className="material-symbols-outlined text-xs">info</span>
                          이미 냉장고에 있어요 ({existingByName[compactName(item.name)]}). 중복이면 선택을 해제하세요.
                        </p>
                      )}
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
                        <label className="text-slate-400 mb-0.5 font-medium flex items-center gap-1">
                          소비기한
                          {item.expiryEstimated && (
                            <span className="px-1 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold whitespace-nowrap">
                              추정
                            </span>
                          )}
                        </label>
                        <input
                          type="date"
                          value={item.expiryDate}
                          onChange={(e) => handleItemFieldChange(index, 'expiryDate', e.target.value)}
                          className={`w-full px-2 py-1 border rounded bg-white ${item.expiryEstimated ? 'border-amber-300' : 'border-slate-200'}`}
                        />
                      </div>
                    </div>

                    {item.expiryEstimated && (
                      <p className="text-[11px] text-amber-700">
                        사진에서 날짜를 읽지 못해 종류별 보통 보관 기간으로 넣었어요. 포장지의 날짜로 고쳐 주세요.
                      </p>
                    )}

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
