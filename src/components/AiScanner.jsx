import React, { useState, useRef, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { analyzeIngredientImage, analyzeReceiptImage, analyzeOrder } from '../services/geminiService';
import { STORAGE_TYPES, UNITS } from '../data/constants';
import CategoryOptions from './CategoryOptions';
import { compressImage, ANALYSIS_IMAGE, THUMBNAIL_IMAGE } from '../utils/imageUtils';
import { normalizeScannedItem, normalizeDate } from '../utils/scanUtils';

// 영수증은 작은 글씨를 읽어야 해서 식재료 사진보다 크게 보냄 (그래도 보통 300~500KB)
const RECEIPT_IMAGE = { maxSize: 1600, quality: 0.85 };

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
  const [scanMode, setScanMode] = useState('food'); // 'food': 식재료 사진 | 'receipt': 영수증 | 'order': 온라인 주문내역
  const [receiptInfo, setReceiptInfo] = useState(null); // { purchaseDate, excluded }
  const [orderText, setOrderText] = useState(''); // 주문내역 화면에서 복사해 붙여 넣은 글
  const isOrder = scanMode === 'order';
  const isReceipt = scanMode === 'receipt' || isOrder; // 주문내역도 영수증처럼 여러 품목을 한 번에 등록

  const changeMode = (mode) => {
    if (mode === scanMode) return;
    setScanMode(mode);
    setOrderText('');
    setImagePreview('');
    setThumbnail('');
    setDetectedItems([]);
    setIsAnalyzed(false);
    setReceiptInfo(null);
    setErrorMessage('');
  };

  // 사진(파일 또는 Blob)을 작게 줄여서 분석용/썸네일용으로 준비
  const preparePhoto = async (fileOrBlob) => {
    setErrorMessage('');
    setIsAnalyzed(false);
    setDetectedItems([]);
    setReceiptInfo(null);
    try {
      const [forAnalysis, forThumbnail] = await Promise.all([
        compressImage(fileOrBlob, isReceipt ? RECEIPT_IMAGE : ANALYSIS_IMAGE),
        isReceipt ? Promise.resolve('') : compressImage(fileOrBlob, THUMBNAIL_IMAGE)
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
    if (!imagePreview && !(isOrder && orderText.trim())) {
      setErrorMessage(isOrder
        ? '주문내역 화면 캡처를 고르거나, 주문내역 글을 복사해 붙여 넣어 주세요.'
        : '사진에서 식재료를 분석하려면 사진을 먼저 업로드해 주세요.');
      return;
    }

    setIsLoading(true);
    setLoadingMessage('Gemini AI가 사진을 분석하고 있습니다...');
    setErrorMessage('');

    try {
      if (isReceipt) {
        const source = isOrder ? '주문내역' : '영수증';
        const { purchaseDate, items } = isOrder
          ? await analyzeOrder({ base64Image: imagePreview, text: orderText }, apiKey, setLoadingMessage)
          : await analyzeReceiptImage(imagePreview, apiKey, setLoadingMessage);
        const baseDate = normalizeDate(purchaseDate);
        const foods = items.filter(it => it && typeof it === 'object' && it.isFood !== false && String(it.name || it.rawName || '').trim());
        if (foods.length === 0) {
          throw new Error(isOrder
            ? (items.length
              ? '주문내역에서 식품을 찾지 못했어요. (생활용품만 있거나 글자가 흐려요) 주문 상세 화면을 다시 캡처해 보세요.'
              : '주문내역을 읽지 못했어요. 상품 이름과 수량이 보이는 주문 상세 화면을 캡처하거나, 주문내역 글을 복사해 붙여 넣어 주세요.')
            : (items.length
              ? '영수증에서 식품을 찾지 못했어요. (생활용품만 있거나 글자가 흐려요) 다른 사진으로 다시 시도해 보세요.'
              : '영수증 글자를 읽지 못했어요. 영수증을 평평하게 펴고, 밝은 곳에서 글자가 크게 나오도록 다시 찍어 주세요.'));
        }
        const formatted = foods.map(it => normalizeScannedItem(
          { ...it, name: it.name || it.rawName, memo: it.rawName ? `${source}: ${it.rawName}` : `${source}으로 등록`, confidence: 80 },
          '',
          { baseDate }
        ));
        setReceiptInfo({ purchaseDate: baseDate, excluded: items.length - foods.length });
        setDetectedItems(formatted);
        setIsAnalyzed(true);
        setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
        return;
      }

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
            <h2 className="text-base sm:text-lg font-bold text-slate-800">
              {isOrder ? '온라인 주문내역으로 한 번에 등록' : isReceipt ? '영수증으로 한 번에 등록' : 'Gemini AI 식재료 사진 자동 분석'}
            </h2>
            <p className="text-xs text-slate-500">
              {isOrder
                ? '쿠팡·마켓컬리 같은 쇼핑몰의 주문내역을 캡처하거나 글을 복사해 넣으면 식품만 골라 이름과 수량을 읽어요.'
                : isReceipt
                ? '장보기 영수증을 찍으면 식품만 골라 이름과 수량을 읽어요. 확인·수정한 뒤 한 번에 등록하세요.'
                : '사진을 업로드하면 식재료 이름, 카테고리, 수량, 소비기한을 자동으로 인식합니다. 확인 후 등록하세요.'}
            </p>
          </div>
        </div>
      </div>

      {/* 식재료 사진 / 영수증 선택 */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl" role="tablist" aria-label="사진 종류">
        {[['food', '식재료 사진', 'nutrition'], ['receipt', '영수증', 'receipt_long'], ['order', '온라인 주문', 'local_shipping']].map(([id, label, icon]) => (
          <button
            key={id}
            role="tab"
            aria-selected={scanMode === id}
            onClick={() => changeMode(id)}
            className={`py-2.5 rounded-lg text-sm font-bold flex items-center justify-center gap-1 cursor-pointer ${scanMode === id ? 'bg-white text-light-primary shadow-xs' : 'text-slate-600'}`}
          >
            <span className="material-symbols-outlined text-base">{icon}</span>
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 왼쪽: 이미지 업로드 & 미리보기 */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">{isOrder ? '주문내역 캡처' : isReceipt ? '영수증 사진' : '식재료 사진'}</span>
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

            {/* 샘플 이미지 (식재료 사진 모드에서만) */}
            {isOrder ? (
              <div className="space-y-2">
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  쇼핑몰 앱의 <strong>주문 목록 → 주문 상세</strong> 화면을 캡처해서 &apos;앨범에서 선택&apos;으로 고르세요. 상품이 많으면 나눠서 캡처해도 돼요.
                </p>
                <label className="block">
                  <span className="text-[11px] font-bold text-slate-600">또는 주문내역 글을 복사해 붙여 넣기</span>
                  <textarea
                    value={orderText}
                    onChange={(e) => { setOrderText(e.target.value); setIsAnalyzed(false); }}
                    rows={4}
                    maxLength={6000}
                    placeholder={'예) 곰곰 국산 콩나물, 300g, 2개\n서울우유 1L 1개 · 12/1 도착'}
                    className="mt-1 w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-light-primary"
                  />
                </label>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  쇼핑몰 계정에 로그인해서 주문을 가져오는 방식은 쓰지 않아요. 직접 고른 캡처나 글만 읽어요.
                </p>
              </div>
            ) : isReceipt ? (
              <p className="text-[11px] text-slate-500 leading-relaxed">
                영수증을 평평하게 펴고, 품목 줄이 잘 보이도록 밝은 곳에서 찍어 주세요. 긴 영수증은 나눠서 찍어도 돼요.
              </p>
            ) : (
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
            )}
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
              disabled={isLoading || !(imagePreview || (isOrder && orderText.trim()))}
              className={`w-full py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer ${
                isLoading || !(imagePreview || (isOrder && orderText.trim()))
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
                  <span>{isOrder ? 'AI 주문내역 읽기 시작' : isReceipt ? 'AI 영수증 읽기 시작' : 'AI 사진 분석 시작 (식재료 인식)'}</span>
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

            {isAnalyzed && receiptInfo && (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2.5 leading-relaxed">
                {receiptInfo.purchaseDate
                  ? <>{isOrder ? '주문(도착)일' : '영수증 구매일'} <strong>{receiptInfo.purchaseDate}</strong>을 기준으로 종류별 보통 보관 기간을 더해 소비기한을 <strong>추정</strong>했어요.</>
                  : <>구매일을 읽지 못해 오늘을 기준으로 소비기한을 <strong>추정</strong>했어요.</>}
                {receiptInfo.excluded > 0 && <> 식품이 아닌 {receiptInfo.excluded}개 줄({isOrder ? '생활용품 등' : '봉투·생활용품·합계 등'})은 뺐어요.</>}
                {' '}포장지 날짜와 다르면 고쳐 주세요.
              </p>
            )}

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
                          <CategoryOptions current={item.category} />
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
