/**
 * 냉장고ON Gemini 프록시 (Netlify Function)
 *
 * - GEMINI_API_KEY는 Netlify 환경 변수에서만 읽습니다. (브라우저에 노출되지 않음)
 * - Netlify 함수는 기본적으로 10초가 지나면 강제로 끊깁니다.
 *   그래서 전체 작업을 TIME_BUDGET_MS(약 9초) 안에 끝내도록 재시도·대기 시간을 관리합니다.
 *   시간이 모자라면 504를 돌려주고, 앱(브라우저)이 사용자 키로 직접 호출을 이어서 시도할 수 있습니다.
 */

// generateContent 및 멀티모달 비전 지원 모델 (앞에서부터 순서대로 시도)
const CANDIDATE_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite'
];

// Netlify 기본 제한(10초)보다 조금 짧게 잡은 전체 작업 시간
const TIME_BUDGET_MS = 9000;
// 503(혼잡)일 때 같은 모델로 한 번 더 시도하기 전 대기 시간
const RETRY_WAIT_MS = 1000;
// 남은 시간이 이보다 적으면 새 요청을 시작하지 않음
const MIN_REQUEST_MS = 2500;

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8'
};

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

function jsonResponse(statusCode, body) {
  return { statusCode, headers, body: JSON.stringify(body) };
}

function errorResponse(statusCode, type, message, logs = []) {
  return jsonResponse(statusCode, { error: { code: statusCode, type, message, logs } });
}

function makeError(status, type, message, logs) {
  const err = new Error(message);
  err.status = status;
  err.type = type;
  if (logs) err.logs = logs;
  return err;
}

// ---------- 프롬프트 ----------

function buildImageRequest(payload) {
  const { base64Image, mimeType = 'image/jpeg' } = payload || {};
  const cleanBase64 = (base64Image || '').replace(/^data:image\/[\w.+-]+;base64,/, '');
  if (!cleanBase64) {
    throw makeError(400, 'BAD_REQUEST', '분석할 사진 데이터가 없습니다. 사진을 다시 선택해 주세요.');
  }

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
    generationConfig: {
      temperature: 0.1,
      response_mime_type: 'application/json'
    }
  };
}

function buildRecipeRequest(payload) {
  const { ingredients } = payload || {};
  if (!Array.isArray(ingredients) || ingredients.length === 0) {
    throw makeError(400, 'BAD_REQUEST', '등록된 식재료가 없습니다. 먼저 식재료를 추가해 주세요.');
  }

  const ingredientListStr = ingredients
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
    generationConfig: {
      temperature: 0.3,
      response_mime_type: 'application/json'
    }
  };
}

// ---------- AI 응답 해석 ----------

function parseGeminiJson(data) {
  const candidate = data?.candidates?.[0];
  const text = (candidate?.content?.parts || [])
    .map(p => p.text || '')
    .join('')
    .trim();

  if (!text) {
    const reason = candidate?.finishReason || data?.promptFeedback?.blockReason || '응답 없음';
    throw makeError(502, 'EMPTY_AI_RESPONSE',
      `AI가 결과를 돌려주지 않았습니다(${reason}). 다른 사진으로 바꾸거나 잠시 후 다시 시도해 주세요.`);
  }

  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();
  try {
    const parsed = JSON.parse(cleaned);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch (e) {
    throw makeError(502, 'BAD_AI_RESPONSE',
      'AI 응답 형식이 올바르지 않습니다. 잠시 후 다시 시도해 주세요.');
  }
}

// ---------- 모델 호출 (시간 제한 + 모델 전환) ----------

async function callGeminiWithFallback(apiKey, reqPayload, startTime) {
  const logs = [];
  const timeLeft = () => TIME_BUDGET_MS - (Date.now() - startTime);
  let timedOut = false;

  modelLoop:
  for (const model of CANDIDATE_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    for (let attempt = 1; attempt <= 2; attempt++) {
      if (timeLeft() < MIN_REQUEST_MS) {
        timedOut = true;
        break modelLoop;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), Math.max(1000, timeLeft() - 300));

      try {
        console.log(`[Netlify 함수] ${model} 호출 (시도 ${attempt}, 남은 시간 ${timeLeft()}ms)`);
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(reqPayload),
          signal: controller.signal
        });

        if (response.ok) {
          const data = await response.json();
          return { data, usedModel: model };
        }

        const errJson = await response.json().catch(() => ({}));
        const status = response.status;
        const errMsg = errJson.error?.message || `HTTP ${status}`;
        logs.push({ model, attempt, status, error: errMsg });
        console.error(`[Netlify 함수] ${model} → ${status}: ${errMsg}`);

        // 키 문제 / 요청 형식 문제는 다른 모델로 바꿔도 해결되지 않으므로 즉시 중단
        if (status === 401 || status === 403) {
          throw makeError(status, 'CLIENT_OR_AUTH_ERROR',
            `API 키가 유효하지 않거나 사용 권한이 없습니다. Google AI Studio에서 키를 확인해 주세요. (HTTP ${status})`, logs);
        }
        if (status === 400) {
          throw makeError(400, 'CLIENT_OR_AUTH_ERROR', `API 요청 형식 오류 (HTTP 400): ${errMsg}`, logs);
        }

        // 503(혼잡): 시간이 남아 있으면 같은 모델로 한 번 더, 아니면 다음 모델
        if (status === 503 && attempt === 1 && timeLeft() > RETRY_WAIT_MS + MIN_REQUEST_MS) {
          await delay(RETRY_WAIT_MS);
          continue;
        }

        // 404(모델 없음), 429(한도 초과), 500대 오류 → 다음 모델
        continue modelLoop;
      } catch (err) {
        if (err.type === 'CLIENT_OR_AUTH_ERROR') throw err;

        if (err.name === 'AbortError') {
          logs.push({ model, attempt, status: 504, error: '시간 초과' });
          timedOut = true;
          break modelLoop;
        }

        logs.push({ model, attempt, error: err.message });
        console.error(`[Netlify 함수] ${model} 네트워크 오류:`, err.message);
        continue modelLoop;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  if (timedOut) {
    throw makeError(504, 'TIMEOUT',
      'AI 응답이 늦어 서버 처리 시간을 넘었습니다. 잠시 후 다시 시도해 주세요.', logs);
  }
  if (logs.some(l => l.status === 503)) {
    throw makeError(503, 'ALL_CANDIDATES_FAILED',
      'Gemini AI 사용자가 많아 지금은 응답할 수 없습니다(503). 잠시 후 다시 시도해 주세요.', logs);
  }
  if (logs.some(l => l.status === 429)) {
    throw makeError(429, 'ALL_CANDIDATES_FAILED',
      'API 호출 한도를 넘었습니다(429). 잠시 후 다시 시도해 주세요.', logs);
  }
  if (logs.some(l => l.status === 404)) {
    throw makeError(404, 'ALL_CANDIDATES_FAILED',
      '지정된 AI 모델을 찾을 수 없습니다(404). 모델 이름 설정을 확인해 주세요.', logs);
  }
  const last = logs[logs.length - 1] || {};
  throw makeError(502, 'ALL_CANDIDATES_FAILED',
    `AI 모델 연결 실패: ${last.error || '알 수 없는 오류가 발생했습니다.'}`, logs);
}

// ---------- 진입점 ----------

export async function handler(event) {
  const startTime = Date.now();

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  let requestBody = {};
  if (event.body) {
    try {
      requestBody = JSON.parse(event.body);
    } catch (e) {
      return errorResponse(400, 'BAD_REQUEST', '요청 내용을 읽을 수 없습니다.');
    }
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    // 앱은 이 응답(CONFIG_ERROR)을 받으면 화면에서 입력한 API 키로 직접 호출을 시도합니다.
    return errorResponse(500, 'CONFIG_ERROR',
      '서버 환경 변수에 GEMINI_API_KEY가 설정되지 않았습니다. Netlify 환경 변수에 등록하거나, 앱의 API 설정에서 키를 입력해 주세요.');
  }

  // 사용 가능한 모델 목록 조회 (모델 이름 확인용): GET /.netlify/functions/gemini
  if (event.httpMethod === 'GET' || requestBody.action === 'list_models') {
    try {
      const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
        headers: { 'x-goog-api-key': apiKey }
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        return jsonResponse(response.status, { error: data.error || { message: 'ListModels 호출 실패', code: response.status } });
      }
      const models = (data.models || [])
        .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map(m => ({
          name: m.name?.replace('models/', ''),
          displayName: m.displayName,
          inputTokenLimit: m.inputTokenLimit
        }));
      return jsonResponse(200, {
        configured: CANDIDATE_MODELS.map(name => ({ name, available: models.some(m => m.name === name) })),
        total: models.length,
        models
      });
    } catch (err) {
      return errorResponse(500, 'SERVER_ERROR', err.message || 'ListModels 조회 중 내부 오류 발생');
    }
  }

  if (event.httpMethod !== 'POST') {
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method Not Allowed');
  }

  try {
    const { action, payload } = requestBody;
    let reqPayload;
    if (action === 'analyze_image') reqPayload = buildImageRequest(payload);
    else if (action === 'recommend_recipe') reqPayload = buildRecipeRequest(payload);
    else return errorResponse(400, 'BAD_REQUEST', `알 수 없는 action: ${action}`);

    const { data, usedModel } = await callGeminiWithFallback(apiKey, reqPayload, startTime);
    const result = parseGeminiJson(data);
    return jsonResponse(200, { result, usedModel });
  } catch (error) {
    const statusCode = error.status || 500;
    return errorResponse(statusCode, error.type || 'SERVER_ERROR',
      error.message || '요청 처리 중 내부 오류가 발생했습니다.', error.logs || []);
  }
}
