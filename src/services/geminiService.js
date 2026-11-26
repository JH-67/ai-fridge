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
 * 모델: gemini-3.8-flash → 실패 시 gemini-3.5-flash-lite
 */

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const CANDIDATE_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite'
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
  if (action === 'analyze_image') {
    const { base64Image, mimeType = 'image/jpeg' } = payload || {};
    const cleanBase64 = (base64Image || '').replace(/^data:image\/[\w.+-]+;base64,/, '');

    const prompt = `
당신은 냉장고 식재료 분석 AI입니다.
업로드된 이미지를 꼼꼼히 분석하여 실제로 보이는 식재료 정보를 추출하고 순수 JSON 배열로 반환해 주세요.

규칙:
1. 사진에 명확하게 보이는 식재료만 인식해 주세요.
2. 사진상으로 판단하기 어려운 항목은 추측하여 추가하지 마세요.
3. 각 항목 필드:
   - name: 식재료 이름 (예: "토마토", "닭가슴살", "두부", "우유") — 반드시 자연스러운 한국어로 작성
   - category: '채소류', '과일류', '수산물', '육류/계란', '유제품', '가공식품', '곡류/잡곡', '양념/소스', '기타' 중 하나
   - storage: '냉장실', '냉동실', '신선실', '실온보관' 중 적합한 보관 장소
   - quantity: 사진에서 추정 가능한 수량 (추정 어려우면 1)
   - unit: 단위 (개, 팩, 봉, g, kg, ml, L 등)
   - expiryDate: 사진 이미지에서 소비기한/유통기한 날짜(YYYY-MM-DD 형식)가 명확하게 보이는 경우에만 해당 날짜를 문자열로 넣고, 사진상에 표시가 없으면 반드시 빈 문자열("")로 넣어 주세요. (임의의 날짜 추가 금지)
   - confidence: 인식 신뢰도(1~100 정수)
   - memo: 식재료 상태에 대한 간단한 메모 (한국어로 작성)
4. 식재료가 하나도 보이지 않으면 빈 배열 []을 반환해 주세요.
5. 반드시 순수 JSON 배열만 출력해 주세요. 마크다운 코드블록(\`\`\`json)은 포함하지 마세요.
`;

    return {
      contents: [{
        parts: [
          { text: prompt },
          { inline_data: { mime_type: mimeType, data: cleanBase64 } }
        ]
      }],
      generationConfig: { temperature: 0.1, response_mime_type: 'application/json' }
    };
  }

  if (action === 'recommend_recipe') {
    const { ingredients } = payload || {};
    const ingredientListStr = (ingredients || [])
      .map(item => `- ${item.name} (${item.quantity}${item.unit || ''}, 보관: ${item.storage || '냉장실'}, 소비기한: ${item.expiryDate || '미입력'})`)
      .join('\n');

    const prompt = `
당신은 실용적이고 창의적인 요리 전문가입니다.
사용자의 현재 냉장고에 보관하고 있는 실제 식재료 목록을 바탕으로, 가급적 소비기한이 가까운 재료를 먼저 활용하는 레시피 3가지를 추천해 주세요.

현재 보유 식재료 목록:
${ingredientListStr}

요구사항:
1. 반드시 실제로 보유한 식재료를 주재료로 사용해 주세요.
2. 각 레시피 형식:
   - title: 레시피 이름 (한국어)
   - description: 짧은 소개 및 특징 (한국어)
   - time: 예상 조리 시간 (예: "15분")
   - difficulty: "쉬움" | "보통" | "어려움"
   - category: "한식" | "양식" | "중식" | "일식" | "간식류"
   - usedIngredients: 냉장고 보유 재료 중 사용하는 재료 이름 배열 (목록에 적힌 이름 그대로)
   - missingIngredients: 냉장고에 없어 추가로 필요한 재료/양념 배열
   - steps: 상세 조리 순서 3~5개 배열 (한국어)
   - tip: 유용한 요리 팁 (한국어)
3. 반드시 정확히 3개의 순수 JSON 배열만 출력해 주세요. 마크다운(\`\`\`json) 없이 JSON만 반환해 주세요.
`;

    return {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.3, response_mime_type: 'application/json' }
    };
  }

  throw new GeminiError(`알 수 없는 요청입니다: ${action}`);
}

function parseGeminiJson(data) {
  const candidate = data?.candidates?.[0];
  const text = (candidate?.content?.parts || []).map(p => p.text || '').join('').trim();

  if (!text) {
    const reason = candidate?.finishReason || data?.promptFeedback?.blockReason || '응답 없음';
    throw new GeminiError(`AI가 결과를 돌려주지 않았습니다(${reason}). 다른 사진으로 바꾸거나 잠시 후 다시 시도해 주세요.`);
  }

  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();
  try {
    const parsed = JSON.parse(cleaned);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch (e) {
    throw new GeminiError('AI 응답 형식이 올바르지 않습니다. 잠시 후 다시 시도해 주세요.');
  }
}

async function callGeminiDirect(action, payload, apiKey, onRetryStatus) {
  const requestBody = buildRequestBody(action, payload);
  const retryDelays = [2000, 4000]; // 503(혼잡)일 때 같은 모델 재시도 대기
  const logs = [];
  const notify = (msg) => onRetryStatus && onRetryStatus(msg);

  for (const model of CANDIDATE_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
      let res;
      try {
        console.log(`[직접 Gemini 호출] 모델: ${model} (시도 ${attempt + 1})`);
        res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(requestBody)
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
export async function generateRecipesWithAI(ingredients, userApiKey = '', onRetryStatus = null) {
  const slim = (ingredients || [])
    .filter(item => item && item.name)
    .slice()
    .sort((a, b) => (a.expiryDate || '9999-12-31').localeCompare(b.expiryDate || '9999-12-31'))
    .slice(0, MAX_RECIPE_INGREDIENTS)
    .map(({ name, quantity, unit, storage, expiryDate }) => ({ name, quantity, unit, storage, expiryDate }));

  return await callGeminiBackend('recommend_recipe', { ingredients: slim }, userApiKey, onRetryStatus);
}
