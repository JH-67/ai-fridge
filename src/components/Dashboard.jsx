import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { getExpiryStatus, formatDate } from '../utils/dateUtils';
import { CATEGORIES } from '../data/constants';

export default function Dashboard() {
  const {
    ingredients,
    stats,
    setCurrentTab,
    setSelectedIngredientId,
    consumeIngredient,
    currentUser,
    users
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('전체');
  const [sortBy, setSortBy] = useState('expiry'); // 'expiry' | 'name' | 'latest'
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'warning' | 'expired' | storage

  const currentUserName = users.find(u => u.id === currentUser)?.name || '사용자';

  // 1. 소비기한 임박 식재료 (3일 이내)
  const expiringItems = useMemo(() => {
    return ingredients.filter(item => {
      const { status, days } = getExpiryStatus(item.expiryDate);
      return status === 'warning' || (days >= 0 && days <= 3);
    }).sort((a, b) => {
      const dateA = new Date(a.expiryDate || '9999-12-31').getTime();
      const dateB = new Date(b.expiryDate || '9999-12-31').getTime();
      return dateA - dateB;
    });
  }, [ingredients]);

  // 2. 소비기한 초과 식재료
  const expiredItems = useMemo(() => {
    return ingredients.filter(item => {
      const { status } = getExpiryStatus(item.expiryDate);
      return status === 'expired';
    });
  }, [ingredients]);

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
        return status === 'warning' || (days >= 0 && days <= 3);
      }
      if (filterMode === 'expired') {
        const { status } = getExpiryStatus(item.expiryDate);
        return status === 'expired';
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
  }, [ingredients, searchQuery, selectedCategory, filterMode, sortBy]);

  const handleCardClick = (id) => {
    setSelectedIngredientId(id);
    setCurrentTab('detail');
  };

  const handleQuickUse = (e, id) => {
    e.stopPropagation();
    consumeIngredient(id, 1);
  };

  return (
    <div className="space-y-5">
      {/* 1. 상단 현재 냉장고 정보 & 빠른 이동 버튼 */}
      <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 sm:px-5 sm:py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-2">
          <span className="p-1.5 rounded-lg bg-mint-surface text-light-primary border border-sage-tint flex items-center justify-center">
            <span className="material-symbols-outlined text-xl">kitchen</span>
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-500 font-medium">현재 냉장고</span>
              <h1 className="text-sm sm:text-base font-bold text-slate-800">{currentUserName}</h1>
            </div>
            <p className="text-[11px] text-slate-400">선택된 소비기한 임박 재료를 먼저 활용하세요</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setCurrentTab('register')}
            className="px-3 py-1.5 bg-light-primary text-white rounded-lg text-xs font-bold hover:opacity-95 flex items-center gap-1 shadow-xs cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">add</span>
            <span>식재료 등록</span>
          </button>
          <button
            onClick={() => setCurrentTab('recipes')}
            className="px-3 py-1.5 bg-emerald-50 text-light-primary border border-sage-tint rounded-lg text-xs font-bold hover:bg-sage-tint flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">auto_awesome</span>
            <span>AI 레시피 추천</span>
          </button>
        </div>
      </div>

      {/* 2. 요약 통계 카드 (전체 / 임박 / 초과) */}
      <section className="grid grid-cols-3 gap-2.5 sm:gap-4">
        {/* 전체 식재료 */}
        <div
          onClick={() => setFilterMode('all')}
          className={`p-3.5 sm:p-4 rounded-xl bg-white border cursor-pointer transition-all ${
            filterMode === 'all' ? 'border-light-primary ring-2 ring-light-primary/20 bg-mint-surface/20' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">전체 식재료</span>
            <span className="w-2 h-2 rounded-full bg-emerald-500 hidden sm:block"></span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-800 tabular-nums">{stats.total}</span>
            <span className="text-xs text-slate-400">가지</span>
          </div>
          <span className="text-[10px] sm:text-xs text-slate-400 mt-0.5 block truncate">
            냉장실 {stats.storageCounts["냉장실"] || 0} · 냉동실 {stats.storageCounts["냉동실"] || 0}
          </span>
        </div>

        {/* 소비기한 임박 */}
        <div
          onClick={() => setFilterMode(filterMode === 'warning' ? 'all' : 'warning')}
          className={`p-3.5 sm:p-4 rounded-xl bg-white border cursor-pointer transition-all ${
            filterMode === 'warning' ? 'border-warning ring-2 ring-warning/20 bg-amber-50/30' : 'border-amber-200 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-700">소비기한 임박 (3일 이내)</span>
            <span className="w-2 h-2 rounded-full bg-warning animate-ping hidden sm:block"></span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-2xl sm:text-3xl font-extrabold text-warning tabular-nums">{stats.warning}</span>
            <span className="text-xs text-amber-600 font-semibold">가지</span>
          </div>
          <span className="text-[10px] sm:text-xs text-amber-600/80 mt-0.5 block truncate">
            먼저 사용하세요
          </span>
        </div>

        {/* 소비기한 초과 */}
        <div
          onClick={() => setFilterMode(filterMode === 'expired' ? 'all' : 'expired')}
          className={`p-3.5 sm:p-4 rounded-xl bg-white border cursor-pointer transition-all ${
            filterMode === 'expired' ? 'border-error ring-2 ring-error/20 bg-rose-50/30' : 'border-rose-200 hover:border-rose-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-600">소비기한 초과</span>
            <span className="w-2 h-2 rounded-full bg-error hidden sm:block"></span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-2xl sm:text-3xl font-extrabold text-error tabular-nums">{stats.expired}</span>
            <span className="text-xs text-rose-500 font-semibold">가지</span>
          </div>
          <span className="text-[10px] sm:text-xs text-rose-500/80 mt-0.5 block truncate">
            상태 확인 후 처리하세요
          </span>
        </div>
      </section>

      {/* 소비기한 임박 식재료 배너 */}
      {expiringItems.length > 0 && (
        <section className="bg-amber-50/80 border border-amber-200 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-warning text-xl">notifications_active</span>
              <h2 className="text-sm sm:text-base font-bold text-amber-900">
                3일 이내 소비기한 임박 ({expiringItems.length}가지)
              </h2>
            </div>
            <button
              onClick={() => setCurrentTab('recipes')}
              className="text-xs font-bold text-amber-800 bg-white border border-amber-300 px-2.5 py-1 rounded-lg hover:bg-amber-100 flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">auto_awesome</span>
              <span>AI 레시피</span>
            </button>
          </div>

          <p className="text-xs text-amber-800">
            해당 식재료를 우선적으로 소비하여 음식물 낭비를 줄여보세요.
          </p>

          {/* 임박 식재료 가로 목록 */}
          <div className="flex items-center gap-2.5 overflow-x-auto pb-1 pt-1">
            {expiringItems.map(item => {
              const { label, badgeClass } = getExpiryStatus(item.expiryDate);
              return (
                <div
                  key={item.id}
                  onClick={() => handleCardClick(item.id)}
                  className="bg-white border border-amber-200 hover:border-amber-400 p-2.5 rounded-lg shrink-0 w-44 shadow-xs cursor-pointer flex items-center gap-2.5 transition-all"
                >
                  <div className="w-11 h-11 rounded-md bg-slate-50 border border-slate-100 flex items-center justify-center overflow-hidden shrink-0">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="w-full h-full object-contain p-0.5"
                      />
                    ) : (
                      <span className="material-symbols-outlined text-xl text-amber-600">restaurant</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className={`inline-block px-1.5 py-0.2 text-[10px] rounded-full font-bold mb-0.5 ${badgeClass}`}>
                      {label}
                    </span>
                    <h4 className="font-bold text-slate-800 text-xs truncate">{item.name}</h4>
                    <span className="text-[10px] text-slate-400">{item.quantity}{item.unit} 남음</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. 전체 보관 식재료 및 필터 */}
      <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
        {/* 검색 & 정렬 바 */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-slate-800 text-base">보관 식재료</h3>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {filteredIngredients.length}가지
            </span>
          </div>
          <div className="flex items-center gap-2">
            {/* 검색 입력 */}
            <div className="relative flex-1 sm:w-56">
              <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                <span className="material-symbols-outlined text-base">search</span>
              </span>
              <input
                type="text"
                placeholder="식재료 검색..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:outline-none focus:border-light-primary transition-all"
              />
            </div>

            {/* 정렬 */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-700 font-medium focus:outline-none focus:border-light-primary"
            >
              <option value="expiry">소비기한순</option>
              <option value="latest">최근 등록순</option>
              <option value="name">이름순</option>
            </select>
          </div>
        </div>

        {/* 보관 장소 필터 칩 */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          <button
            onClick={() => setFilterMode('all')}
            className={`px-2.5 py-1 rounded-md font-semibold shrink-0 cursor-pointer ${
              filterMode === 'all' && selectedCategory === '전체'
                ? 'bg-light-primary text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            전체 ({ingredients.length})
          </button>
          {['냉장실', '냉동실', '신선실', '실온보관'].map(place => (
            <button
              key={place}
              onClick={() => setFilterMode(filterMode === place ? 'all' : place)}
              className={`px-2.5 py-1 rounded-md font-medium shrink-0 cursor-pointer ${
                filterMode === place
                  ? 'bg-light-primary text-white font-semibold'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {place} ({stats.storageCounts[place] || 0})
            </button>
          ))}
          <button
            onClick={() => setFilterMode(filterMode === 'warning' ? 'all' : 'warning')}
            className={`px-2.5 py-1 rounded-md font-semibold shrink-0 cursor-pointer ${
              filterMode === 'warning'
                ? 'bg-warning text-white'
                : 'bg-amber-50 border border-amber-200 text-warning hover:bg-amber-100'
            }`}
          >
            임박 ({stats.warning})
          </button>
          {stats.expired > 0 && (
            <button
              onClick={() => setFilterMode(filterMode === 'expired' ? 'all' : 'expired')}
              className={`px-2.5 py-1 rounded-md font-semibold shrink-0 cursor-pointer ${
                filterMode === 'expired'
                  ? 'bg-error text-white'
                  : 'bg-rose-50 border border-rose-200 text-error hover:bg-rose-100'
              }`}
            >
              초과 ({stats.expired})
            </button>
          )}
        </div>

        {/* 카테고리 칩 바 */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 text-[11px] border-t pt-2">
          <span className="text-slate-400 shrink-0 font-medium mr-1">카테고리:</span>
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-2 py-0.5 rounded shrink-0 cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-slate-800 text-white font-bold'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* 식재료 카드 그리드 */}
        {filteredIngredients.length === 0 ? (
          <div className="text-center py-10 border-2 border-dashed border-slate-200 rounded-xl space-y-2">
            <span className="material-symbols-outlined text-3xl text-slate-300">inventory_2</span>
            <p className="text-xs text-slate-500 font-medium">검색 조건에 맞는 식재료가 없습니다.</p>
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('전체');
                setFilterMode('all');
              }}
              className="text-xs text-light-primary hover:underline font-semibold"
            >
              필터 초기화
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredIngredients.map(item => {
              const { label, badgeClass, status } = getExpiryStatus(item.expiryDate);
              const isExpired = status === 'expired';
              const isWarning = status === 'warning';

              let cardBorder = 'border-slate-200 hover:border-light-primary bg-white';
              if (isExpired) cardBorder = 'border-rose-200 bg-rose-50/15 hover:border-rose-400';
              else if (isWarning) cardBorder = 'border-amber-200 bg-amber-50/15 hover:border-amber-400';

              return (
                <div
                  key={item.id}
                  onClick={() => handleCardClick(item.id)}
                  className={`group p-3 sm:p-3.5 rounded-xl border ${cardBorder} shadow-xs hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between`}
                >
                  <div className="flex items-start gap-3">
                    {/* 사진 (object-fit: contain) */}
                    <div className="w-16 h-16 rounded-lg border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0 p-1">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-full h-full object-contain"
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=100&auto=format&fit=crop&q=80";
                          }}
                        />
                      ) : (
                        <span className="material-symbols-outlined text-2xl text-slate-300">restaurant</span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-1">
                        <h4 className="font-bold text-slate-800 text-sm group-hover:text-light-primary transition-colors truncate">
                          {item.name}
                        </h4>
                        <span className={`inline-flex px-1.5 py-0.2 text-[10px] rounded-full shrink-0 font-bold ${badgeClass}`}>
                          {label}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-400 mt-0.5">
                          {item.category} · {item.storage || "냉장실"}
                      </p>

                      <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-slate-100 text-xs">
                        <span className="text-slate-600 font-medium">
                          <strong className="text-slate-800 font-bold">{item.quantity}{item.unit}</strong>
                        </span>
                        <span className={`text-[11px] ${isExpired ? 'text-rose-500 font-bold' : 'text-slate-400'}`}>
                          {formatDate(item.expiryDate)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 빠른 사용 버튼 */}
                  <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[10px] text-slate-400 truncate max-w-[120px]">
                      {item.memo || '메모 없음'}
                    </span>
                    <button
                      onClick={(e) => handleQuickUse(e, item.id)}
                      className="inline-flex items-center gap-0.5 px-2 py-0.8 rounded bg-slate-100 hover:bg-emerald-100 hover:text-emerald-800 text-[11px] font-semibold text-slate-700 transition-colors"
                      title="1개 사용 (수량 차감)"
                    >
                      <span className="material-symbols-outlined text-xs">remove_circle_outline</span>
                      <span>1{item.unit} 사용</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
