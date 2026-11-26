import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { generateRecipesWithAI } from '../services/geminiService';
import { getExpiryStatus } from '../utils/dateUtils';

// 냉장고별 마지막 추천 결과 저장 키 (다른 화면에 다녀와도 레시피가 사라지지 않도록)
const recipeStorageKey = (userId) => `fridgeon_recipes_${userId}`;

// AI 응답에서 배열이어야 할 값을 안전하게 문자열 배열로 바꿉니다.
function toList(value) {
  if (Array.isArray(value)) {
    return value
      .map(v => (typeof v === 'string' ? v : v?.name || v?.text || ''))
      .map(v => String(v).trim())
      .filter(Boolean);
  }
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  return [];
}

// AI가 일부 항목을 빠뜨려도 화면이 깨지지 않도록 기본값을 채웁니다.
function normalizeRecipe(r) {
  return {
    title: r?.title || '추천 레시피',
    description: r?.description || '',
    time: r?.time || '',
    difficulty: r?.difficulty || '',
    category: r?.category || '',
    usedIngredients: toList(r?.usedIngredients),
    missingIngredients: toList(r?.missingIngredients),
    steps: toList(r?.steps),
    tip: typeof r?.tip === 'string' ? r.tip : ''
  };
}

function loadSavedRecipes(userId) {
  try {
    const saved = JSON.parse(localStorage.getItem(recipeStorageKey(userId)) || 'null');
    if (saved && Array.isArray(saved.recipes)) {
      return { recipes: saved.recipes.map(normalizeRecipe), generatedAt: saved.generatedAt || '' };
    }
  } catch (e) {
    // 저장된 값이 깨져 있으면 무시
  }
  return { recipes: [], generatedAt: '' };
}

const compact = (s) => String(s || '').replace(/\s+/g, '');

/**
 * 레시피 재료 이름과 냉장고 식재료를 짝지어 줍니다.
 * 1) 이름이 똑같은 식재료 우선  2) 없으면 한쪽 이름이 다른 쪽을 포함하는 경우 (2글자 이상)
 * 같은 이름이 여러 개면 소비기한이 빠른 것을 먼저 사용합니다.
 */
function matchIngredients(usedNames, ingredients) {
  const pool = [...ingredients].sort((a, b) =>
    (a.expiryDate || '9999-12-31').localeCompare(b.expiryDate || '9999-12-31')
  );
  const usedIds = new Set();
  const matches = [];

  usedNames.forEach(usedName => {
    const n = compact(usedName);
    if (!n) return;
    const available = pool.filter(i => !usedIds.has(i.id));
    const match =
      available.find(i => compact(i.name) === n) ||
      available.find(i => {
        const m = compact(i.name);
        return m.length >= 2 && n.length >= 2 && (m.includes(n) || n.includes(m));
      });
    if (match) {
      usedIds.add(match.id);
      matches.push(match);
    }
  });
  return matches;
}

export default function RecipeRecommendations() {
  const { ingredients, apiKey, consumeIngredient, currentUser, setToastMessage } = useApp();

  const [recipes, setRecipes] = useState(() => loadSavedRecipes(currentUser).recipes);
  const [generatedAt, setGeneratedAt] = useState(() => loadSavedRecipes(currentUser).generatedAt);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('레시피 생성 중...');
  const [errorMessage, setErrorMessage] = useState('');

  // 소비기한 임박 식재료 찾기
  const expiringItems = ingredients.filter(i => {
    const { status, days } = getExpiryStatus(i.expiryDate);
    return status === 'warning' || (days >= 0 && days <= 3);
  });

  // 냉장고를 바꾸면 그 냉장고의 저장된 추천을 불러옵니다.
  useEffect(() => {
    const saved = loadSavedRecipes(currentUser);
    setRecipes(saved.recipes);
    setGeneratedAt(saved.generatedAt);
  }, [currentUser]);

  // AI 레시피 추천 생성
  const handleGenerateRecipes = async () => {
    if (ingredients.length === 0) {
      setErrorMessage('등록된 식재료가 없습니다. 먼저 식재료를 추가해 주세요.');
      return;
    }

    setIsLoading(true);
    setLoadingMessage('레시피 생성 중...');
    setErrorMessage('');

    try {
      const generated = await generateRecipesWithAI(ingredients, apiKey, (msg) => {
        setLoadingMessage(msg);
      });
      const cleanRecipes = (Array.isArray(generated) ? generated : [])
        .filter(r => r && typeof r === 'object')
        .map(normalizeRecipe);
      if (cleanRecipes.length === 0) {
        throw new Error('AI가 레시피를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.');
      }
      const now = new Date().toISOString();
      setRecipes(cleanRecipes);
      setGeneratedAt(now);
      try {
        localStorage.setItem(recipeStorageKey(currentUser), JSON.stringify({ recipes: cleanRecipes, generatedAt: now }));
      } catch (e) {
        console.warn('레시피 저장 실패 (저장 공간 부족):', e);
      }
    } catch (err) {
      console.error(err);
      setErrorMessage(
        err.message || 'AI 레시피 생성에 실패했습니다. Gemini API 설정을 확인해 주세요.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  // 요리 시작 시 재료 자동 차감
  const handleCookRecipe = (recipe) => {
    const matches = matchIngredients(recipe.usedIngredients, ingredients);

    if (matches.length === 0) {
      alert('이 레시피의 재료와 일치하는 식재료를 냉장고에서 찾지 못했습니다.\n필요하면 홈 화면에서 직접 수량을 조절해 주세요.');
      return;
    }

    const list = matches.map(m => `· ${m.name} (${m.quantity}${m.unit} → ${Math.max(0, Number(m.quantity) - 1)}${m.unit})`).join('\n');
    if (!window.confirm(`'${recipe.title}' 요리를 시작할까요?\n아래 식재료의 수량이 1씩 줄어듭니다.\n(0이 되면 목록에서 사라집니다)\n\n${list}`)) {
      return;
    }

    matches.forEach(m => consumeIngredient(m.id, 1));
    setToastMessage(`요리 완료! 식재료 ${matches.length}가지의 수량을 1씩 줄였어요.`);
    setTimeout(() => setToastMessage(null), 3500);
  };

  return (
    <div className="space-y-4">
      {/* 헤더 바 */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="p-2 rounded-lg bg-mint-surface text-light-primary border border-sage-tint flex items-center justify-center">
            <span className="material-symbols-outlined text-2xl">auto_awesome</span>
          </span>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-800">
              보유 식재료 기반 AI 레시피 추천
            </h2>
            <p className="text-xs text-slate-500">
              현재 냉장고에 등록된 실제 식재료와 임박 순위를 고려하여 맞춤 레시피를 추천합니다.
            </p>
          </div>
        </div>

        <button
          onClick={handleGenerateRecipes}
          disabled={isLoading}
          className={`w-full sm:w-auto shrink-0 px-4 py-3 sm:py-2 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer ${
            isLoading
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
              <span className="material-symbols-outlined text-base">psychology</span>
              <span>{recipes.length > 0 ? '다른 레시피 다시 추천받기' : '새로운 AI 레시피 추천받기'}</span>
            </>
          )}
        </button>
      </div>

      {/* 현재 식재료 바 */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-bold text-slate-700">추천에 사용될 식재료 ({ingredients.length}가지):</span>
          {ingredients.slice(0, 5).map(i => (
            <span key={i.id} className="bg-white px-2 py-0.5 rounded border border-slate-200 text-slate-600">
              {i.name} ({i.quantity}{i.unit})
            </span>
          ))}
          {ingredients.length > 5 && (
            <span className="text-slate-400 text-[11px]">외 {ingredients.length - 5}가지</span>
          )}
        </div>
        {expiringItems.length > 0 && (
          <span className="text-amber-700 font-bold flex items-center gap-1 text-[11px]">
            <span className="w-2 h-2 rounded-full bg-warning animate-ping"></span>
            소비기한 임박: {expiringItems.length}가지
          </span>
        )}
      </div>

      {errorMessage && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-1.5">
          <span className="material-symbols-outlined text-sm text-error mt-0.5">error</span>
          <span className="whitespace-pre-line">{errorMessage}</span>
        </div>
      )}

      {recipes.length > 0 && generatedAt && (
        <p className="text-[11px] text-slate-400 px-1">
          마지막 추천: {new Date(generatedAt).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
          {' '}· 냉장고 재료가 바뀌었다면 다시 추천받아 보세요.
        </p>
      )}

      {/* 레시피가 없을 때 초기 화면 */}
      {recipes.length === 0 && !isLoading && (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-emerald-50 text-light-primary flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-2xl">restaurant_menu</span>
          </div>
          <h3 className="font-bold text-slate-800 text-sm">
            위의 '새로운 AI 레시피 추천받기' 버튼을 눌러보세요!
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Gemini AI가 현재 냉장고에 등록된 실제 식재료 목록을 바탕으로, 소비기한이 가까운 재료를 먼저 활용할 수 있는 맞춤 요리 레시피를 만들어 드립니다.
          </p>
        </div>
      )}

      {/* 레시피 카드 목록 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {recipes.map((recipe, index) => (
          <div
            key={index}
            className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col justify-between space-y-3 hover:shadow-sm transition-all"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-mint-surface text-light-primary border border-sage-tint">
                  {recipe.category || '추천 레시피'}
                </span>
                <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                  {recipe.time && (
                    <span className="flex items-center gap-0.5 whitespace-nowrap">
                      <span className="material-symbols-outlined text-xs">schedule</span>
                      {recipe.time}
                    </span>
                  )}
                  {recipe.difficulty && (
                    <span className="flex items-center gap-0.5 whitespace-nowrap">
                      <span className="material-symbols-outlined text-xs">signal_cellular_alt</span>
                      {recipe.difficulty}
                    </span>
                  )}
                </div>
              </div>

              <div>
                <h3 className="text-base font-bold text-slate-800">{recipe.title}</h3>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{recipe.description}</p>
              </div>

              {/* 재료 상세 */}
              <div className="space-y-1.5 text-xs pt-2 border-t">
                <div>
                  <span className="font-bold text-emerald-800 block mb-1">
                    ✅ 냉장고 보유 재료:
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {recipe.usedIngredients?.map((item, i) => (
                      <span key={i} className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium border border-emerald-200 text-[11px]">
                        {item}
                      </span>
                    ))}
                  </div>
                </div>

                {recipe.missingIngredients?.length > 0 && (
                  <div>
                    <span className="font-bold text-slate-500 block mb-1">
                      + 추가 필요 재료/양념:
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {recipe.missingIngredients?.map((item, i) => (
                        <span key={i} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px]">
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 조리 순서 */}
              <div className="pt-2 border-t space-y-1 text-xs">
                <span className="font-bold text-slate-700 block">조리 순서:</span>
                <ol className="space-y-1.5 text-slate-600 list-decimal pl-4 text-xs">
                  {recipe.steps?.map((step, idx) => (
                    <li key={idx} className="leading-relaxed">{step}</li>
                  ))}
                </ol>
              </div>

              {recipe.tip && (
                <div className="p-2 rounded bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-start gap-1">
                  <span className="material-symbols-outlined text-xs text-warning mt-0.5">tips_and_updates</span>
                  <span>{recipe.tip}</span>
                </div>
              )}
            </div>

            {/* 요리 시작 버튼 */}
            <div className="pt-3 border-t flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">누르면 사용 재료가 1씩 줄어요</span>
              <button
                onClick={() => handleCookRecipe(recipe)}
                className="shrink-0 px-3 py-2 bg-light-primary text-white rounded-lg text-xs sm:text-sm font-bold hover:opacity-90 flex items-center gap-1 shadow-xs cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-sm">skillet</span>
                <span>이 요리 만들기</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
