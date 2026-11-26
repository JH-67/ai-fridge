import React from 'react';
import { useApp } from '../context/AppContext';

/**
 * 카테고리 선택 목록(<option>들): 기본 카테고리 + 사용자가 추가한 카테고리
 * 지금 값이 목록에 없으면(예전 데이터 등) 그 값도 함께 보여 줘서 선택이 사라지지 않게 합니다.
 */
export default function CategoryOptions({ current }) {
  const { categories } = useApp();
  const list = current && !categories.includes(current) ? [...categories, current] : categories;
  return list.map(c => <option key={c} value={c}>{c}</option>);
}
