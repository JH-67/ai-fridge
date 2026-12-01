/**
 * 냉장고ON Gemini 프록시 (Netlify Function)
 *
 * - GEMINI_API_KEY는 Netlify 환경 변수에서만 읽습니다. (브라우저에 노출되지 않음)
 * - Netlify 함수는 기본적으로 10초가 지나면 강제로 끊깁니다.
 *   그래서 전체 작업을 TIME_BUDGET_MS(약 9초) 안에 끝내도록 재시도·대기 시간을 관리합니다.
 *   시간이 모자라면 504를 돌려주고, 앱(브라우저)이 사용자 키로 직접 호출을 이어서 시도할 수 있습니다.
 */

// 요청 문구와 응답 해석은 앱과 함께 쓰는 파일에서 가져옵니다.
import {
  buildImageRequest, buildRecipeRequest, buildReceiptRequest, buildDateRequest, buildOrderRequest, parseGeminiJson,
  THINKING_OPTIONS, withThinking, isThinkingConfigError
} from '../../src/shared/geminiPrompts.js';

// generateContent 및 멀티모달 비전 지원 모델 (앞에서부터 순서대로 시도)
// 실제 배포 환경에서 재 보니 gemini-3.8-flash는 자주 혼잡(503)하고 느려서 10초 제한에 걸렸고,
// gemini-3.5-flash-lite는 사진 인식·레시피 모두 제한 안에 답했습니다. → 빠른 lite를 먼저, flash는 예비로.
const CANDIDATE_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash'
];

// Netlify 기본 제한(10초)보다 조금 짧게 잡은 전체 작업 시간
const TIME_BUDGET_MS = 9000;
// 503(혼잡)일 때 같은 모델로 한 번 더 시도하기 전 대기 시간
const RETRY_WAIT_MS = 1000;
// 남은 시간이 이보다 적으면 새 요청을 시작하지 않음
const MIN_REQUEST_MS = 2500;
// 마지막이 아닌 모델에 줄 최대 시간
// (실측: 예비 모델 gemini-3.8-flash가 더 느리고 자주 혼잡해서, 빠른 첫 모델을 일찍 끊으면 오히려 손해 → 거의 전체 시간을 줌.
//  예비 모델은 첫 모델이 빨리 실패(혼잡·없음·한도)했을 때만 씀)
const FIRST_MODELS_MAX_MS = 8500;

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

// ---------- 모델 호출 (시간 제한 + 모델 전환 + 생각 줄이기) ----------

// 모델별로 받아들여진 '생각 설정' 번호 (함수가 다시 쓰일 때 거절됐던 설정을 반복하지 않도록 기억)
const thinkingChoice = {};

async function callGeminiWithFallback(apiKey, reqPayload, startTime) {
  const logs = [];
  const timeLeft = () => TIME_BUDGET_MS - (Date.now() - startTime);
  let timedOut = false;

  modelLoop:
  for (let mIdx = 0; mIdx < CANDIDATE_MODELS.length; mIdx++) {
    const model = CANDIDATE_MODELS[mIdx];
    const isLastModel = mIdx === CANDIDATE_MODELS.length - 1;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    let attempt = 1;

    while (attempt <= 2) {
      if (timeLeft() < MIN_REQUEST_MS) {
        timedOut = true;
        break modelLoop;
      }

      // 마지막 모델이 아니면 남은 시간을 다 쓰지 않고, 다음(더 빠른) 모델에게 시간을 남겨 둠
      const limit = isLastModel ? timeLeft() - 300 : Math.min(FIRST_MODELS_MAX_MS, timeLeft() - 300);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), Math.max(1000, limit));
      const tIdx = thinkingChoice[model] ?? 0;
      const body = withThinking(reqPayload, THINKING_OPTIONS[tIdx]);
      const started = Date.now();

      try {
        console.log(`[Netlify 함수] ${model} 호출 (시도 ${attempt}, 생각 설정 ${JSON.stringify(THINKING_OPTIONS[tIdx])}, 제한 ${limit}ms)`);
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(body),
          signal: controller.signal
        });

        if (response.ok) {
          const data = await response.json();
          console.log(`[Netlify 함수] ${model} 성공 (${Date.now() - started}ms)`);
          return { data, usedModel: model };
        }

        const errJson = await response.json().catch(() => ({}));
        const status = response.status;
        const errMsg = errJson.error?.message || `HTTP ${status}`;
        logs.push({ model, attempt, status, error: errMsg });
        console.error(`[Netlify 함수] ${model} → ${status}: ${errMsg}`);

        // 이 모델이 '생각 설정'을 받지 않으면 다음 설정으로 바로 다시 시도 (시도 횟수에 넣지 않음)
        if (isThinkingConfigError(status, errMsg) && tIdx < THINKING_OPTIONS.length - 1) {
          thinkingChoice[model] = tIdx + 1;
          continue;
        }

        // 키 문제 / 요청 형식 문제는 다른 모델로 바꿔도 해결되지 않으므로 즉시 중단
        if (status === 401 || status === 403) {
          throw makeError(status, 'CLIENT_OR_AUTH_ERROR',
            `API 키가 유효하지 않거나 사용 권한이 없습니다. Google AI Studio에서 키를 확인해 주세요. (HTTP ${status})`, logs);
        }
        if (status === 400) {
          throw makeError(400, 'CLIENT_OR_AUTH_ERROR', `API 요청 형식 오류 (HTTP 400): ${errMsg}`, logs);
        }

        // 503(혼잡): 다음 모델이 있으면 바로 넘어가고, 마지막 모델일 때만 시간이 남으면 한 번 더
        if (status === 503 && isLastModel && attempt === 1 && timeLeft() > RETRY_WAIT_MS + MIN_REQUEST_MS) {
          await delay(RETRY_WAIT_MS);
          attempt++;
          continue;
        }

        // 404(모델 없음), 429(한도 초과), 500대 오류 → 다음 모델
        continue modelLoop;
      } catch (err) {
        if (err.type === 'CLIENT_OR_AUTH_ERROR') throw err;

        if (err.name === 'AbortError') {
          logs.push({ model, attempt, status: 504, error: `시간 초과 (${Date.now() - started}ms)` });
          if (isLastModel) {
            timedOut = true;
            break modelLoop;
          }
          continue modelLoop; // 느린 모델은 건너뛰고 다음 모델로
        }

        logs.push({ model, attempt, error: err.message });
        console.error(`[Netlify 함수] ${model} 네트워크 오류:`, err.message);
        continue modelLoop;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  if (timedOut || (logs.length && logs.every(l => l.status === 504))) {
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
    else if (action === 'analyze_receipt') reqPayload = buildReceiptRequest(payload);
    else if (action === 'read_date') reqPayload = buildDateRequest(payload);
    else if (action === 'analyze_order') reqPayload = buildOrderRequest(payload);
    else return errorResponse(400, 'BAD_REQUEST', `알 수 없는 action: ${action}`);

    const { data, usedModel } = await callGeminiWithFallback(apiKey, reqPayload, startTime);
    const result = parseGeminiJson(data);
    return jsonResponse(200, { result, usedModel, elapsedMs: Date.now() - startTime });
  } catch (error) {
    const statusCode = error.status || 500;
    return errorResponse(statusCode, error.type || 'SERVER_ERROR',
      error.message || '요청 처리 중 내부 오류가 발생했습니다.', error.logs || []);
  }
}
