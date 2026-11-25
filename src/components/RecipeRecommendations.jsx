import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { generateRecipesWithAI } from '../services/geminiService';
import { getExpiryStatus } from '../utils/dateUtils';

export default function RecipeRecommendations() {
  const { ingredients, apiKey, consumeIngredient } = useApp();

  const [recipes, setRecipes] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('Generating recipes...');
  const [errorMessage, setErrorMessage] = useState('');

  // Find ingredients that are close to expiration
  const expiringItems = ingredients.filter(i => {
    return status === 'warning' || (days >= 0 && days <= 3);
  });

  // Generate AI recipe recommendations
  const handleGenerateRecipes = async () => {
    if (ingredients.length === 0) {
      setErrorMessage('No ingredients registered. Please add ingredients first.');
    }

    setIsLoading(true);
    setLoadingMessage('Generating recipes...');
    setErrorMessage('');

    try {
      const generated = await generateRecipesWithAI(ingredients, apiKey, (msg) => {
        setLoadingMessage(msg);
      });
      setRecipes(generated);
    } catch (err) {
      console.error(err);
      setErrorMessage(
        err.message || 'Failed to generate AI recipes. Please check your Gemini API settings.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  // ?붾━ ?쒖옉 ???щ즺 ?먮룞 李④컧
  const handleCookRecipe = (recipe) => {
    if (!window.confirm(`'${recipe.title}' ?붾━瑜?留뚮뱶?쒓쿋?듬땲源?\n?ъ슜???앹옱猷?${recipe.usedIngredients.join(', ')})???섎웾???됱옣怨좎뿉???먮룞 李④컧?⑸땲??`)) {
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

    alert(`?붾━ ?꾨즺! ?됱옣怨??앹옱猷?${deductedCount}媛쒖쓽 ?섎웾??1???먮룞 李④컧?섏뿀?듬땲??`);
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="p-2 rounded-lg bg-mint-surface text-light-primary border border-sage-tint flex items-center justify-center">
            <span className="material-symbols-outlined text-2xl">auto_awesome</span>
          </span>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-800">
              蹂댁쑀 ?앹옱猷?湲곕컲 AI ?덉떆??異붿쿇
            </h2>
            <p className="text-xs text-slate-500">
              ?꾩옱 ?됱옣怨좎뿉 ?깅줉???ㅼ젣 ?앹옱猷뚯? ?꾨컯 ?щ즺瑜??곗꽑 遺꾩꽍?섏뿬 留욎땄 ?붾━瑜??쒖븞?⑸땲??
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
              <span>?덈줈??AI ?덉떆??異붿쿇諛쏄린</span>
            </>
          )}
        </button>
      </div>

      {/* Current Ingredients Bar */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-bold text-slate-700">Ingredients for recommendations ({ingredients.length}):</span>
          {ingredients.slice(0, 5).map(i => (
            <span key={i.id} className="bg-white px-2 py-0.5 rounded border border-slate-200 text-slate-600">
              {i.name} ({i.quantity}{i.unit})
            </span>
          ))}
          {ingredients.length > 5 && (
            <span className="text-slate-400 text-[11px]">+{ingredients.length - 5} more</span>
          )}
        </div>
        {expiringItems.length > 0 && (
          <span className="text-amber-700 font-bold flex items-center gap-1 text-[11px]">
            <span className="w-2 h-2 rounded-full bg-warning animate-ping"></span>
            Expiring soon: {expiringItems.length} ingredients
          </span>
        )}
      </div>

      {errorMessage && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-1.5">
          <span className="material-symbols-outlined text-sm text-error mt-0.5">error</span>
          <span>{errorMessage}</span>
        </div>
      )}

      {/* If no recipes generated yet */}
      {recipes.length === 0 && !isLoading && (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-emerald-50 text-light-primary flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-2xl">restaurant_menu</span>
          </div>
          <h3 className="font-bold text-slate-800 text-sm">
            ?곷떒??'?덈줈??AI ?덉떆??異붿쿇諛쏄린' 踰꾪듉???뚮윭蹂댁꽭??
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Gemini AI媛 ?꾩옱 ?됱옣怨좎뿉 ?깅줉???ㅼ젣 ?앹옱猷?紐⑸줉??諛뷀깢?쇰줈 ?꾨컯???щ즺遺???쒖꽌?濡??쒖슜?????덈뒗 嫄닿컯??硫붾돱瑜?利됱떆 留뚮뱾???쒕┰?덈떎.
          </p>
        </div>
      )}

      {/* Recipe Cards List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {recipes.map((recipe, index) => (
          <div
            key={index}
            className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col justify-between space-y-3 hover:shadow-sm transition-all"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-mint-surface text-light-primary border border-sage-tint">
                  {recipe.category || '異붿쿇 ?붾━'}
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

              {/* Ingredients Details */}
              <div className="space-y-1.5 text-xs pt-2 border-t">
                <div>
                  <span className="font-bold text-emerald-800 block mb-1">
                    ?????됱옣怨?蹂댁쑀 ?щ즺:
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
                      + 異붽? ?꾩슂 ?щ즺/議곕?猷?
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

              {/* Steps */}
              <div className="pt-2 border-t space-y-1 text-xs">
                <span className="font-bold text-slate-700 block">議곕━ ?쒖꽌:</span>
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

            {/* Cook action */}
            <div className="pt-3 border-t flex items-center justify-between">
              <span className="text-[10px] text-slate-400">?ъ슜???щ즺 ?먮룞 李④컧</span>
              <button
                onClick={() => handleCookRecipe(recipe)}
                className="px-3 py-1.5 bg-light-primary text-white rounded-lg text-xs font-bold hover:opacity-90 flex items-center gap-1 shadow-xs cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm">skillet</span>
                <span>???붾━ 留뚮뱾湲?(?섎웾 李④컧)</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
