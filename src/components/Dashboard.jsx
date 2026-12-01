import React, { useState, useMemo, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { getExpiryStatus, formatDate } from '../utils/dateUtils';
import QuantitySheet from './QuantitySheet';
import FoodThumb from './FoodThumb';

// '지금 확인할 식재료'에서 처음에 보여줄 개수
const URGENT_PREVIEW_COUNT = 5;

export default function Dashboard() {
  const {
    ingredients,
    stats,
    setCurrentTab,
    setSelectedIngredientId,
    toggleFavorite,
    deleteIngredients,
    finishIngredients,
    pinFrequentItems,
    setToastMessage,
    categories,
    notifySettings
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  // 마이페이지 카테고리 관리에서 카테고리를 누르고 들어오면 그 카테고리로 시작
  const [selectedCategory, setSelectedCategory] = useState(() => {
    const fromMyPage = sessionStorage.getItem('fridgeon_home_category');
    sessionStorage.removeItem('fridgeon_home_category');
    return fromMyPage || '전체';
  });
  const [sortBy, setSortBy] = useState('expiry'); // 'expiry' | 'name' | 'latest'
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'warning' | 'expired' | storage
  const [showAllUrgent, setShowAllUrgent] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [sheetItemId, setSheetItemId] = useState(null); // 수량 조절 창에 보여줄 식재료
  const listRef = useRef(null);


  // 1. 소비기한 임박 식재료 (마이페이지에서 정한 기준 일수 이내)
  const expiringItems = useMemo(() => {
    return ingredients.filter(item => {
      const { status, days } = getExpiryStatus(item.expiryDate);
      return status === 'warning';
    }).sort((a, b) => {
      const dateA = new Date(a.expiryDate || '9999-12-31').getTime();
      const dateB = new Date(b.expiryDate || '9999-12-31').getTime();
      return dateA - dateB;
    });
  }, [ingredients, notifySettings.warningDays]);

  // 2. 소비기한 초과 식재료
  const expiredItems = useMemo(() => {
    return ingredients.filter(item => {
      const { status } = getExpiryStatus(item.expiryDate);
      return status === 'expired';
    });
  }, [ingredients]);

  // 지금 확인할 식재료: 기한 지남 + 임박 (기한이 빠른 순)
  const urgentItems = useMemo(() => {
    return [...expiredItems, ...expiringItems].sort((a, b) =>
      (a.expiryDate || '9999-12-31').localeCompare(b.expiryDate || '9999-12-31')
    );
  }, [expiredItems, expiringItems]);

  // 3. 전체 검색·필터링·정렬된 목록
  const filteredIngredients = useMemo(() => {
    return ingredients.filter(item => {
      // 검색어 필터
      const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            (item.category && item.category.toLowerCase().includes(searchQuery.toLowerCase())) ||
                            (item.memo && item.memo.toLowerCase().includes(searchQuery.toLowerCase()));
      if (!matchesSearch) return false;

      // 카테고리 필터
      if (selectedCategory !== '전체' && item.category !== selectedCategory) {
        return false;
      }

      // 상태 조건 필터
      if (filterMode === 'warning') {
        const { status, days } = getExpiryStatus(item.expiryDate);
        return status === 'warning';
      }
      if (filterMode === 'expired') {
        const { status } = getExpiryStatus(item.expiryDate);
        return status === 'expired';
      }
      if (filterMode === 'favorite') {
        return !!item.favorite;
      }
      if (['냉장실', '냉동실', '신선실', '실온보관'].includes(filterMode)) {
        return item.storage === filterMode;
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === 'expiry') {
        const dateA = new Date(a.expiryDate || '9999-12-31').getTime();
        const dateB = new Date(b.expiryDate || '9999-12-31').getTime();
        return dateA - dateB;
      } else if (sortBy === 'name') {
        return a.name.localeCompare(b.name, 'ko');
      } else if (sortBy === 'latest') {
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      }
      return 0;
    });
  }, [ingredients, searchQuery, selectedCategory, filterMode, sortBy, notifySettings.warningDays]);

  const favoriteCount = useMemo(() => ingredients.filter(i => i.favorite).length, [ingredients]);

  // ---------- 여러 개 선택 & 한 번에 삭제 ----------
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allVisibleSelected = filteredIngredients.length > 0 && filteredIngredients.every(i => selectedIdSet.has(i.id));

  const toggleSelected = (id) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filteredIngredients.map(i => i.id);
    setSelectedIds(prev => (allVisibleSelected
      ? prev.filter(id => !visibleIds.includes(id))
      : Array.from(new Set([...prev, ...visibleIds]))));
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds([]);
  };

  const handleDeleteSelected = () => {
    const targets = ingredients.filter(i => selectedIdSet.has(i.id));
    if (targets.length === 0) return;
    const names = targets.slice(0, 5).map(i => i.name).join(', ') + (targets.length > 5 ? ` 외 ${targets.length - 5}가지` : '');
    if (!window.confirm(`선택한 식재료 ${targets.length}가지를 기록 없이 삭제할까요?\n${names}\n\n다 먹었거나 버렸다면 '다 먹음' / '버림'을 눌러 주세요. 한 달 리포트에 들어가요.`)) return;
    deleteIngredients(targets.map(i => i.id));
    exitSelectMode();
  };

  // 선택한 식재료를 자주 사는 재료로 등록 (냉장고에는 그대로 둠)
  const handlePinSelected = () => {
    const targets = ingredients.filter(i => selectedIdSet.has(i.id));
    if (targets.length === 0) return;
    pinFrequentItems(targets);
    setToastMessage(`${targets.length}가지를 자주 사는 재료로 등록했어요. 장보기·직접 입력 화면에서 바로 추가할 수 있어요.`);
    setTimeout(() => setToastMessage(null), 3000);
    exitSelectMode();
  };

  // 선택한 식재료를 다 먹음 / 버림으로 기록하고 빼기
  const handleFinishSelected = (type) => {
    const targets = ingredients.filter(i => selectedIdSet.has(i.id));
    if (targets.length === 0) return;
    const word = type === 'eaten' ? '다 먹음' : '버림';
    if (!window.confirm(`선택한 식재료 ${targets.length}가지를 '${word}'으로 기록하고 냉장고에서 뺄까요?`)) return;
    finishIngredients(targets.map(i => i.id), type);
    setToastMessage(`${targets.length}가지를 '${word}'으로 기록했어요.`);
    setTimeout(() => setToastMessage(null), 3000);
    exitSelectMode();
  };

  const handleCardClick = (id) => {
    setSelectedIngredientId(id);
    setCurrentTab('detail');
  };

  const sheetItem = sheetItemId ? ingredients.find(i => i.id === sheetItemId) : null;

  // 요약 카드를 누르면 필터를 바꾸고 아래 목록으로 이동
  const handleStatClick = (mode) => {
    const next = filterMode === mode && mode !== 'all' ? 'all' : mode;
    setFilterMode(next);
    setSelectedCategory('전체');
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const visibleUrgentItems = showAllUrgent ? urgentItems : urgentItems.slice(0, URGENT_PREVIEW_COUNT);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* 1. 빠른 이동 버튼 (현재 냉장고 이름과 전환은 맨 위 막대에 있음) */}
      <div className="grid grid-cols-2 gap-2 sm:max-w-md">
        <button
          onClick={() => setCurrentTab('scanner')}
          className="h-12 px-3 bg-light-primary text-white rounded-xl text-sm font-bold hover:opacity-95 flex items-center justify-center gap-1 shadow-xs cursor-pointer whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-xl">add</span>
          <span>식재료 등록</span>
        </button>
        <button
          onClick={() => setCurrentTab('recipes')}
          className="h-12 px-3 bg-white text-light-primary border border-sage-tint rounded-xl text-sm font-bold hover:bg-mint-surface flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-xl">auto_awesome</span>
          <span>AI 레시피 추천</span>
        </button>
      </div>

      {/* 2. 요약 숫자 (전체 / 임박 / 기한 지남) — 누르면 아래 목록이 해당 항목만 보여줌 */}
      <section className="grid grid-cols-3 gap-2 sm:gap-4">
        <button
          type="button"
          onClick={() => handleStatClick('all')}
          className={`text-left p-3 sm:p-4 rounded-xl bg-white border cursor-pointer transition-all ${
            filterMode === 'all' ? 'border-light-primary ring-2 ring-light-primary/20' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">전체</span>
          <div className="mt-1 flex items-baseline gap-0.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-800 tabular-nums">{stats.total}</span>
            <span className="text-xs text-slate-400">가지</span>
          </div>
          <span className="text-[11px] text-slate-400 block truncate">
            냉장 {stats.storageCounts['냉장실'] || 0} · 냉동 {stats.storageCounts['냉동실'] || 0}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleStatClick('warning')}
          className={`text-left p-3 sm:p-4 rounded-xl bg-white border cursor-pointer transition-all ${
            filterMode === 'warning' ? 'border-warning ring-2 ring-warning/20 bg-amber-50/40' : 'border-amber-200 hover:border-amber-300'
          }`}
        >
          <span className="text-xs font-bold text-amber-700 whitespace-nowrap">임박</span>
          <div className="mt-1 flex items-baseline gap-0.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-warning tabular-nums">{stats.warning}</span>
            <span className="text-xs text-amber-600 font-semibold">가지</span>
          </div>
          <span className="text-[11px] text-amber-600/80 block truncate">{notifySettings.warningDays}일 이내</span>
        </button>

        <button
          type="button"
          onClick={() => handleStatClick('expired')}
          className={`text-left p-3 sm:p-4 rounded-xl bg-white border cursor-pointer transition-all ${
            filterMode === 'expired' ? 'border-error ring-2 ring-error/20 bg-rose-50/40' : 'border-rose-200 hover:border-rose-300'
          }`}
        >
          <span className="text-xs font-bold text-rose-600 whitespace-nowrap">기한 지남</span>
          <div className="mt-1 flex items-baseline gap-0.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-error tabular-nums">{stats.expired}</span>
            <span className="text-xs text-rose-500 font-semibold">가지</span>
          </div>
          <span className="text-[11px] text-rose-500/80 block truncate">확인 필요</span>
        </button>
      </section>

      {/* 3. 지금 확인할 식재료 (기한 지남 + 임박) — 한눈에 보이는 세로 목록 */}
      {urgentItems.length > 0 ? (
        <section className={`rounded-xl border p-3 sm:p-5 space-y-2.5 ${
          expiredItems.length > 0 ? 'bg-rose-50/60 border-rose-200' : 'bg-amber-50/80 border-amber-200'
        }`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className={`material-symbols-outlined text-xl shrink-0 ${expiredItems.length > 0 ? 'text-error' : 'text-warning'}`}>
                notifications_active
              </span>
              <h2 className="text-sm sm:text-base font-bold text-slate-800 truncate">
                지금 확인할 식재료 <span className="text-slate-500 font-semibold">{urgentItems.length}</span>
              </h2>
            </div>
            <button
              onClick={() => {
                sessionStorage.setItem('fridgeon_recipe_mode', 'expiring');
                setCurrentTab('recipes');
              }}
              className="shrink-0 text-xs font-bold text-amber-800 bg-white border border-amber-300 px-2.5 py-1.5 rounded-lg hover:bg-amber-100 flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-sm">auto_awesome</span>
              <span>이걸로 요리</span>
            </button>
          </div>

          <ul className="space-y-1.5">
            {visibleUrgentItems.map(item => {
              const { label, badgeClass } = getExpiryStatus(item.expiryDate);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleCardClick(item.id)}
                    className="w-full text-left bg-white border border-slate-200 hover:border-slate-300 p-2 rounded-lg flex items-center gap-2.5 cursor-pointer transition-all"
                  >
                    <FoodThumb item={item} size="sm" />
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-slate-800 text-sm truncate">{item.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {item.quantity}{item.unit} · {item.storage || '냉장실'} · {formatDate(item.expiryDate)}
                      </p>
                    </div>
                    <span className={`shrink-0 whitespace-nowrap px-2 py-0.5 text-[11px] rounded-full ${badgeClass}`}>
                      {label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          {urgentItems.length > URGENT_PREVIEW_COUNT && (
            <button
              type="button"
              onClick={() => setShowAllUrgent(v => !v)}
              className="w-full py-2 text-xs font-bold text-slate-600 bg-white/70 border border-slate-200 rounded-lg hover:bg-white cursor-pointer"
            >
              {showAllUrgent ? '접기' : `${urgentItems.length - URGENT_PREVIEW_COUNT}가지 더 보기`}
            </button>
          )}
        </section>
      ) : (
        ingredients.length > 0 && (
          <section className="rounded-xl border border-emerald-200 bg-mint-surface p-3 sm:p-4 flex items-center gap-2">
            <span className="material-symbols-outlined text-light-primary text-xl">check_circle</span>
            <p className="text-sm font-semibold text-emerald-800">소비기한이 임박한 식재료가 없어요.</p>
          </section>
        )
      )}

      {/* 4. 전체 보관 식재료 및 필터 */}
      <section ref={listRef} className="scroll-mt-20 bg-white rounded-xl border border-slate-200 p-3 sm:p-5 shadow-xs space-y-3">
        {/* 제목 + 선택 버튼 */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-slate-800 text-base">보관 식재료</h3>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {filteredIngredients.length}가지
            </span>
          </div>
          {ingredients.length > 0 && (
            <button
              onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
              className={`h-9 px-3 rounded-lg text-sm font-bold flex items-center gap-1 cursor-pointer ${
                selectMode ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <span className="material-symbols-outlined text-base">{selectMode ? 'close' : 'checklist'}</span>
              {selectMode ? '선택 취소' : '선택'}
            </button>
          )}
        </div>

        {/* 검색 & 정렬 */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
              <span className="material-symbols-outlined text-base">search</span>
            </span>
            <input
              type="search"
              placeholder="식재료 검색"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:outline-none focus:border-light-primary transition-all"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="정렬"
            className="px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-700 font-medium focus:outline-none focus:border-light-primary"
          >
            <option value="expiry">기한순</option>
            <option value="latest">최근 등록순</option>
            <option value="name">이름순</option>
          </select>
        </div>

        {/* 상태·보관 장소 필터 칩 */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs -mx-1 px-1">
          {[
            { id: 'all', label: `전체 ${ingredients.length}`, on: 'bg-light-primary text-white', off: 'bg-slate-100 text-slate-600' },
            { id: 'favorite', label: `★ 즐겨찾기 ${favoriteCount}`, on: 'bg-yellow-500 text-white', off: 'bg-yellow-50 text-yellow-700 border border-yellow-200' },
            { id: 'warning', label: `임박 ${stats.warning}`, on: 'bg-warning text-white', off: 'bg-amber-50 text-warning border border-amber-200' },
            { id: 'expired', label: `기한 지남 ${stats.expired}`, on: 'bg-error text-white', off: 'bg-rose-50 text-error border border-rose-200' },
            ...['냉장실', '냉동실', '신선실', '실온보관'].map(place => ({
              id: place, label: `${place} ${stats.storageCounts[place] || 0}`, on: 'bg-light-primary text-white', off: 'bg-slate-100 text-slate-600'
            }))
          ].map(chip => (
            <button
              key={chip.id}
              onClick={() => setFilterMode(filterMode === chip.id && chip.id !== 'all' ? 'all' : chip.id)}
              className={`px-3 py-1.5 rounded-full font-semibold shrink-0 cursor-pointer whitespace-nowrap ${
                filterMode === chip.id ? chip.on : chip.off
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* 카테고리 */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 text-xs -mx-1 px-1">
          {['전체', ...categories].map(cat => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-2.5 py-1 rounded-md shrink-0 cursor-pointer whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-slate-800 text-white font-bold'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* 선택 모드 도구 막대 */}
        {selectMode && (
          <div className="sticky top-14 z-20 flex items-center justify-between gap-2 bg-slate-800 text-white rounded-xl px-3 py-2">
            <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleSelectAllVisible}
                className="w-5 h-5 accent-emerald-500"
              />
              {selectedIds.length > 0 ? `${selectedIds.length}개 선택됨` : '전체 선택'}
            </label>
            <div className="flex items-center gap-1.5">
              <button
                onClick={handlePinSelected}
                disabled={selectedIds.length === 0}
                aria-label="자주 사는 재료로 등록"
                title="자주 사는 재료로 등록"
                className="h-9 px-2.5 rounded-lg bg-white/15 text-white text-sm font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span className="material-symbols-outlined text-base">shopping_basket</span>
              </button>
              <button
                onClick={() => handleFinishSelected('eaten')}
                disabled={selectedIds.length === 0}
                className="h-9 px-2.5 rounded-lg bg-emerald-600 text-white text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                다 먹음
              </button>
              <button
                onClick={() => handleFinishSelected('discarded')}
                disabled={selectedIds.length === 0}
                className="h-9 px-2.5 rounded-lg bg-amber-500 text-white text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                버림
              </button>
              <button
                onClick={handleDeleteSelected}
                disabled={selectedIds.length === 0}
                aria-label="기록 없이 삭제"
                className="h-9 px-2.5 rounded-lg bg-rose-500 text-white text-sm font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span className="material-symbols-outlined text-base">delete</span>
              </button>
            </div>
          </div>
        )}

        {/* 식재료 목록 */}
        {filteredIngredients.length === 0 ? (
          <div className="text-center py-10 border-2 border-dashed border-slate-200 rounded-xl space-y-2">
            <span className="material-symbols-outlined text-3xl text-slate-300">inventory_2</span>
            {ingredients.length === 0 ? (
              <>
                <p className="text-sm text-slate-500 font-medium">아직 등록된 식재료가 없어요.</p>
                <button
                  onClick={() => setCurrentTab('scanner')}
                  className="px-4 py-2.5 bg-light-primary text-white rounded-lg text-sm font-bold cursor-pointer"
                >
                  식재료 등록하기
                </button>
              </>
            ) : (
              <>
                <p className="text-sm text-slate-500 font-medium">조건에 맞는 식재료가 없어요.</p>
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('전체');
                    setFilterMode('all');
                  }}
                  className="text-sm text-light-primary hover:underline font-semibold cursor-pointer"
                >
                  필터 초기화
                </button>
              </>
            )}
          </div>
        ) : (
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {filteredIngredients.map(item => {
              const { label, badgeClass, status } = getExpiryStatus(item.expiryDate);
              const isExpired = status === 'expired';
              const isWarning = status === 'warning';
              const isSelected = selectedIdSet.has(item.id);

              let cardStyle = 'border-slate-200 bg-white';
              if (isExpired) cardStyle = 'border-rose-300 bg-rose-50/40 border-l-4 border-l-error';
              else if (isWarning) cardStyle = 'border-amber-300 bg-amber-50/40 border-l-4 border-l-warning';
              if (isSelected) cardStyle = 'border-light-primary bg-mint-surface ring-2 ring-light-primary/30';

              return (
                <li
                  key={item.id}
                  onClick={() => (selectMode ? toggleSelected(item.id) : handleCardClick(item.id))}
                  className={`relative p-2.5 rounded-xl border ${cardStyle} transition-all cursor-pointer flex items-center gap-3`}
                >
                  {selectMode && (
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelected(item.id)}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`${item.name} 선택`}
                      className="w-5 h-5 shrink-0 accent-emerald-600"
                    />
                  )}

                  {/* 그림 (마이페이지 설정에 따라 간단한 그림 또는 찍은 사진) */}
                  <FoodThumb item={item} size="md" />

                  {/* 이름·수량·기한 */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1">
                      {isExpired && <span className="material-symbols-outlined text-base text-error shrink-0" aria-label="기한 지남">error</span>}
                      {isWarning && <span className="material-symbols-outlined text-base text-warning shrink-0" aria-label="임박">schedule</span>}
                      <h4 className="font-bold text-slate-800 text-[15px] truncate">{item.name}</h4>
                    </div>
                    <p className="text-sm text-slate-700 mt-0.5">
                      <strong className="font-bold">{item.quantity}{item.unit}</strong>
                      <span className="text-xs text-slate-400"> · {item.storage || '냉장실'} · {item.category}</span>
                      {item.addedBy && <span className="text-xs text-slate-400"> · {item.addedBy}</span>}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className={`inline-flex px-2 py-0.5 text-[11px] rounded-full font-bold whitespace-nowrap ${badgeClass}`}>
                        {label}
                      </span>
                      <span className={`text-[11px] ${isExpired ? 'text-rose-600 font-semibold' : 'text-slate-400'}`}>
                        {formatDate(item.expiryDate)}
                      </span>
                    </div>
                  </div>

                  {/* 즐겨찾기 + 1개 사용 */}
                  {!selectMode && (
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavorite(item.id);
                        }}
                        aria-label={item.favorite ? '즐겨찾기 해제' : '즐겨찾기'}
                        aria-pressed={!!item.favorite}
                        className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-slate-100 cursor-pointer"
                      >
                        <span
                          className={`material-symbols-outlined text-[22px] ${item.favorite ? 'text-yellow-500' : 'text-slate-300'}`}
                          style={item.favorite ? { fontVariationSettings: "'FILL' 1" } : undefined}
                        >
                          star
                        </span>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSheetItemId(item.id);
                        }}
                        className="inline-flex items-center gap-0.5 h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-emerald-100 hover:text-emerald-800 text-xs font-bold text-slate-700 transition-colors whitespace-nowrap cursor-pointer"
                        title="사용한 양 빼기 · 수량 수정"
                      >
                        <span className="material-symbols-outlined text-sm">tune</span>
                        수량
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {sheetItem && <QuantitySheet item={sheetItem} onClose={() => setSheetItemId(null)} />}
    </div>
  );
}
