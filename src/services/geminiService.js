/**
 * Gemini API Client for FridgeOn (냉장고ON)
 * 보안 및 유연성 전략:
 * 1. 우선: Netlify Functions 서버리스 엔드포인트 (/.netlify/functions/gemini)
 *    -> GEMINI_API_KEY를 서버에서 안전하게 숨깁니다.
 * 2. 폴백: 로컬 개발 또는 사용자가 UI에서 직접 키를 입력한 경우 클라이언트 직접 호출.
 *
 * 검증된 모델 아키텍처:
 * - 기본 모델: gemini-3.8-flash (최신 고속 멀티모달 비전 모델)
 * - 검증된 폴백: gemini-3.5-flash-lite (generateContent 및 멀티모달 비전 지원 확인)
 *
 * 오류 및 재시도 전략:
 * - 503 (고부하): 2초, 4초 지수 백오프 후 gemini-3.5-flash-lite로 폴백
 * - 404 (모델 없음): 즉시 폴백 모델로 전환 (불필요한 재시도 없음)
 * - 429 (요청 한도): 즉시 폴백 모델로 전환
 * - 401 / 403 (잘못된 키): 무의미한 모델 전환 없이 즉시 사용자에게 알림
 * - 정확한 진단 오류: 특정 상태가 발생했을 때 "서버 과부하"로 뭉뚱그리지 않음
 */

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// generateContent 및 멀티모달 비전 지원이 확인된 활성 모델
const CANDIDATE_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite'
];

async function callGeminiBackend(action, payload, userApiKey = "", onRetryStatus = null) {
  // 1. Netlify Functions 엔드포인트 우선 시도
  try {
    const netlifyRes = await fetch('/.netlify/functions/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, payload })
    });

    if (netlifyRes.ok) {
      const data = await netlifyRes.json();
      if (data.result) {
        if (data.usedModel) {
          console.log(`[냉장고ON API] 성공적으로 사용된 모델: ${data.usedModel}`);
        }
        return data.result;
      }
    }

    const errData = await netlifyRes.json().catch(() => ({}));
    const status = netlifyRes.status;

    // Netlify 함수가 명확한 오류와 함께 응답한 경우
    if (errData.error) {
      console.error("[냉장고ON API Netlify 오류 로그]:", errData.error.logs || errData.error);

      if (status === 401 || status === 403) {
        throw new Error('API 키가 유효하지 않거나 사용 권한이 없습니다. (HTTP ' + status + ') Google AI Studio에서 새 키를 확인해 주세요.');
      }
      if (status === 400) {
        throw new Error(`요청 형식 오류 (HTTP 400): ${errData.error.message}`);
      }
      if (status === 429) {
        throw new Error('API 호출 한도 초과(429 Quota Exceeded)가 감지되었습니다. 잠시 후 다시 시도해 주세요.');
      }
      if (status === 503) {
        throw new Error('Gemini AI 모델 서비스 과부하(503 High Demand): 기본 모델과 폴백 모델(gemini-3.5-flash-lite) 모두 현재 혼잡합니다. 잠시 후 다시 시도해 주세요.');
      }
      if (status === 404) {
        throw new Error('요청한 Gemini 모델을 찾을 수 없습니다 (404 Not Found).');
      }
      if (status !== 405) {
        throw new Error(errData.error.message || `요청 처리 실패 (HTTP ${status})`);
      }
    }
  } catch (err) {
    if (err.message && !err.message.includes('Failed to fetch') && !err.message.includes('NetworkError')) {
      throw err;
    }
    console.warn("Netlify 함수에 접근할 수 없어 직접 멀티 모델 폴백을 실행합니다...", err);
  }

  // 2. 직접 Gemini API 호출 (검증된 모델 폴백 체인)
  const apiKey = userApiKey || (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GEMINI_API_KEY) || "";

  if (!apiKey) {
    throw new Error(
      "Gemini API 키가 설정되지 않았습니다.\n" +
      "1) 앱 헤더의 'API 설정' 버튼에서 Google Gemini API 키를 입력해 주시거나,\n" +
      "2) Netlify 환경 변수에 GEMINI_API_KEY를 등록해 주세요."
    );
  }

  let requestBody = null;
  if (action === 'analyze_image') {
    const { base64Image, mimeType = 'image/jpeg' } = payload || {};
    const cleanBase64 = (base64Image || '').replace(/^data:image\/\w+;base64,/, '');

    const prompt = `
당신은 냉장고 식재료 분석 AI입니다.
업로드된 이미지를 꼼꼼히 분석하여 실제로 보이는 식재료 정보를 추출하고 순수 JSON 배열로 반환해 주세요.

규칙:
1. 사진에 명확하게 보이는 식재료만 인식해 주세요.
2. 사진상으로 판단하기 어려운 항목은 추측하여 추가하지 마세요.
3. 각 항목 필드:
   - name: 식재료 이름 (예: "토마토", "닭가슴살", "두부", "우유") — 반드시 한국어로 작성
   - category: '채소류', '과일류', '수산물', '육류/계란', '유제품', '가공식품', '곡류/잡곡', '양념/소스', '기타' 중 하나
   - storage: '냉장실', '냉동실', '신선실', '실온보관' 중 적합한 보관 장소
   - quantity: 사진에서 추정 가능한 수량 (추정 어려우면 1)
   - unit: 단위 (개, 팩, 봉, g, kg, ml, L 등)
   - expiryDate: 사진 이미지에서 소비기한/유통기한 날짜(YYYY-MM-DD 형식)가 명확하게 보이는 경우에만 해당 날짜를 문자열로 넣고, 사진상에 표시가 없으면 반드시 빈 문자열("")로 넣어 주세요. (임의의 날짜 추가 금지)
   - confidence: 인식 신뢰도(1~100 정수)
   - memo: 식재료 상태에 대한 간단한 메모 (한국어로 작성)
4. 반드시 순수 JSON 배열만 출력해 주세요. 마크다운 코드블록(\`\`\`json)은 포함하지 마세요.
`;

    requestBody = {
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
  } else if (action === 'recommend_recipe') {
    const { ingredients } = payload || {};
    const ingredientListStr = (ingredients || [])
      .map(item => `- ${item.name} (${item.quantity}${item.unit}, 보관: ${item.storage || "냉장실"}, 소비기한: ${item.expiryDate || "미입력"})`)
      .join("\n");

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
   - usedIngredients: 냉장고 보유 재료 중 사용하는 재료 이름 배열
   - missingIngredients: 냉장고에 없어 추가로 필요한 재료/양념 배열
   - steps: 상세 조리 순서 3~5개 배열 (한국어)
   - tip: 유용한 요리 팁 (한국어)
3. 반드시 정확히 3개의 순수 JSON 배열만 출력해 주세요. 마크다운(\`\`\`json) 없이 JSON만 반환해 주세요.
`;

    requestBody = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.3,
        response_mime_type: 'application/json'
      }
    };
  }

  const retryDelays = [2000, 4000];
  const diagnosticLogs = [];

  for (let mIdx = 0; mIdx < CANDIDATE_MODELS.length; mIdx++) {
    const currentModel = CANDIDATE_MODELS[mIdx];
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${currentModel}:generateContent?key=${apiKey}`;

    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
      try {
        console.log(`[직접 Gemini 호출] 모델: ${currentModel} (시도 ${attempt + 1})`);
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody)
        });

        if (res.ok) {
          const data = await res.json();
          const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
          const cleaned = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
          const parsed = JSON.parse(cleaned);
          console.log(`[직접 Gemini 호출] 모델 ${currentModel}이 성공적으로 응답했습니다.`);
          return Array.isArray(parsed) ? parsed : [parsed];
        }

        const errData = await res.json().catch(() => ({}));
        const status = res.status;
        const msg = errData.error?.message || `HTTP ${status}`;

        diagnosticLogs.push({
          model: currentModel,
          attempt: attempt + 1,
          status,
          message: msg,
          time: new Date().toISOString()
        });

        // 1. 503 (고부하) 처리
        if (status === 503) {
          if (attempt < retryDelays.length) {
            const waitTime = retryDelays[attempt];
            if (onRetryStatus) {
              onRetryStatus(`AI 분석을 진행하고 있습니다. 잠시만 기다려 주세요. (${waitTime / 1000}초 후 재시도)`);
            }
            await delay(waitTime);
            continue;
          } else {
            console.warn(`[직접 Gemini 호출] 모델 ${currentModel} 503 재시도 소진. 폴백 모델로 전환 중...`);
            if (onRetryStatus) {
              onRetryStatus('AI 분석을 진행하고 있습니다. 잠시만 기다려 주세요. (폴백 모델로 전환 중)');
            }
            break; // 폴백 모델로 전환
          }
        }

        // 2. 404 (모델 없음) -> 대기 없이 즉시 폴백 모델로 전환
        if (status === 404 || msg.toLowerCase().includes('not found')) {
          console.warn(`[직접 Gemini 호출] 모델 ${currentModel} 없음 (404). 폴백 모델로 전환 중...`);
          if (onRetryStatus) {
            onRetryStatus('AI 분석을 진행하고 있습니다. 잠시만 기다려 주세요. (폴백 모델로 전환 중)');
          }
          break;
        }

        // 3. 429 (요청 한도) -> 즉시 폴백 모델로 전환
        if (status === 429) {
          console.warn(`[직접 Gemini 호출] ${currentModel}에서 요청 한도 (429) 감지. 폴백 모델로 전환 중...`);
          if (onRetryStatus) {
            onRetryStatus('AI 분석을 진행하고 있습니다. 잠시만 기다려 주세요. (폴백 모델로 전환 중)');
          }
          break;
        }

        // 4. 401 / 403 (잘못된 키) 처리
        if (status === 401 || status === 403) {
          throw new Error('Gemini API 키가 유효하지 않거나 사용 권한이 없습니다. (HTTP ' + status + ') 키를 다시 확인해 주세요.');
        }

        // 5. 400 (잘못된 요청) 처리
        if (status === 400) {
          throw new Error(`요청 형식 오류 (HTTP 400): ${msg}`);
        }

        break;
      } catch (err) {
        if (err.message && (err.message.includes('API') || err.message.includes('400') || err.message.includes('401') || err.message.includes('403'))) {
          throw err;
        }
        console.error(`[직접 Gemini 호출] ${currentModel} 호출 오류:`, err);
        diagnosticLogs.push({
          model: currentModel,
          attempt: attempt + 1,
          error: err.message,
          time: new Date().toISOString()
        });

        if (attempt < retryDelays.length) {
          if (onRetryStatus) {
            onRetryStatus('AI 분석을 진행하고 있습니다. 잠시만 기다려 주세요.');
          }
          await delay(retryDelays[attempt]);
        } else {
          break;
        }
      }
    }
  }

  // 뭉뚱그린 "서버 과부하" 대신 정확한 진단 보고
  console.error("모든 후보 모델 실패. 전체 진단 로그:", diagnosticLogs);
  const lastLog = diagnosticLogs[diagnosticLogs.length - 1] || {};

  if (diagnosticLogs.some(l => l.status === 503)) {
    throw new Error('Gemini AI 모델 서비스 과부하(503 High Demand): 기본 모델과 폴백 모델(gemini-3.5-flash-lite) 모두 현재 혼잡합니다. 잠시 후 다시 시도해 주세요.');
  } else if (diagnosticLogs.some(l => l.status === 404)) {
    throw new Error('지정된 AI 모델을 찾을 수 없습니다(404 Not Found). 모델 설정을 확인해 주세요.');
  } else if (diagnosticLogs.some(l => l.status === 429)) {
    throw new Error('API 호출 한도 초과(429 Quota Exceeded)가 감지되었습니다. 잠시 후 다시 시도해 주세요.');
  } else {
    throw new Error(`AI 모델 연결 실패: ${lastLog.message || lastLog.error || '알 수 없는 오류가 발생했습니다.'}`);
  }
}

export async function analyzeIngredientImage(base64Image, mimeType = "image/jpeg", userApiKey = "", onRetryStatus = null) {
  return await callGeminiBackend('analyze_image', { base64Image, mimeType }, userApiKey, onRetryStatus);
}

export async function generateRecipesWithAI(ingredients, userApiKey = "", onRetryStatus = null) {
  return await callGeminiBackend('recommend_recipe', { ingredients }, userApiKey, onRetryStatus);
}
