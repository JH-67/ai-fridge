import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { getFoodIcon } from '../data/foodIcons';

const SIZES = {
  sm: { box: 'w-10 h-10 rounded-md', emoji: 'text-2xl', letter: 'text-base' },
  md: { box: 'w-16 h-16 rounded-lg', emoji: 'text-4xl', letter: 'text-2xl' },
  lg: { box: 'w-28 h-28 rounded-2xl', emoji: 'text-7xl', letter: 'text-5xl' }
};

/**
 * 식재료 그림 칸
 * - 마이페이지 '목록 그림' 설정이 '간단한 그림'이면 음식 그림(이모지)
 * - '찍은 사진'이면 사진 (사진이 없거나 깨지면 그림으로)
 * - 마땅한 그림이 없으면 이름 첫 글자를 색 동그라미로
 */
export default function FoodThumb({ item, size = 'md', className = '', forceIcon = false }) {
  const { displaySettings, iconOverrides } = useApp();
  const [photoBroken, setPhotoBroken] = useState(false);
  const s = SIZES[size] || SIZES.md;

  const usePhoto = !forceIcon && displaySettings.listImage === 'photo' && item?.imageUrl && !photoBroken;
  if (usePhoto) {
    return (
      <div className={`${s.box} border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0 ${className}`}>
        <img src={item.imageUrl} alt={item.name} className="w-full h-full object-contain" onError={() => setPhotoBroken(true)} />
      </div>
    );
  }

  const icon = getFoodIcon(item, iconOverrides);
  if (icon.kind === 'letter') {
    return (
      <div
        className={`${s.box} flex items-center justify-center shrink-0 font-bold text-white ${s.letter} ${className}`}
        style={{ background: icon.color }}
        aria-label={item?.name}
        role="img"
      >
        {icon.value}
      </div>
    );
  }
  return (
    <div
      className={`${s.box} flex items-center justify-center shrink-0 border border-black/5 ${className}`}
      style={{ background: icon.tint }}
      aria-label={item?.name}
      role="img"
    >
      <span className={`${s.emoji} leading-none select-none`}>{icon.value}</span>
    </div>
  );
}
