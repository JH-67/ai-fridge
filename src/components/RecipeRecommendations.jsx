import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { generateManyRecipes } from '../services/geminiService';
import { getExpiryStatus } from '../utils/dateUtils';
import { normalizeRecipe, analyzeRecipe, planDeduction } from '../utils/recipeUtils';

// 냉장고별 마지막 추천 결과 저장 키 (다른 화면에 다녀와도 레시피가 사라지지 않도록)
const recipeStorageKey = (userId) => `fridgeon_recipes_${userId}`;

function loadSaved(userId) {
  try {
    const saved = JSON.parse(localStorage.getItem(recipeStorageKey(userId)) || 'null');
    if (saved && Array.isArray(saved.recipes)) {
      return {
        recipes: saved.recipes.map(normalizeRecipe),
        generatedAt: saved.generatedAt || '',
        mode: saved.mode || '',
        basedOn: Array.isArray(saved.basedOn) ? saved.basedOn : [],
        basedOnIds: Array.isArray(saved.basedOnIds) ? saved.basedOnIds : []
      };
    }
  } catch (e) {
    // 저장된 값이 깨져 있으면 무시
  }
  return { recipes: [], generatedAt: '', mode: '', basedOn: [], basedOnIds: [] };
}

const MODE_LABEL = { selected: '고른 재료', expiring: '임박 재료' };

export default function RecipeRecommendations() {
  const {
    ingredients, apiKey, currentUser, users,
    updateIngredient, finishIngredients, setToastMessage, setCurrentTab, notifySettings
  } = useApp();

  // 홈의 '이걸로 요리' 버튼으로 들어오면 임박 재료 탭으로 시작
  const [startExpiring] = useState(() => sessionStorage.getItem('fridgeon_recipe_mode') === 'expiring');
  const [mode, setMode] = useState(startExpiring ? 'expiring' : 'selected'); // 'selected' | 'expiring'
  const [selectedIds, setSelectedIds] = useState(() => (startExpiring
    ? ingredients.filter(i => getExpiryStatus(i.expiryDate).status === 'warning').map(i => i.id)
    : []));
  const [saved, setSaved] = useState(() => loadSaved(currentUser));
  const [openIndex, setOpenIndex] = useState(null); // 상세 화면에 보여줄 레시피
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('레시피를 만드는 중...');
  const [errorMessage, setErrorMessage] = useState('');

  const fridgeName = users.find(u => u.id === currentUser)?.name || '냉장고';

  useEffect(() => {
    sessionStorage.removeItem('fridgeon_recipe_mode');
  }, []);

  // 냉장고를 바꾸면 그 냉장고 기준으로 다시 시작 (처음 화면을 열 때는 위에서 정한 선택 유지)
  const [loadedFor, setLoadedFor] = useState(currentUser);
  useEffect(() => {
    if (loadedFor === currentUser) return;
    setLoadedFor(currentUser);
    setSaved(loadSaved(currentUser));
    setSelectedIds([]);
    setMode('selected');
    setOpenIndex(null);
  }, [currentUser, loadedFor]);

  const sorted = useMemo(
    () => [...ingredients].sort((a, b) => (a.expiryDate || '9999').localeCompare(b.expiryDate || '9999')),
    [ingredients]
  );
  const expiringItems = useMemo(
    () => sorted.filter(i => getExpiryStatus(i.expiryDate).status === 'warning'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sorted, notifySettings.warningDays]
  );
  const expiredItems = useMemo(() => sorted.filter(i => getExpiryStatus(i.expiryDate).status === 'expired'), [sorted]);

  // 임박 탭으로 바꾸면 임박 재료를 미리 골라 둠 (기한 지난 재료는 상태 확인 후 직접 선택)
  const changeMode = (next) => {
    setMode(next);
    setErrorMessage('');
    setSelectedIds(next === 'expiring' ? expiringItems.map(i => i.id) : []);
  };

  const toggle = (id) => setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  const visibleChoices = mode === 'expiring' ? [...expiringItems, ...expiredItems] : sorted;
  const selectedCount = selectedIds.filter(id => ingredients.some(i => i.id === id)).length;

  const handleGenerate = async () => {
    const ids = selectedIds.filter(id => ingredients.some(i => i.id === id));
    if (ids.length === 0) {
      setErrorMessage(mode === 'expiring' ? '레시피에 쓸 임박 재료를 하나 이상 골라 주세요.' : '레시피에 쓸 재료를 하나 이상 골라 주세요.');
      return;
    }
    setIsLoading(true);
    setLoadingMessage('레시피를 만드는 중...');
    setErrorMessage('');

    try {
      setLoadingMessage('레시피 여러 개를 만드는 중...');
      const generated = await generateManyRecipes(ingredients, apiKey, setLoadingMessage, { mode, selectedIds: ids });
      const recipes = (Array.isArray(generated) ? generated : [])
        .filter(r => r && typeof r === 'object')
        .map(normalizeRecipe);
      if (recipes.length === 0) throw new Error('AI가 레시피를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.');

      const next = {
        recipes,
        generatedAt: new Date().toISOString(),
        mode,
        basedOn: ingredients.filter(i => ids.includes(i.id)).map(i => i.name),
        basedOnIds: ids
      };
      setSaved(next);
      setOpenIndex(null);
      try {
        localStorage.setItem(recipeStorageKey(currentUser), JSON.stringify(next));
      } catch (e) {
        console.warn('레시피 저장 실패 (저장 공간 부족):', e);
      }
    } catch (err) {
      console.error(err);
      setErrorMessage(err.message || 'AI 레시피 생성에 실패했습니다. Gemini API 설정을 확인해 주세요.');
    } finally {
      setIsLoading(false);
    }
  };

  // 레시피 더 보기: 이미 받은 요리는 빼고 최대 6개 더
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const handleMore = async () => {
    const ids = (saved.basedOnIds || []).filter(id => ingredients.some(i => i.id === id));
    const fallbackIds = ingredients.filter(i => (saved.basedOn || []).includes(i.name)).map(i => i.id);
    const useIds = ids.length ? ids : fallbackIds;
    if (useIds.length === 0) {
      setErrorMessage('추천에 썼던 재료가 냉장고에 없어요. 재료를 다시 골라 추천받아 주세요.');
      return;
    }
    setIsLoadingMore(true);
    setErrorMessage('');
    try {
      const generated = await generateManyRecipes(ingredients, apiKey, null, {
        mode: saved.mode || 'selected',
        selectedIds: useIds,
        more: true,
        avoid: saved.recipes.map(r => r.title)
      });
      const added = generated.filter(r => r && typeof r === 'object').map(normalizeRecipe);
      const next = { ...saved, recipes: [...saved.recipes, ...added] };
      setSaved(next);
      try {
        localStorage.setItem(recipeStorageKey(currentUser), JSON.stringify(next));
      } catch (e) {
        console.warn('레시피 저장 실패 (저장 공간 부족):', e);
      }
    } catch (err) {
      setErrorMessage(err.message || '레시피를 더 가져오지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setIsLoadingMore(false);
    }
  };

  // 보유/부족 판단은 항상 '지금' 냉장고 데이터 기준 (요리 후 수량이 바뀌어도 바로 반영)
  const analyses = useMemo(() => saved.recipes.map(r => analyzeRecipe(r, ingredients)), [saved.recipes, ingredients]);

  const handleCook = (recipe, analysis) => {
    if (analysis.have.length === 0) {
      alert('이 레시피에 쓰이는 재료가 지금 냉장고에 없어요.');
      return;
    }
    const plan = planDeduction(analysis.have);
    const lines = plan.map(p => {
      if (!p.after) return `· ${p.fridgeItem.name}: 필요량(${p.amount || '양 정보 없음'})을 계산할 수 없어 그대로 둠`;
      if (p.after.quantity <= 0) return `· ${p.fridgeItem.name}: ${p.fridgeItem.quantity}${p.fridgeItem.unit} → 다 사용 (목록에서 삭제)`;
      return `· ${p.fridgeItem.name}: ${p.fridgeItem.quantity}${p.fridgeItem.unit} → ${p.after.quantity}${p.after.unit}`;
    });
    if (!plan.some(p => p.after)) {
      alert(`필요한 양을 계산할 수 있는 재료가 없어 자동으로 줄일 수 없어요.\n홈에서 '수량' 버튼으로 직접 조절해 주세요.\n\n${lines.join('\n')}`);
      return;
    }
    if (!window.confirm(`'${recipe.title}'을(를) 만들었나요?\n아래처럼 냉장고 수량을 바꿀게요.\n\n${lines.join('\n')}`)) return;

    const toDelete = [];
    plan.forEach(p => {
      if (!p.after) return;
      if (p.after.quantity <= 0) toDelete.push(p.fridgeItem.id);
      else updateIngredient(p.fridgeItem.id, { quantity: p.after.quantity, unit: p.after.unit });
    });
    if (toDelete.length) finishIngredients(toDelete, 'eaten'); // 요리에 다 쓴 재료는 '다 먹음'으로 기록
    setToastMessage(`요리 완료! 식재료 ${plan.filter(p => p.after).length}가지의 수량을 바꿨어요.`);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // ---------------- 레시피 상세 화면 ----------------
  if (openIndex !== null && saved.recipes[openIndex]) {
    const recipe = saved.recipes[openIndex];
    const a = analyses[openIndex];
    return (
      <div className="max-w-2xl mx-auto space-y-3">
        <button
          onClick={() => setOpenIndex(null)}
          className="h-10 inline-flex items-center gap-1 text-sm font-bold text-slate-600 hover:text-light-primary cursor-pointer"
        >
          <span className="material-symbols-outlined text-base">arrow_back</span>
          추천 목록으로
        </button>

        <article className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {/* 음식 그림 (실제 사진 대신 AI가 고른 이모지) */}
          <div className="h-36 bg-gradient-to-br from-amber-50 to-emerald-50 flex items-center justify-center relative">
            <span className="text-7xl" role="img" aria-label={recipe.title}>{recipe.emoji}</span>
            <span className="absolute bottom-2 right-2 text-[10px] text-slate-400">그림은 요리 분위기 예시예요</span>
          </div>

          <div className="p-4 space-y-4">
            <div>
              <h2 className="text-xl font-bold text-slate-800">{recipe.title}</h2>
              {recipe.description && <p className="text-sm text-slate-600 mt-1 leading-relaxed">{recipe.description}</p>}
              <div className="flex flex-wrap gap-1.5 mt-2 text-xs font-semibold">
                {recipe.time && <span className="px-2 py-1 rounded-full bg-slate-100 text-slate-700">⏱ {recipe.time}</span>}
                {recipe.difficulty && <span className="px-2 py-1 rounded-full bg-slate-100 text-slate-700">난이도 {recipe.difficulty}</span>}
                {recipe.servings && <span className="px-2 py-1 rounded-full bg-slate-100 text-slate-700">{recipe.servings}</span>}
                {recipe.category && <span className="px-2 py-1 rounded-full bg-mint-surface text-light-primary">{recipe.category}</span>}
              </div>
            </div>

            {/* 재료 */}
            <section className="space-y-2">
              <h3 className="text-sm font-bold text-slate-800">필요한 재료 ({recipe.ingredients.length}가지)</h3>

              {a.have.length > 0 && (
                <div className="rounded-lg border border-emerald-200 bg-mint-surface/60 p-3">
                  <p className="text-xs font-bold text-emerald-800 mb-1.5">✅ {fridgeName}에 있는 재료</p>
                  <ul className="space-y-1 text-sm">
                    {a.have.map((h, i) => (
                      <li key={i} className="flex justify-between gap-2">
                        <span className="text-slate-800">{h.name} <span className="text-slate-500">{h.amount}</span></span>
                        <span className="text-xs text-emerald-700 shrink-0">보관 {h.fridgeItem.quantity}{h.fridgeItem.unit}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {a.missing.length > 0 && (
                <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-3">
                  <p className="text-xs font-bold text-rose-700 mb-1.5">🛒 추가로 필요한 재료</p>
                  <ul className="space-y-1 text-sm">
                    {a.missing.map((m, i) => (
                      <li key={i} className="flex justify-between gap-2">
                        <span className="text-slate-800">{m.name}</span>
                        <span className="text-xs text-rose-700 font-semibold shrink-0">{m.amount || '적당량'}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {a.staples.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs font-bold text-slate-600 mb-1">🧂 기본 양념 (냉장고 목록에 없어요 · 집에 있는지 확인)</p>
                  <p className="text-sm text-slate-700">{a.staples.map(s => `${s.name}${s.amount ? ` ${s.amount}` : ''}`).join(', ')}</p>
                </div>
              )}
            </section>

            {/* 조리 순서 */}
            {recipe.steps.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-sm font-bold text-slate-800">조리 순서</h3>
                <ol className="space-y-2">
                  {recipe.steps.map((step, i) => (
                    <li key={i} className="flex gap-2.5 text-sm text-slate-700 leading-relaxed">
                      <span className="w-6 h-6 rounded-full bg-light-primary text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {recipe.tip && (
              <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">💡 {recipe.tip}</p>
            )}

            <button
              onClick={() => handleCook(recipe, a)}
              className="w-full h-12 rounded-xl bg-light-primary text-white text-base font-bold flex items-center justify-center gap-1 cursor-pointer hover:opacity-95"
            >
              <span className="material-symbols-outlined">skillet</span>
              이 요리 만들기 (재료 수량 줄이기)
            </button>
          </div>
        </article>
      </div>
    );
  }

  // ---------------- 재료 고르기 + 추천 목록 ----------------
  return (
    <div className="max-w-2xl mx-auto space-y-3">
      <div className="px-1">
        <h1 className="text-lg font-bold text-slate-800">AI 레시피 추천</h1>
        <p className="text-xs text-slate-500">{fridgeName}의 실제 식재료를 기준으로 추천해요.</p>
      </div>

      <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-xl" role="tablist">
        {[
          ['selected', '재료 골라서', 'checklist'],
          ['expiring', `임박 재료로${expiringItems.length + expiredItems.length ? ` (${expiringItems.length + expiredItems.length})` : ''}`, 'schedule']
        ].map(([id, label, icon]) => (
          <button
            key={id}
            role="tab"
            aria-selected={mode === id}
            onClick={() => changeMode(id)}
            className={`py-2.5 rounded-lg text-sm font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
              mode === id ? 'bg-white text-light-primary shadow-xs' : 'text-slate-600'
            }`}
          >
            <span className="material-symbols-outlined text-base">{icon}</span>
            {label}
          </button>
        ))}
      </div>

      {/* 재료 고르기 */}
      <section className="bg-white rounded-xl border border-slate-200 p-3 space-y-2.5">
        {ingredients.length === 0 ? (
          <div className="text-center py-6 space-y-2">
            <p className="text-sm text-slate-500">냉장고에 등록된 식재료가 없어요.</p>
            <button onClick={() => setCurrentTab('scanner')} className="px-4 py-2.5 rounded-lg bg-light-primary text-white text-sm font-bold cursor-pointer">
              식재료 등록하기
            </button>
          </div>
        ) : mode === 'expiring' && visibleChoices.length === 0 ? (
          <div className="text-center py-6 space-y-2">
            <p className="text-sm text-slate-600">소비기한이 임박한 식재료가 없어요. 👍</p>
            <button onClick={() => changeMode('selected')} className="text-sm font-bold text-light-primary cursor-pointer">재료 골라서 추천받기</button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-slate-700">
                {mode === 'expiring' ? '임박·기한 지난 재료' : '레시피에 쓸 재료를 골라 주세요'}
                <span className="text-light-primary"> {selectedCount}개 선택</span>
              </p>
              <button
                onClick={() => setSelectedIds(selectedCount === visibleChoices.length ? [] : visibleChoices.map(i => i.id))}
                className="text-xs font-semibold text-slate-500 hover:text-light-primary px-2 py-1.5 cursor-pointer shrink-0"
              >
                {selectedCount === visibleChoices.length ? '모두 해제' : '모두 선택'}
              </button>
            </div>
            {mode === 'expiring' && expiredItems.length > 0 && (
              <p className="text-xs text-rose-700 bg-rose-50 rounded px-2 py-1.5">
                기한이 지난 재료는 상태를 확인한 뒤 직접 골라 주세요. (자동으로 고르지 않았어요)
              </p>
            )}
            <div className="flex flex-wrap gap-1.5 max-h-56 overflow-y-auto">
              {visibleChoices.map(item => {
                const on = selectedIds.includes(item.id);
                const { status, label } = getExpiryStatus(item.expiryDate);
                const tone = status === 'expired' ? 'border-rose-300' : status === 'warning' ? 'border-amber-300' : 'border-slate-200';
                return (
                  <button
                    key={item.id}
                    onClick={() => toggle(item.id)}
                    aria-pressed={on}
                    className={`px-3 py-2 rounded-full border text-sm flex items-center gap-1 cursor-pointer ${
                      on ? 'bg-light-primary border-light-primary text-white font-bold' : `bg-white ${tone} text-slate-700`
                    }`}
                  >
                    {on && <span className="material-symbols-outlined text-sm">check</span>}
                    {item.name}
                    {status !== 'safe' && (
                      <span className={`text-[10px] font-bold ${on ? 'text-white/90' : status === 'expired' ? 'text-error' : 'text-warning'}`}>
                        {label.split(' ')[0]}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>

      {errorMessage && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700 flex items-start gap-1.5">
          <span className="material-symbols-outlined text-base text-error">error</span>
          <span className="whitespace-pre-line">{errorMessage}</span>
        </div>
      )}

      {ingredients.length > 0 && !(mode === 'expiring' && visibleChoices.length === 0) && (
        <button
          onClick={handleGenerate}
          disabled={isLoading || selectedCount === 0}
          className="w-full h-14 rounded-xl text-base font-bold flex items-center justify-center gap-1.5 cursor-pointer bg-light-primary text-white hover:opacity-95 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed"
        >
          {isLoading ? (
            <>
              <span className="material-symbols-outlined animate-spin">progress_activity</span>
              <span className="text-sm">{loadingMessage}</span>
            </>
          ) : (
            <>
              <span className="material-symbols-outlined">auto_awesome</span>
              {selectedCount > 0 ? `${selectedCount}가지 재료로 레시피 추천받기` : '재료를 골라 주세요'}
            </>
          )}
        </button>
      )}

      {/* 추천 결과 */}
      {saved.recipes.length > 0 && (
        <section className="space-y-2">
          <p className="text-xs text-slate-500 px-1">
            {saved.mode ? `${MODE_LABEL[saved.mode] || ''} ` : ''}
            {saved.basedOn.length ? `(${saved.basedOn.slice(0, 4).join(', ')}${saved.basedOn.length > 4 ? ` 외 ${saved.basedOn.length - 4}가지`: ''}) ` : ''}
            기준 추천 <strong className="text-slate-700">{saved.recipes.length}개</strong>
            {saved.generatedAt && ` · ${new Date(saved.generatedAt).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`}
          </p>
          <ul className="space-y-2">
            {saved.recipes.map((recipe, idx) => {
              const a = analyses[idx];
              return (
                <li key={idx}>
                  <button
                    onClick={() => setOpenIndex(idx)}
                    className="w-full text-left bg-white rounded-xl border border-slate-200 hover:border-light-primary p-3 flex items-center gap-3 cursor-pointer"
                  >
                    <span className="w-14 h-14 rounded-xl bg-gradient-to-br from-amber-50 to-emerald-50 flex items-center justify-center text-3xl shrink-0" aria-hidden="true">
                      {recipe.emoji}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-bold text-slate-800 truncate">{recipe.title}</span>
                      <span className="block text-xs text-slate-500 truncate">
                        {[recipe.time, recipe.difficulty && `난이도 ${recipe.difficulty}`, recipe.category].filter(Boolean).join(' · ')}
                      </span>
                      <span className="flex gap-1.5 mt-1 text-[11px] font-bold">
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">보유 {a.have.length}</span>
                        {a.missing.length > 0
                          ? <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700">추가 필요 {a.missing.length}</span>
                          : <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">추가 재료 없음</span>}
                      </span>
                    </span>
                    <span className="material-symbols-outlined text-slate-400 shrink-0">chevron_right</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <button
            onClick={handleMore}
            disabled={isLoadingMore || isLoading}
            className="w-full h-12 rounded-xl border border-light-primary/40 bg-white text-light-primary text-sm font-bold flex items-center justify-center gap-1 cursor-pointer hover:bg-mint-surface disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <span className={`material-symbols-outlined text-base ${isLoadingMore ? 'animate-spin' : ''}`}>{isLoadingMore ? 'progress_activity' : 'add'}</span>
            {isLoadingMore ? '다른 레시피를 찾는 중...' : '레시피 더 보기 (겹치지 않게 최대 6개 더)'}
          </button>
        </section>
      )}
    </div>
  );
}
