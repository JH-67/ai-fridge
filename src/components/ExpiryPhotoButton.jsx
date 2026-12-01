import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { readDateFromImage } from '../services/geminiService';
import { compressImage } from '../utils/imageUtils';
import { normalizeDate, parseShelfLife, addShelfLife, localDateStr } from '../utils/scanUtils';

// 날짜 글자는 작아서 식재료 사진보다 조금 크게 보냄
const DATE_IMAGE = { maxSize: 1280, quality: 0.85 };

/**
 * "📷 소비기한 찍어서 입력" 버튼
 * - 포장지의 날짜를 찍으면 AI가 읽어서 onDate(날짜, 설명)로 알려 줌
 * - 제조일자만 보이면, 식품안전나라 보관 기간(shelfLifeText)이 있을 때 소비기한을 계산
 */
export default function ExpiryPhotoButton({ onDate, shelfLifeText = '' }) {
  const { apiKey } = useApp();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setMsg({ type: '', text: '날짜를 읽는 중...' });
    try {
      const image = await compressImage(file, DATE_IMAGE);
      const today = localDateStr(new Date());
      const r = await readDateFromImage(image, today, apiKey, (t) => setMsg({ type: '', text: t }));
      const date = normalizeDate(r.date);
      const raw = r.rawText ? ` ("${r.rawText}")` : '';

      if (!date) {
        setMsg({ type: 'error', text: '날짜를 읽지 못했어요. 날짜 글자가 화면 가운데에 크고 선명하게 나오도록 가까이서 다시 찍어 주세요.' });
        return;
      }

      if (r.dateType === '제조일자') {
        // 1순위: 포장지에 적힌 기간 문구(예: "제조일로부터 12일까지"), 2순위: 식품안전나라 보관 기간
        const labelShelf = parseShelfLife(r.shelfLifeText);
        const shelf = labelShelf || parseShelfLife(shelfLifeText);
        if (!shelf) {
          setMsg({ type: 'error', text: `제조일자(${date})만 보여요${raw}. 소비기한이 적힌 곳을 찍거나 날짜를 직접 입력해 주세요.` });
          return;
        }
        const computed = addShelfLife(date, shelf);
        const from = labelShelf ? `포장지에 적힌 기간("${r.shelfLifeText}")` : `식품안전나라 보관 기간(${shelf.amount}${shelf.unit})`;
        onDate(computed, `제조일자 ${date} + ${shelf.amount}${shelf.unit}`);
        setMsg({ type: 'ok', text: `제조일자 ${date}${raw}에 ${from}을 더해 ${computed}로 넣었어요. 맞는지 한 번 확인해 주세요.` });
        return;
      }

      onDate(date, `포장지 ${r.dateType || '소비기한'} 읽음`);
      const longAgo = date < localDateStr(new Date(Date.now() - 365 * 24 * 60 * 60 * 1000));
      setMsg({
        type: longAgo ? 'error' : 'ok',
        text: longAgo
          ? `${date}로 읽었어요${raw}. 1년도 더 지난 날짜예요. 잘못 읽었다면 직접 고쳐 주세요.`
          : `포장지의 ${r.dateType || '소비기한'} ${date}${raw}를 넣었어요. 맞는지 한 번 확인해 주세요.`
      });
    } catch (err) {
      setMsg({ type: 'error', text: err.message || '날짜를 읽지 못했어요. 잠시 후 다시 시도해 주세요.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1">
      <label className={`w-full h-10 rounded-lg border border-dashed border-light-primary/60 bg-mint-surface/50 text-light-primary text-sm font-bold flex items-center justify-center gap-1 cursor-pointer ${busy ? 'opacity-60 pointer-events-none' : 'hover:bg-mint-surface'}`}>
        <span className={`material-symbols-outlined text-base ${busy ? 'animate-spin' : ''}`}>{busy ? 'progress_activity' : 'photo_camera'}</span>
        {busy ? '날짜 읽는 중...' : '소비기한 찍어서 입력'}
        <input type="file" accept="image/*" capture="environment" onChange={handleFile} className="hidden" disabled={busy} />
      </label>
      {msg.text && (
        <p className={`text-[11px] leading-relaxed ${msg.type === 'error' ? 'text-rose-600' : msg.type === 'ok' ? 'text-emerald-700' : 'text-slate-500'}`}>{msg.text}</p>
      )}
    </div>
  );
}
