import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { generateRecipesWithAI } from '../services/geminiService';
import { getExpiryStatus } from '../utils/dateUtils';

export default function RecipeRecommendations() {
  const { ingredients, apiKey, consumeIngredient } = useApp();

  const [recipes, setRecipes] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('레시피 생성 중...');
  const [errorMessage, setErrorMessage] = useState('');

  // 소비기한 임박 식재료 찾기
  const expiringItems = ingredients.filter(i => {
    const { status, days } = getExpiryStatus(i.expiryDate);
    return status === 'warning' || (days >= 0 && days <= 3);
  });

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
      setRecipes(generated);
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
    if (!window.confirm(`'${recipe.title}' 요리를 시작하시겠습니까?\n사용하는 식재료(${recipe.usedIngredients.join(', ')})의 수량이 냉장고에서 자동으로 차감됩니다.`)) {
      return;
    }

    let deductedCount = 0;
    recipe.usedIngredients.forEach(usedName => {
      const match = ingredients.find(i =>
        i.name.includes(usedName) || usedName.includes(i.name)
      );
      if (match) {
        consumeIngredient(match.id, 1);
        deductedCount++;
      }
    });

    alert(`요리 완료! 냉장고 식재료 ${deductedCount}가지의 수량이 1씩 자동 차감되었습니다.`);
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
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer ${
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
              <span>새로운 AI 레시피 추천받기</span>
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
          <span>{errorMessage}</span>
        </div>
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
                  <span className="flex items-center gap-0.5">
                    <span className="material-symbols-outlined text-xs">schedule</span>
                    {recipe.time}
                  </span>
                  <span className="flex items-center gap-0.5">
                    <span className="material-symbols-outlined text-xs">signal_cellular_alt</span>
                    {recipe.difficulty}
                  </span>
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
                <ol className="space-y-1 text-slate-600 list-decimal list-inside pl-0.5 text-[11px]">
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
            <div className="pt-3 border-t flex items-center justify-between">
              <span className="text-[10px] text-slate-400">사용 재료 자동 차감</span>
              <button
                onClick={() => handleCookRecipe(recipe)}
                className="px-3 py-1.5 bg-light-primary text-white rounded-lg text-xs font-bold hover:opacity-90 flex items-center gap-1 shadow-xs cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm">skillet</span>
                <span>이 레시피 요리하기 (재료 차감)</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
