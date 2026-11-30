import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { STORAGE_TYPES, UNITS } from '../data/constants';
import CategoryOptions from './CategoryOptions';
import { lookupBarcode } from '../services/barcodeService';
import ExpiryPhotoButton from './ExpiryPhotoButton';

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];

/**
 * 바코드 읽기 도구 준비
 * - 안드로이드 크롬 등: 브라우저 기본 기능(BarcodeDetector) 사용
 * - 아이폰 사파리 등: ZXing(WebAssembly) 라이브러리를 필요할 때만 불러와서 사용 (파일은 우리 사이트에서 제공)
 */
let detectorPromise = null;
function getDetector() {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      if ('BarcodeDetector' in window) {
        try {
          const supported = await window.BarcodeDetector.getSupportedFormats();
          const usable = FORMATS.filter(f => supported.includes(f));
          if (usable.length) return new window.BarcodeDetector({ formats: usable });
        } catch (e) {
          // 기본 기능이 있어도 동작하지 않으면 아래 라이브러리 사용
        }
      }
      const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
        import('barcode-detector/ponyfill'),
        import('zxing-wasm/reader/zxing_reader.wasm?url')
      ]);
      prepareZXingModule({
        overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) }
      });
      return new BarcodeDetector({ formats: FORMATS });
    })().catch(err => {
      detectorPromise = null;
      throw err;
    });
  }
  return detectorPromise;
}

function cameraErrorMessage(err) {
  if (!window.isSecureContext) return '카메라는 https 주소(배포된 사이트)나 localhost에서만 사용할 수 있어요.';
  if (err?.name === 'NotAllowedError') return '카메라 사용이 허용되지 않았어요. 브라우저 설정에서 카메라를 허용하거나, 아래에서 사진·번호로 입력해 주세요.';
  if (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError') return '사용할 수 있는 카메라를 찾지 못했어요. 사진으로 읽거나 번호를 직접 입력해 주세요.';
  return `카메라를 켤 수 없어요. (${err?.message || err})`;
}

export default function BarcodeScanner() {
  const { addDraft, setToastMessage } = useApp();
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);

  const [status, setStatus] = useState('idle'); // idle | starting | scanning | looking | result
  const [error, setError] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [result, setResult] = useState(null); // { found, source, hint }
  const [form, setForm] = useState(null);

  const stopCamera = () => {
    clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  };

  useEffect(() => stopCamera, []);

  const handleCode = async (code) => {
    stopCamera();
    setStatus('looking');
    setError('');
    try {
      const r = await lookupBarcode(code);
      setResult({ found: r.found, source: r.source, hint: r.hint, kind: r.kind });
      setForm(r.draft);
      setStatus('result');
    } catch (e) {
      setError(e.message || '상품 정보를 불러오지 못했어요.');
      setStatus('idle');
    }
  };

  const startCamera = async () => {
    setError('');
    setStatus('starting');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('이 브라우저는 카메라를 지원하지 않아요.');
      const [detector, stream] = await Promise.all([
        getDetector(),
        navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      ]);
      streamRef.current = stream;
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play();
      setStatus('scanning');

      let busy = false;
      timerRef.current = setInterval(async () => {
        if (busy || !video.videoWidth) return;
        busy = true;
        try {
          const codes = await detector.detect(video);
          const hit = codes.find(c => /^\d{8,14}$/.test(c.rawValue));
          if (hit) handleCode(hit.rawValue);
        } catch (e) {
          // 한 장면을 못 읽은 것은 무시하고 계속 시도
        } finally {
          busy = false;
        }
      }, 300);
    } catch (e) {
      stopCamera();
      setStatus('idle');
      setError(e?.name ? cameraErrorMessage(e) : e.message || String(e));
    }
  };

  // 사진(촬영/앨범)에서 바코드 읽기
  const handlePhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setStatus('looking');
    try {
      const [detector, bitmap] = await Promise.all([getDetector(), createImageBitmap(file)]);
      const codes = await detector.detect(bitmap);
      const hit = codes.find(c => /^\d{8,14}$/.test(c.rawValue));
      if (!hit) {
        setStatus('idle');
        setError('사진에서 바코드를 찾지 못했어요. 바코드가 크고 선명하게 나오도록 다시 찍거나 번호를 입력해 주세요.');
        return;
      }
      await handleCode(hit.rawValue);
    } catch (err) {
      setStatus('idle');
      setError(`사진을 읽지 못했어요. (${err.message || err})`);
    }
  };

  const handleManual = (e) => {
    e.preventDefault();
    handleCode(manualCode);
  };

  const handleAdd = () => {
    if (!form.name.trim()) {
      setError('상품 이름을 입력해 주세요.');
      return;
    }
    addDraft({ ...form, name: form.name.trim(), quantity: Number(form.quantity) > 0 ? Number(form.quantity) : 1 });
    setToastMessage(`${form.name.trim()}을(를) 등록 대기 목록에 담았어요. 다음 상품을 스캔하세요.`);
    setTimeout(() => setToastMessage(null), 2500);
    setForm(null);
    setResult(null);
    setManualCode('');
    setStatus('idle');
  };

  const setField = (field, value) => setForm(prev => ({
    ...prev,
    [field]: value,
    ...(field === 'expiryDate' ? { expiryEstimated: false } : {})
  }));

  return (
    <div className="max-w-xl mx-auto bg-white rounded-xl border border-slate-200 p-4 space-y-3">
      <div>
        <h2 className="text-base font-bold text-slate-800 flex items-center gap-1.5">
          <span className="material-symbols-outlined text-light-primary text-xl">barcode_scanner</span>
          바코드로 등록
        </h2>
        <p className="text-xs text-slate-500">상품 뒷면의 바코드를 비추면 상품 정보를 불러와요. 확인·수정한 뒤 목록에 담으세요.</p>
      </div>

      {/* 카메라 화면 */}
      <div className={`relative rounded-xl overflow-hidden bg-slate-900 aspect-[4/3] ${status === 'scanning' || status === 'starting' ? '' : 'hidden'}`}>
        <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
        <div className="absolute inset-x-8 top-1/2 -translate-y-1/2 h-24 border-2 border-white/80 rounded-lg pointer-events-none" />
        <p className="absolute bottom-2 inset-x-0 text-center text-xs text-white/90">
          {status === 'starting' ? '카메라를 켜는 중...' : '바코드를 네모 안에 맞춰 주세요'}
        </p>
        <button
          onClick={() => { stopCamera(); setStatus('idle'); }}
          className="absolute top-2 right-2 h-9 px-3 rounded-lg bg-black/60 text-white text-sm font-bold cursor-pointer"
        >
          닫기
        </button>
      </div>

      {status === 'looking' && (
        <p className="py-6 text-center text-sm text-slate-600 flex items-center justify-center gap-2">
          <span className="material-symbols-outlined animate-spin">progress_activity</span>
          상품 정보를 찾는 중...
        </p>
      )}

      {error && (
        <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 whitespace-pre-line">{error}</p>
      )}

      {/* 시작 버튼들 */}
      {status === 'idle' && (
        <div className="space-y-2">
          <button
            onClick={startCamera}
            className="w-full h-14 rounded-xl bg-light-primary text-white text-base font-bold flex items-center justify-center gap-2 cursor-pointer hover:opacity-95"
          >
            <span className="material-symbols-outlined">qr_code_scanner</span>
            카메라로 바코드 스캔
          </button>
          <label className="w-full h-12 rounded-xl border border-slate-300 text-slate-700 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer hover:bg-slate-50">
            <span className="material-symbols-outlined text-base">image</span>
            바코드 사진으로 읽기
            <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
          </label>
          <form onSubmit={handleManual} className="flex gap-2">
            <input
              inputMode="numeric"
              placeholder="바코드 번호 직접 입력 (예: 8801115114154)"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value.replace(/\D/g, ''))}
              className="flex-1 min-w-0 px-3 py-3 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-light-primary"
            />
            <button
              type="submit"
              disabled={manualCode.length < 8}
              className="px-4 rounded-xl bg-slate-800 text-white text-sm font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              조회
            </button>
          </form>
        </div>
      )}

      {/* 조회 결과 확인·수정 */}
      {status === 'result' && form && (
        <div className="space-y-3">
          <div className={`text-sm rounded-lg px-3 py-2 ${result?.found ? 'bg-mint-surface text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
            {result?.found
              ? <>상품을 찾았어요 <span className="text-xs">({result.source})</span>. 이름과 수량을 확인해 주세요.</>
              : result?.kind === 'in-store'
                ? <>바코드 {form.barcode}는 <strong>마트에서 직접 붙인 라벨</strong>(정육·채소·반찬 등의 무게·가격 표시)이에요. 이런 바코드는 매장마다 번호를 따로 정해서 상품 정보가 어디에도 없어요. 아래에 이름과 양을 직접 입력해 주세요.</>
                : <>바코드 {form.barcode}의 상품 정보를 찾지 못했어요. 아래에 직접 입력해 주세요.</>}
            {result?.hint && <p className="text-xs mt-1">{result.hint}</p>}
          </div>

          <div className="flex gap-3 items-start">
            {form.imageUrl && (
              <img src={form.imageUrl} alt="" className="w-16 h-16 object-contain rounded-lg border border-slate-200 shrink-0" />
            )}
            <label className="flex-1 text-xs text-slate-500">
              상품 이름
              <input
                value={form.name}
                onChange={(e) => setField('name', e.target.value)}
                placeholder="예: 서울우유 1L"
                className="mt-0.5 w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm text-slate-800"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-slate-500">
              수량
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={form.quantity}
                onChange={(e) => setField('quantity', e.target.value)}
                className="mt-0.5 w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm text-slate-800"
              />
            </label>
            <label className="text-xs text-slate-500">
              단위
              <select value={form.unit} onChange={(e) => setField('unit', e.target.value)} className="mt-0.5 w-full px-2 py-2.5 border border-slate-300 rounded-lg bg-white text-sm text-slate-800">
                {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </label>
            <label className="text-xs text-slate-500">
              카테고리
              <select value={form.category} onChange={(e) => setField('category', e.target.value)} className="mt-0.5 w-full px-2 py-2.5 border border-slate-300 rounded-lg bg-white text-sm text-slate-800">
                <CategoryOptions current={form.category} />
              </select>
            </label>
            <label className="text-xs text-slate-500">
              보관 장소
              <select value={form.storage} onChange={(e) => setField('storage', e.target.value)} className="mt-0.5 w-full px-2 py-2.5 border border-slate-300 rounded-lg bg-white text-sm text-slate-800">
                {STORAGE_TYPES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label className="col-span-2 text-xs text-slate-500">
              <span className="flex items-center gap-1">
                소비기한
                {form.expiryEstimated && <span className="px-1 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold">추정</span>}
              </span>
              <input
                type="date"
                value={form.expiryDate}
                onChange={(e) => setField('expiryDate', e.target.value)}
                className={`mt-0.5 w-full px-3 py-2.5 border rounded-lg text-sm text-slate-800 ${form.expiryEstimated ? 'border-amber-300' : 'border-slate-300'}`}
              />
              {form.expiryEstimated && (
                <span className="block mt-1 text-[11px] text-amber-700">
                  바코드에는 날짜 정보가 없어요. {form.shelfLifeText ? `식품안전나라 보관 기간(${form.shelfLifeText})으로 조금 이르게 추정했어요. ` : ''}아래 버튼으로 포장지 날짜를 찍으면 정확하게 들어가요.
                </span>
              )}
            </label>
            <div className="col-span-2">
              <ExpiryPhotoButton
                shelfLifeText={form.shelfLifeText}
                onDate={(date) => setField('expiryDate', date)}
              />
            </div>
          </div>

          {form.memo && <p className="text-xs text-slate-500">📝 {form.memo}</p>}

          <div className="flex gap-2">
            <button
              onClick={() => { setForm(null); setResult(null); setStatus('idle'); }}
              className="h-12 px-4 rounded-xl border border-slate-300 text-slate-600 text-sm font-bold cursor-pointer"
            >
              다시 스캔
            </button>
            <button
              onClick={handleAdd}
              className="flex-1 h-12 rounded-xl bg-light-primary text-white text-base font-bold cursor-pointer flex items-center justify-center gap-1"
            >
              <span className="material-symbols-outlined">playlist_add</span>
              목록에 담기
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
