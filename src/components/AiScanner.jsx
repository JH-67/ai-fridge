import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { analyzeIngredientImage } from '../services/geminiService';
import { CATEGORIES, STORAGE_TYPES, UNITS } from '../data/constants';

export default function AiScanner() {
  const { addMultipleIngredients, setCurrentTab, apiKey } = useApp();

  const [imagePreview, setImagePreview] = useState('');
  const [mimeType, setMimeType] = useState('image/jpeg');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('Gemini AI媛 ?ъ쭊???뺣? 遺꾩꽍 以묒엯?덈떎...');
  const [errorMessage, setErrorMessage] = useState('');
  const [detectedItems, setDetectedItems] = useState([]);
  const [isAnalyzed, setIsAnalyzed] = useState(false);

  // File Upload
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

  // Sample Images for rapid testing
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
      console.warn("Sample blob convert error:", e);
    }
  };

  // Gemini Vision AI Analysis
  const handleRunAnalysis = async () => {
    if (!imagePreview) {
      setErrorMessage('遺꾩꽍???앹옱猷??ъ쭊??癒쇱? ?낅줈?쒗빐 二쇱꽭??');
      return;
    }

    setIsLoading(true);
    setLoadingMessage('Gemini AI媛 ?ъ쭊???뺣? 遺꾩꽍 以묒엯?덈떎...');
    setErrorMessage('');

    try {
      const results = await analyzeIngredientImage(imagePreview, mimeType, apiKey, (msg) => {
        setLoadingMessage(msg);
      });

      if (!results || results.length === 0) {
        throw new Error("?ъ쭊?먯꽌 ?앸퀎 媛?ν븳 ?앹옱猷뚮? 李얠? 紐삵뻽?듬땲?? ?ㅻⅨ ?ъ쭊?쇰줈 ?쒕룄??二쇱꽭??");
      }

      // Format results
      // If expiryDate was visibly detected in the photo (YYYY-MM-DD), use it.
      // Otherwise leave blank or require user verification
      const formatted = results.map(item => {
        let validDate = "";
        if (item.expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(item.expiryDate)) {
          validDate = item.expiryDate;
        } else {
          // ?ъ쭊???뚮퉬湲고븳 湲?먭? ?놁쓣 寃쎌슦 湲곕낯媛믪쑝濡??ㅻ뒛+7???명똿?섎릺 ?ъ슜???뺤씤 ?좊룄
          const defaultTarget = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
          validDate = defaultTarget.toISOString().split('T')[0];
        }

        return {
          name: item.name || 'Ingredient',
          category: CATEGORIES.includes(item.category) ? item.category : 'Vegetables',
          storage: STORAGE_TYPES.includes(item.storage) ? item.storage : 'Refrigerator',
          quantity: item.quantity || 1,
          unit: UNITS.includes(item.unit) ? item.unit : 'pcs',
          expiryDate: validDate,
          confidence: item.confidence || 90,
          memo: item.memo || 'Detected by Gemini AI',
          imageUrl: imagePreview,
          selected: true
        };
      });

      setDetectedItems(formatted);
      setIsAnalyzed(true);
    } catch (err) {
      console.error(err);
      setErrorMessage(
        err.message || 'Image analysis failed. Please check your Gemini API and network settings.'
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
      alert('?됱옣怨좎뿉 ?깅줉???앹옱猷뚮? 理쒖냼 1媛??댁긽 ?좏깮??二쇱꽭??');
      return;
    }

    addMultipleIngredients(toRegister);
    alert(`?깃났?곸쑝濡?${toRegister.length}媛쒖쓽 ?앹옱猷뚭? ?됱옣怨좎뿉 ?깅줉?섏뿀?듬땲??`);
    setCurrentTab('dashboard');
  };

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* Title */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="p-2 rounded-lg bg-mint-surface text-light-primary border border-sage-tint flex items-center justify-center">
            <span className="material-symbols-outlined text-2xl">photo_camera</span>
          </span>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-800">Gemini AI ?앹옱猷??ъ쭊 ?먮룞 ?몄떇</h2>
            <p className="text-xs text-slate-500">
              ?ъ쭊??遺꾩꽍?섏뿬 ?앹옱猷??대쫫, 醫낅쪟, ?섎웾, ?뚮퉬湲고븳???쒖븞?⑸땲?? ?뺤씤 諛??섏젙 ???깅줉?섏꽭??
            </p>
          </div>
        </div>
        <button
          onClick={() => setCurrentTab('register')}
          className="text-xs font-semibold text-slate-600 hover:text-light-primary border px-2.5 py-1.5 rounded-lg"
        >
          吏곸젒 ?낅젰
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Left: Image Upload & Preview with object-fit: contain */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Ingredient Photo</span>
              {imagePreview && (
                <button
                  onClick={() => {
                    setImagePreview('');
                    setIsAnalyzed(false);
                    setDetectedItems([]);
                  }}
                  className="text-xs text-rose-500 hover:underline"
                >
                  吏?곌린
                </button>
              )}
            </div>

            {/* Preview Box with object-fit: contain */}
            <div className="h-60 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50 flex flex-col items-center justify-center overflow-hidden p-2 relative">
              {imagePreview ? (
                <img
                  src={imagePreview}
                  alt="Uploaded ingredient photo"
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-center p-4 space-y-2">
                  <span className="material-symbols-outlined text-4xl text-slate-300">add_a_photo</span>
                  <p className="text-xs font-semibold text-slate-600">Select or take a photo</p>
                  <label className="inline-flex items-center gap-1 px-3 py-1.5 bg-light-primary text-white text-xs font-bold rounded-lg hover:opacity-90 cursor-pointer shadow-xs">
                    <span className="material-symbols-outlined text-sm">cloud_upload</span>
                    <span>Select Photo</span>
                    <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                  </label>
                </div>
              )}
            </div>

            {/* Quick Sample Selector */}
            <div>
              <span className="text-[11px] font-semibold text-slate-400 block mb-1.5">Quick Sample Images:</span>
              <div className="grid grid-cols-3 gap-1.5 text-xs">
                {[
                  { name: "Tomato", url: "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=400&auto=format&fit=crop&q=80" },
                  { name: "Milk", url: "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400&auto=format&fit=crop&q=80" },
                  { name: "Salmon", url: "https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=400&auto=format&fit=crop&q=80" }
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

          {/* Action Trigger */}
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
                  <span>AI 遺꾩꽍 ?쒖옉 (?앹옱猷??몄떇)</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right: Detected Results with Editing before Save */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col justify-between space-y-3">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-bold text-slate-800">
                ?몄떇 寃곌낵 ?뺤씤 諛??섏젙
              </h3>
              {isAnalyzed && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-light-primary font-bold">
                  {detectedItems.length}媛??앸퀎
                </span>
              )}
            </div>

            {!isAnalyzed ? (
              <div className="py-16 text-center space-y-2">
                <span className="material-symbols-outlined text-3xl text-slate-300">troubleshoot</span>
                <p className="text-xs text-slate-500">
                  ?ъ쭊???낅줈?쒗븯怨?'AI 遺꾩꽍 ?쒖옉'???꾨Ⅴ硫?寃곌낵媛 ?닿납???쒖떆?⑸땲??
                </p>
                <p className="text-[11px] text-slate-400">
                  ?앹옱猷뚮챸, ?섎웾, ?뚮퉬湲고븳???ъ슜?먭? 吏곸젒 ?뺤씤?섍퀬 ?섏젙?????덉뒿?덈떎.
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
                        <span>?앹옱猷?#{index + 1}</span>
                      </label>
                      <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded font-bold border border-emerald-200">
                        ?좊ː??{item.confidence}%
                      </span>
                    </div>

                    <div>
                      <label className="text-slate-400 block mb-0.5 font-medium">?앹옱猷뚮챸</label>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => handleItemFieldChange(index, 'name', e.target.value)}
                        className="w-full px-2 py-1 border border-slate-200 rounded bg-white font-medium focus:border-light-primary"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-slate-400 block mb-0.5 font-medium">遺꾨쪟</label>
                        <select
                          value={item.category}
                          onChange={(e) => handleItemFieldChange(index, 'category', e.target.value)}
                          className="w-full px-2 py-1 border border-slate-200 rounded bg-white focus:border-light-primary"
                        >
                          {CATEGORIES.filter(c => c !== '?꾩껜').map(c => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-slate-400 block mb-0.5 font-medium">蹂닿?</label>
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
                        <label className="text-slate-400 block mb-0.5 font-medium">?섎웾 / ?⑥쐞</label>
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
                        <label className="text-slate-400 block mb-0.5 font-medium">?뚮퉬湲고븳</label>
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
                        ?뮕 {item.memo}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Confirm Button */}
          {isAnalyzed && (
            <div className="pt-2 border-t flex items-center justify-between">
              <span className="text-xs text-slate-500 font-medium">
                ?좏깮??{detectedItems.filter(i => i.selected).length}媛???ぉ
              </span>
              <button
                onClick={handleRegisterConfirmed}
                className="px-4 py-2 bg-light-primary text-white rounded-lg text-xs font-bold hover:opacity-95 shadow-xs cursor-pointer flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-sm">check</span>
                <span>?뺤씤 ?꾨즺 諛??깅줉</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
