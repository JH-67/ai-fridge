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
  const [selectedCategory, setSelectedCategory] = useState('?꾩껜');
  const [sortBy, setSortBy] = useState('expiry'); // 'expiry' | 'name' | 'latest'
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'warning' | 'expired' | storage

  const currentUserName = users.find(u => u.id === currentUser)?.name || 'User';

  // 1. ?꾨컯 ?앹옱猷?(?뚮퉬湲고븳 3???대궡)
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

  // 2. Expired ingredients
  const expiredItems = useMemo(() => {
    return ingredients.filter(item => {
      const { status } = getExpiryStatus(item.expiryDate);
      return status === 'expired';
    });
  }, [ingredients]);

  // 3. ?꾩껜 ?꾪꽣留?諛??뺣젹??紐⑸줉
  const filteredIngredients = useMemo(() => {
    return ingredients.filter(item => {
      // 寃?됱뼱 留ㅼ묶
      const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            (item.category && item.category.toLowerCase().includes(searchQuery.toLowerCase())) ||
                            (item.memo && item.memo.toLowerCase().includes(searchQuery.toLowerCase()));
      if (!matchesSearch) return false;

      // 移댄뀒怨좊━ 留ㅼ묶
      if (selectedCategory !== '?꾩껜' && item.category !== selectedCategory) {
        return false;
      }

      // ?곹깭 ?꾪꽣 留ㅼ묶
      if (filterMode === 'warning') {
        const { status, days } = getExpiryStatus(item.expiryDate);
        return status === 'warning' || (days >= 0 && days <= 3);
      }
      if (filterMode === 'expired') {
        const { status } = getExpiryStatus(item.expiryDate);
        return status === 'expired';
      }
    if (['Refrigerator', 'Freezer', 'Pantry', 'Room Temperature'].includes(filterMode)) {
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
      {/* 1. ?곷떒 ?꾩옱 ?좏깮 ?됱옣怨?& 鍮좊Ⅸ ?됰룞 諛?*/}
      <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 sm:px-5 sm:py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-2">
          <span className="p-1.5 rounded-lg bg-mint-surface text-light-primary border border-sage-tint flex items-center justify-center">
            <span className="material-symbols-outlined text-xl">kitchen</span>
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-500 font-medium">?꾩옱 ?됱옣怨?</span>
              <h1 className="text-sm sm:text-base font-bold text-slate-800">{currentUserName}</h1>
            </div>
            <p className="text-[11px] text-slate-400">?좎꽑???앹옱猷?愿由ъ? 鍮좊Ⅸ ?붾━ 異붿쿇</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setCurrentTab('register')}
            className="px-3 py-1.5 bg-light-primary text-white rounded-lg text-xs font-bold hover:opacity-95 flex items-center gap-1 shadow-xs cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">add</span>
            <span>?앹옱猷??깅줉</span>
          </button>
          <button
            onClick={() => setCurrentTab('recipes')}
            className="px-3 py-1.5 bg-emerald-50 text-light-primary border border-sage-tint rounded-lg text-xs font-bold hover:bg-sage-tint flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">auto_awesome</span>
            <span>AI ?덉떆??異붿쿇</span>
          </button>
        </div>
      </div>

      {/* 2. ?듭떖 ?붿빟 吏??移대뱶 (?꾩껜 / ?꾨컯 / 珥덇낵) */}
      <section className="grid grid-cols-3 gap-2.5 sm:gap-4">
        {/* ?꾩껜 ?앹옱猷?*/}
        <div
          onClick={() => setFilterMode('all')}
          className={`p-3.5 sm:p-4 rounded-xl bg-white border cursor-pointer transition-all ${
            filterMode === 'all' ? 'border-light-primary ring-2 ring-light-primary/20 bg-mint-surface/20' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">All Ingredients</span>
            <span className="w-2 h-2 rounded-full bg-emerald-500 hidden sm:block"></span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-800 tabular-nums">{stats.total}</span>
            <span className="text-xs text-slate-400">items</span>
          </div>
          <span className="text-[10px] sm:text-xs text-slate-400 mt-0.5 block truncate">
            Refrigerator {stats.storageCounts["Refrigerator"] || 0} · Freezer {stats.storageCounts["Freezer"] || 0}
          </span>
        </div>

        {/* Expiring soon ingredients */}
        <div
          onClick={() => setFilterMode(filterMode === 'warning' ? 'all' : 'warning')}
          className={`p-3.5 sm:p-4 rounded-xl bg-white border cursor-pointer transition-all ${
            filterMode === 'warning' ? 'border-warning ring-2 ring-warning/20 bg-amber-50/30' : 'border-amber-200 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-700">Expiring Soon (within 3 days)</span>
            <span className="w-2 h-2 rounded-full bg-warning animate-ping hidden sm:block"></span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-2xl sm:text-3xl font-extrabold text-warning tabular-nums">{stats.warning}</span>
            <span className="text-xs text-amber-600 font-semibold">items</span>
          </div>
          <span className="text-[10px] sm:text-xs text-amber-600/80 mt-0.5 block truncate">
            Prioritize these ingredients
          </span>
        </div>

        {/* Expired ingredients */}
        <div
          onClick={() => setFilterMode(filterMode === 'expired' ? 'all' : 'expired')}
          className={`p-3.5 sm:p-4 rounded-xl bg-white border cursor-pointer transition-all ${
            filterMode === 'expired' ? 'border-error ring-2 ring-error/20 bg-rose-50/30' : 'border-rose-200 hover:border-rose-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-600">Expired</span>
            <span className="w-2 h-2 rounded-full bg-error hidden sm:block"></span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-2xl sm:text-3xl font-extrabold text-error tabular-nums">{stats.expired}</span>
            <span className="text-xs text-rose-500 font-semibold">items</span>
          </div>
          <span className="text-[10px] sm:text-xs text-rose-500/80 mt-0.5 block truncate">
            Check status and remove
          </span>
        </div>
      </section>

      {/* Expiring ingredients banner and separate list */}
      {expiringItems.length > 0 && (
        <section className="bg-amber-50/80 border border-amber-200 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-warning text-xl">notifications_active</span>
              <h2 className="text-sm sm:text-base font-bold text-amber-900">
                Expiring within 3 days ({expiringItems.length} items)
              </h2>
            </div>
            <button
              onClick={() => setCurrentTab('recipes')}
              className="text-xs font-bold text-amber-800 bg-white border border-amber-300 px-2.5 py-1 rounded-lg hover:bg-amber-100 flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">auto_awesome</span>
              <span>AI Recipes</span>
            </button>
          </div>

          <p className="text-xs text-amber-800">
            Prioritize these ingredients to reduce food waste.
          </p>

          {/* Horizontal list of expiring ingredients */}
          <div className="flex items-center gap-2.5 overflow-x-auto pb-1 pt-1">
            {expiringItems.map(item => {
              const { label, badgeClass } = getExpiryStatus(item.expiryDate);
              return (
                <div
                  key={item.id}
                  onClick={() => handleCardClick(item.id)}
                  className="bg-white border border-amber-200 hover:border-amber-400 p-2.5 rounded-lg shrink-0 w-44 shadow-xs cursor-pointer flex items-center gap-2.5 transition-all"
                >
                  {/* Photo with object-fit: contain to prevent crop */}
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
                    <span className="text-[10px] text-slate-400">{item.quantity}{item.unit} left</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. All stored ingredients and filters */}
      <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
        {/* Search & Sort Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-slate-800 text-base">Stored Ingredients</h3>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {filteredIngredients.length} items
            </span>
          </div>
          <div className="flex items-center gap-2">
            {/* Search Input */}
            <div className="relative flex-1 sm:w-56">
              <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                <span className="material-symbols-outlined text-base">search</span>
              </span>
              <input
                type="text"
                placeholder="Search ingredients..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:outline-none focus:border-light-primary transition-all"
              />
            </div>

            {/* Sort */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-700 font-medium focus:outline-none focus:border-light-primary"
            >
              <option value="expiry">Expiration Date</option>
              <option value="latest">Recently Added</option>
              <option value="name">Name</option>
            </select>
          </div>
        </div>

        {/* Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          <button
            onClick={() => setFilterMode('all')}
            className={`px-2.5 py-1 rounded-md font-semibold shrink-0 cursor-pointer ${
              filterMode === 'all' && selectedCategory === 'All'
                ? 'bg-light-primary text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All ({ingredients.length})
          </button>
          {['Refrigerator', 'Freezer', 'Pantry', 'Room Temperature'].map(place => (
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
            ?꾨컯 ({stats.warning})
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
              珥덇낵 ({stats.expired})
            </button>
          )}
        </div>

        {/* Category Chips Bar */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 text-[11px] border-t pt-2">
          <span className="text-slate-400 shrink-0 font-medium mr-1">移댄뀒怨좊━:</span>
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

        {/* Card Grid with object-fit: contain on photos */}
        {filteredIngredients.length === 0 ? (
          <div className="text-center py-10 border-2 border-dashed border-slate-200 rounded-xl space-y-2">
            <span className="material-symbols-outlined text-3xl text-slate-300">inventory_2</span>
            <p className="text-xs text-slate-500 font-medium">寃??議곌굔??留욌뒗 ?앹옱猷뚭? ?놁뒿?덈떎.</p>
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('?꾩껜');
                setFilterMode('all');
              }}
              className="text-xs text-light-primary hover:underline font-semibold"
            >
              ?꾪꽣 珥덇린??            </button>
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
                    {/* Photo with object-fit: contain to prevent crop/distortion */}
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
                          {item.category} · {item.storage || "Refrigerator"}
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

                  {/* Quick Deduct Button */}
                  <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[10px] text-slate-400 truncate max-w-[120px]">
                      {item.memo || '?곸꽭蹂닿린'}
                    </span>
                    <button
                      onClick={(e) => handleQuickUse(e, item.id)}
                      className="inline-flex items-center gap-0.5 px-2 py-0.8 rounded bg-slate-100 hover:bg-emerald-100 hover:text-emerald-800 text-[11px] font-semibold text-slate-700 transition-colors"
                      title="1媛??ъ슜 (?섎웾 李④컧)"
                    >
                      <span className="material-symbols-outlined text-xs">remove_circle_outline</span>
                      <span>1{item.unit} ?ъ슜</span>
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
