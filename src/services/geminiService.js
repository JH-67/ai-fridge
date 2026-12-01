/**
 * Gemini API Client for FridgeOn (냉장고ON)
 *
 * 호출 순서:
 * 1. Netlify Functions(/.netlify/functions/gemini) — 서버에 숨겨 둔 GEMINI_API_KEY 사용 (권장)
 * 2. 아래 경우에는 브라우저에서 직접 Gemini를 호출합니다 (앱 'API 설정'에 입력한 키 또는 VITE_GEMINI_API_KEY 사용)
 *    - Netlify 함수가 없거나 연결되지 않을 때 (예: npm run dev 로컬 실행)
 *    - 서버에 GEMINI_API_KEY가 설정되지 않았을 때
 *    - 서버 처리 시간(10초)을 넘었을 때 (브라우저 직접 호출은 시간 제한이 없음)
 *
 * 모델: gemini-3.5-flash-lite(빠름) → 실패 시 gemini-3.8-flash (서버 함수와 같은 순서)
 */

import {
  buildImageRequest, buildRecipeRequest, buildReceiptRequest, buildDateRequest, buildOrderRequest, parseGeminiJson,
  THINKING_OPTIONS, withThinking, isThinkingConfigError
} from '../shared/geminiPrompts';
import { sameDishKey } from '../utils/recipeUtils';

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const CANDIDATE_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash'
];

// 레시피 추천에 보낼 최대 식재료 수 (소비기한이 가까운 순)
const MAX_RECIPE_INGREDIENTS = 60;

// 사용자에게 바로 보여줄 오류 (다른 방법으로 다시 시도해도 소용없는 오류)
class GeminiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'GeminiError';
    this.status = status;
  }
}

// ---------- 1. Netlify 함수 호출 ----------

/**
 * @returns {Promise<{ok: true, result: any[]} | {ok: false, canFallback: boolean, status?: number, message?: string}>}
 */
async function callNetlifyFunction(action, payload) {
  let res;
  try {
    res = await fetch('/.netlify/functions/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, payload })
    });
  } catch (err) {
    // 인터넷 끊김 또는 함수 서버 없음
    console.warn('[냉장고ON API] Netlify 함수에 연결할 수 없습니다:', err);
    return { ok: false, canFallback: true };
  }

  // 응답은 한 번만 읽을 수 있으므로 텍스트로 받은 뒤 JSON으로 바꿉니다.
  const text = await res.text().catch(() => '');
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch (e) {
    data = null;
  }

  // JSON이 아닌 응답 = 함수가 없는 환경 (로컬 vite 개발 서버, 404 페이지 등)
  if (!data) {
    console.warn(`[냉장고ON API] Netlify 함수 응답이 없습니다 (HTTP ${res.status}). 직접 호출로 전환합니다.`);
    return { ok: false, canFallback: true, status: res.status };
  }

  if (res.ok && Array.isArray(data.result)) {
    if (data.usedModel) console.log(`[냉장고ON API] 사용된 모델: ${data.usedModel}`);
    return { ok: true, result: data.result };
  }

  const status = res.status;
  const error = data.error || {};
  console.error('[냉장고ON API] Netlify 오류:', status, error.message, error.logs || '');

  // 서버 키 미설정 / 서버 시간 초과 / 함수 없음 → 브라우저 직접 호출로 이어서 시도 가능
  if (error.type === 'CONFIG_ERROR' || status === 504 || status === 404 || status === 405) {
    return { ok: false, canFallback: true, status, message: error.message };
  }

  return { ok: false, canFallback: false, status, message: error.message || `요청 처리 실패 (HTTP ${status})` };
}

// ---------- 2. 브라우저에서 직접 Gemini 호출 ----------

function buildRequestBody(action, payload) {
  if (action === 'analyze_image') return buildImageRequest(payload);
  if (action === 'recommend_recipe') return buildRecipeRequest(payload);
  if (action === 'analyze_receipt') return buildReceiptRequest(payload);
  if (action === 'read_date') return buildDateRequest(payload);
  if (action === 'analyze_order') return buildOrderRequest(payload);
  throw new GeminiError(`알 수 없는 요청입니다: ${action}`);
}

async function callGeminiDirect(action, payload, apiKey, onRetryStatus) {
  const requestBody = buildRequestBody(action, payload);
  const retryDelays = [2000, 4000]; // 503(혼잡)일 때 같은 모델 재시도 대기
  const logs = [];
  const notify = (msg) => onRetryStatus && onRetryStatus(msg);

  for (const model of CANDIDATE_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    let tIdx = 0; // 생각 줄이기 설정 (모델이 거절하면 다음 설정)
    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
      let res;
      try {
        console.log(`[직접 Gemini 호출] 모델: ${model} (시도 ${attempt + 1})`);
        res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(withThinking(requestBody, THINKING_OPTIONS[tIdx]))
        });
      } catch (err) {
        // 네트워크 오류 → 잠시 후 재시도
        logs.push({ model, attempt: attempt + 1, error: err.message });
        if (attempt < retryDelays.length) {
          notify('AI 분석을 진행하고 있습니다. 잠시만 기다려 주세요.');
          await delay(retryDelays[attempt]);
          continue;
        }
        break;
      }

      if (res.ok) {
        const data = await res.json();
        console.log(`[직접 Gemini 호출] 모델 ${model} 응답 성공`);
        return parseGeminiJson(data);
      }

      const errData = await res.json().catch(() => ({}));
      const status = res.status;
      const msg = errData.error?.message || `HTTP ${status}`;
      logs.push({ model, attempt: attempt + 1, status, message: msg });

      if (isThinkingConfigError(status, msg) && tIdx < THINKING_OPTIONS.length - 1) {
        tIdx++;
        attempt--; // 설정만 바꿔 다시 시도 (횟수에 넣지 않음)
        continue;
      }

      if (status === 401 || status === 403) {
        throw new GeminiError(`Gemini API 키가 유효하지 않거나 사용 권한이 없습니다. (HTTP ${status}) 키를 다시 확인해 주세요.`, status);
      }
      if (status === 400) {
        if (/api key/i.test(msg)) {
          throw new GeminiError('Gemini API 키가 올바르지 않습니다. 앱의 API 설정에서 키를 다시 확인해 주세요.', status);
        }
        throw new GeminiError(`요청 형식 오류 (HTTP 400): ${msg}`, status);
      }

      if (status === 503 && attempt < retryDelays.length) {
        const waitTime = retryDelays[attempt];
        notify(`AI 분석을 진행하고 있습니다. 잠시만 기다려 주세요. (${waitTime / 1000}초 후 재시도)`);
        await delay(waitTime);
        continue;
      }

      // 404(모델 없음), 429(한도 초과), 503 재시도 소진, 기타 → 다음 모델
      notify('AI 분석을 진행하고 있습니다. 잠시만 기다려 주세요. (다른 모델로 전환 중)');
      break;
    }
  }

  console.error('모든 후보 모델 실패. 진단 로그:', logs);
  const last = logs[logs.length - 1] || {};
  if (logs.some(l => l.status === 503)) {
    throw new GeminiError('Gemini AI 사용자가 많아 지금은 응답할 수 없습니다(503). 잠시 후 다시 시도해 주세요.', 503);
  }
  if (logs.some(l => l.status === 429)) {
    throw new GeminiError('API 호출 한도를 넘었습니다(429). 잠시 후 다시 시도해 주세요.', 429);
  }
  if (logs.some(l => l.status === 404)) {
    throw new GeminiError('지정된 AI 모델을 찾을 수 없습니다(404). 모델 설정을 확인해 주세요.', 404);
  }
  throw new GeminiError(`AI 모델 연결 실패: ${last.message || last.error || '인터넷 연결을 확인해 주세요.'}`);
}

// ---------- 공통 진입점 ----------

async function callGeminiBackend(action, payload, userApiKey = '', onRetryStatus = null) {
  // 1) Netlify 함수 먼저
  const server = await callNetlifyFunction(action, payload);
  if (server.ok) return server.result;
  if (!server.canFallback) {
    throw new GeminiError(server.message, server.status);
  }

  // 2) 브라우저 직접 호출
  const apiKey = (userApiKey || import.meta.env?.VITE_GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    // 서버가 알려준 이유(예: 시간 초과)가 있으면 그것을 먼저 보여줍니다.
    if (server.message && server.status === 504) {
      throw new GeminiError(server.message, 504);
    }
    throw new GeminiError(
      'Gemini API 키가 설정되지 않았습니다.\n' +
      "1) 앱 상단의 열쇠(API 설정) 버튼에서 Google Gemini API 키를 입력하거나,\n" +
      '2) Netlify 환경 변수에 GEMINI_API_KEY를 등록해 주세요.'
    );
  }

  if (server.status === 504) {
    onRetryStatus && onRetryStatus('응답이 늦어 다른 방법으로 다시 시도하고 있습니다...');
  }
  return await callGeminiDirect(action, payload, apiKey, onRetryStatus);
}

export async function analyzeIngredientImage(base64Image, mimeType = 'image/jpeg', userApiKey = '', onRetryStatus = null) {
  return await callGeminiBackend('analyze_image', { base64Image, mimeType }, userApiKey, onRetryStatus);
}

/**
 * 레시피 추천: 사진(imageUrl) 등 무거운 데이터는 빼고 이름·수량·보관·기한만 보냅니다.
 * (사진까지 보내면 Netlify 요청 크기 제한 6MB를 넘을 수 있음)
 */
export async function generateRecipesWithAI(ingredients, userApiKey = '', onRetryStatus = null, options = {}) {
  const byExpiry = (a, b) => (a.expiryDate || '9999-12-31').localeCompare(b.expiryDate || '9999-12-31');
  const slimOf = ({ name, quantity, unit, storage, expiryDate }) => ({ name, quantity, unit, storage, expiryDate });
  const all = (ingredients || []).filter(item => item && item.name).slice().sort(byExpiry);

  const { mode, selectedIds, count, style, avoid } = options;
  const extra = { count, style, avoid };
  if (mode && Array.isArray(selectedIds) && selectedIds.length) {
    // 고른 재료(또는 임박 재료)는 '중심 재료', 나머지는 '곁들일 수 있는 재료'로 보냅니다.
    const idSet = new Set(selectedIds);
    const selected = all.filter(i => idSet.has(i.id)).slice(0, MAX_RECIPE_INGREDIENTS).map(slimOf);
    const others = all.filter(i => !idSet.has(i.id)).slice(0, Math.max(0, MAX_RECIPE_INGREDIENTS - selected.length)).map(slimOf);
    return await callGeminiBackend('recommend_recipe', { mode, selected, others, ...extra }, userApiKey, onRetryStatus);
  }

  // 예전 방식: 전체 재료
  const slim = all.slice(0, MAX_RECIPE_INGREDIENTS).map(slimOf);
  return await callGeminiBackend('recommend_recipe', { ingredients: slim, ...extra }, userApiKey, onRetryStatus);
}

// 한 번에 여러 개를 받을 때 나눠 보낼 요청들 (서로 다른 종류를 부탁해서 겹치지 않게)
// (실측: 한 요청에 4개면 5~9초로 서버 10초 제한에 가까워서, 3개씩 여러 요청을 동시에 보냄)
const RECIPE_STYLES = [
  '밥반찬·국·찌개·조림·볶음 같은 한식 집밥 위주로',
  '덮밥·볶음밥·면 요리 같은 한 그릇 요리 위주로',
  '양식·중식·일식이나 간단한 간식·브런치 위주로'
];
const MORE_STYLES = [
  '앞에서 나온 것과 다른 종류(샐러드·도시락 반찬·안주 등)로',
  '앞에서 나온 것과 다른 색다른 조합이나 다른 나라 요리로'
];
const PER_REQUEST = 3;

const titleKey = (t) => String(t || '').replace(/\s+/g, '').toLowerCase();

/**
 * 레시피 여러 개 받기 (보통 7~9개, 더 보기는 최대 6개)
 * - 한 번에 많이 요청하면 응답이 길어져 서버 시간 제한(약 10초)에 걸리므로, 3개씩 여러 번을 동시에 요청해 합칩니다.
 * - 하나가 실패해도 성공한 쪽 결과는 보여 줍니다. 둘 다 실패하면 오류.
 * @param {object} options { mode, selectedIds, avoid: 이미 받은 요리 이름(더 보기용), more: true면 더 보기 1번 요청 }
 */
export async function generateManyRecipes(ingredients, userApiKey = '', onRetryStatus = null, options = {}) {
  const avoid = Array.isArray(options.avoid) ? options.avoid : [];
  const styles = options.more ? MORE_STYLES : RECIPE_STYLES;
  const ask = (style, avoidList) =>
    generateRecipesWithAI(ingredients, userApiKey, onRetryStatus, { ...options, count: PER_REQUEST, style, avoid: avoidList });

  // 이름이 똑같은 것뿐 아니라, 주재료와 요리 종류가 같은 "사실상 같은 요리"도 하나만 남김
  const ingredientNames = (ingredients || []).map(i => i?.name).filter(Boolean);
  const keysOf = (title) => [titleKey(title), sameDishKey(title, ingredientNames)].filter(Boolean);
  const seen = new Set(avoid.flatMap(keysOf));
  const recipes = [];
  const collect = (results) => results.forEach(r => {
    if (r.status !== 'fulfilled' || !Array.isArray(r.value)) return;
    r.value.forEach(recipe => {
      const keys = keysOf(recipe?.title);
      if (keys.length === 0 || keys.some(k => seen.has(k))) return;
      keys.forEach(k => seen.add(k));
      recipes.push(recipe);
    });
  });

  const results = await Promise.allSettled(styles.map(style => ask(style, avoid)));
  collect(results);

  // 일부 요청이 혼잡(503)·한도(429) 등으로 실패해 결과가 적으면, 잠깐 쉬었다가 실패한 것만 한 번 더
  const failedStyles = styles.filter((_, i) => results[i].status === 'rejected');
  const enough = options.more ? 3 : 5;
  if (failedStyles.length && recipes.length < enough) {
    onRetryStatus && onRetryStatus('레시피를 조금 더 모으는 중...');
    await delay(1500);
    const already = [...avoid, ...recipes.map(r => r.title)];
    for (const style of failedStyles) {
      // 한도에 또 걸리지 않도록 하나씩 차례로
      collect(await Promise.allSettled([ask(style, already)]));
    }
  }

  if (recipes.length === 0) {
    const failed = results.find(r => r.status === 'rejected');
    throw failed ? failed.reason : new Error('새로운 레시피를 찾지 못했어요. 다른 재료를 골라 다시 시도해 주세요.');
  }
  return recipes;
}

/**
 * 영수증 사진 → { purchaseDate, items }
 * (AI가 객체 하나를 돌려주며, 응답 해석기는 배열로 감싸서 주므로 첫 항목을 사용)
 */
export async function analyzeReceiptImage(base64Image, userApiKey = '', onRetryStatus = null) {
  const result = await callGeminiBackend('analyze_receipt', { base64Image, mimeType: 'image/jpeg' }, userApiKey, onRetryStatus);
  const first = Array.isArray(result) ? result[0] : result;
  // 보통: [{ purchaseDate, items: [...] }]
  if (first && Array.isArray(first.items)) {
    return { purchaseDate: typeof first.purchaseDate === 'string' ? first.purchaseDate : '', items: first.items };
  }
  // AI가 품목 배열만 돌려준 경우
  if (Array.isArray(result) && result.length && result.every(r => r && r.name)) {
    return { purchaseDate: '', items: result };
  }
  return { purchaseDate: '', items: [] };
}

/**
 * 온라인 쇼핑몰 주문내역(캡처 사진 또는 붙여 넣은 글) → { purchaseDate, items }
 * 영수증과 같은 모양으로 돌려주므로 화면에서 같은 방식으로 확인·등록합니다.
 */
export async function analyzeOrder({ base64Image = '', text = '' }, userApiKey = '', onRetryStatus = null) {
  const payload = { text };
  if (base64Image) Object.assign(payload, { base64Image, mimeType: 'image/jpeg' });
  const result = await callGeminiBackend('analyze_order', payload, userApiKey, onRetryStatus);
  const first = Array.isArray(result) ? result[0] : result;
  if (first && Array.isArray(first.items)) {
    return { purchaseDate: typeof first.purchaseDate === 'string' ? first.purchaseDate : '', items: first.items };
  }
  if (Array.isArray(result) && result.length && result.every(r => r && r.name)) {
    return { purchaseDate: '', items: result };
  }
  return { purchaseDate: '', items: [] };
}

/** 포장지 날짜 사진 → { date, dateType, rawText, confidence } */
export async function readDateFromImage(base64Image, today, userApiKey = '', onRetryStatus = null) {
  const result = await callGeminiBackend('read_date', { base64Image, mimeType: 'image/jpeg', today }, userApiKey, onRetryStatus);
  const obj = Array.isArray(result) ? result[0] : result;
  return {
    date: typeof obj?.date === 'string' ? obj.date : '',
    dateType: typeof obj?.dateType === 'string' ? obj.dateType : '',
    shelfLifeText: typeof obj?.shelfLifeText === 'string' ? obj.shelfLifeText : '', // 예: "제조일로부터 12일까지"
    rawText: typeof obj?.rawText === 'string' ? obj.rawText : '',
    confidence: Number(obj?.confidence) || 0
  };
}
