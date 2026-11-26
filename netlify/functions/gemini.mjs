export async function handler(event, context) {
  // CORS 헤더
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Content-Type': 'application/json; charset=utf-8'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  // API 키를 서버 환경 변수 또는 클라이언트 요청 본문에서 가져오기
  let requestBody = {};
  if (event.body) {
    try {
      requestBody = JSON.parse(event.body);
    } catch (e) {
      requestBody = {};
    }
  }

  const apiKey = process.env.GEMINI_API_KEY || requestBody.apiKey;
  if (!apiKey) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: {
          code: 500,
          type: 'CONFIG_ERROR',
          message: '서버 환경 변수에 GEMINI_API_KEY가 설정되지 않았습니다. Netlify 환경 변수 또는 로컬 .env 파일에 먼저 설정해 주세요.'
        }
      })
    };
  }

  // 1. 사용 가능한 모델 목록 조회
  if (requestBody.action === 'list_models' || event.httpMethod === 'GET') {
    try {
      const listEndpoint = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;
      const response = await fetch(listEndpoint);
      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        return {
          statusCode: response.status,
          headers,
          body: JSON.stringify({ error: errJson.error || { message: 'ListModels 호출 실패', code: response.status } })
        };
      }
      const data = await response.json();

      // generateContent 및 멀티모달 이미지 입력을 지원하는 모델 필터링
      const availableModels = (data.models || []).filter(m => {
        const methods = m.supportedGenerationMethods || [];
        return methods.includes('generateContent');
      });

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          total: availableModels.length,
          models: availableModels.map(m => ({
            name: m.name?.replace('models/', ''),
            displayName: m.displayName,
            description: m.description,
            supportedMethods: m.supportedGenerationMethods,
            inputTokenLimit: m.inputTokenLimit
          }))
        })
      };
    } catch (err) {
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ error: { message: err.message || 'ListModels 조회 중 내부 오류 발생' } })
      };
    }
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: { message: 'Method Not Allowed' } })
    };
  }

  /**
   * 검증된 후보 모델 전략:
   * 1. 기본: gemini-3.8-flash (최신 기본 모델)
   * 2. 폴백: gemini-3.5-flash-lite (generateContent 및 멀티모달 비전 지원 확인)
   */
  const CANDIDATE_MODELS = [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite'
  ];

  const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  // 지수 백오프 503 재시도 및 모델 폴백을 갖춘 요청 호출자
  async function callGeminiWithFallback(reqPayload) {
    // 503 지수 백오프 재시도 지연: 2초 -> 4초
    const retryDelays = [2000, 4000];
    const diagnosticLogs = [];

    for (let mIdx = 0; mIdx < CANDIDATE_MODELS.length; mIdx++) {
      const model = CANDIDATE_MODELS[mIdx];
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

      for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
        try {
          console.log(`[Netlify 함수] 모델 호출: ${model} (시도 ${attempt + 1}/${retryDelays.length + 1})`);
          const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(reqPayload)
          });

          if (response.ok) {
            const data = await response.json();
            return { data, usedModel: model };
          }

          const errJson = await response.json().catch(() => ({}));
          const status = response.status;
          const errMsg = errJson.error?.message || `HTTP ${status}`;

          const logEntry = {
            model,
            attempt: attempt + 1,
            status,
            error: errMsg,
            timestamp: new Date().toISOString()
          };
          diagnosticLogs.push(logEntry);
          console.error(`[Netlify 함수] 모델 ${model}이 ${status}를 반환했습니다:`, errMsg);

          // 1. 503 (고부하 / 서비스 불가)
          if (status === 503) {
            if (attempt < retryDelays.length) {
              const waitTime = retryDelays[attempt];
              console.log(`[Netlify 함수] ${model}에서 503 고부하. ${waitTime}ms 후 재시도...`);
              await delay(waitTime);
              continue; // 동일 모델 재시도
            } else {
              console.warn(`[Netlify 함수] 모델 ${model} 503 재시도 소진. 폴백 모델로 전환 중...`);
              break; // 다음 후보 모델로 전환
            }
          }

          // 2. 404 (모델 없음) -> 재시도 없이 즉시 폴백 모델로 전환
          if (status === 404 || errMsg.toLowerCase().includes('not found')) {
            console.warn(`[Netlify 함수] 모델 ${model} 없음 (404). 즉시 폴백 모델로 전환 중...`);
            break;
          }

          // 3. 429 (요청 한도 / 쿼터 초과) -> 즉시 폴백 모델로 전환
          if (status === 429) {
            console.warn(`[Netlify 함수] 모델 ${model} 요청 한도 초과 (429). 폴백 모델로 전환 중...`);
            break;
          }

          // 4. 400, 401, 403 (클라이언트 또는 인증 오류) -> 무의미한 모델 전환 없이 즉시 중단
          if (status === 401 || status === 403 || status === 400) {
            let userMsg = errMsg;
            if (status === 401 || status === 403) {
              userMsg = 'API 키가 유효하지 않거나 사용 권한이 없습니다. Google AI Studio에서 새 키를 확인해 주세요. (HTTP ' + status + ')';
            } else if (status === 400) {
              userMsg = `API 요청 형식 오류 (HTTP 400): ${errMsg}`;
            }
            const clientErr = new Error(userMsg);
            clientErr.status = status;
            clientErr.code = status;
            clientErr.type = 'CLIENT_OR_AUTH_ERROR';
            throw clientErr;
          }

          // 기타 서버 오류 (500, 502 등) -> 폴백 모델 시도
          break;
        } catch (fetchErr) {
          if (fetchErr.type === 'CLIENT_OR_AUTH_ERROR') {
            throw fetchErr;
          }
          console.error(`[Netlify 함수] ${model} 호출 중 네트워크 오류:`, fetchErr.message);
          diagnosticLogs.push({
            model,
            attempt: attempt + 1,
            error: fetchErr.message,
            timestamp: new Date().toISOString()
          });

          if (attempt < retryDelays.length) {
            await delay(retryDelays[attempt]);
          } else {
            break;
          }
        }
      }
    }

    // "서버 과부하" 뭉뚱그림 대신 구체적인 최종 실패 원인 결정
    const lastLog = diagnosticLogs[diagnosticLogs.length - 1] || {};
    let finalMessage = '';
    let finalCode = lastLog.status || 500;

    if (diagnosticLogs.some(l => l.status === 503)) {
      finalMessage = `기본 모델(gemini-3.8-flash)과 폴백 모델(gemini-3.5-flash-lite) 모두 현재 사용량 과부하(503 High Demand)로 일시적으로 사용할 수 없습니다. 잠시 후 다시 시도해 주세요.`;
      finalCode = 503;
    } else if (diagnosticLogs.some(l => l.status === 404)) {
      finalMessage = `지정된 모델을 찾을 수 없습니다(404). 지원되는 모델 목록을 확인해 주세요.`;
      finalCode = 404;
    } else if (diagnosticLogs.some(l => l.status === 429)) {
      finalMessage = `API 호출 한도 초과(429 Quota Exceeded)가 감지되었습니다. 잠시 후 다시 시도해 주세요.`;
      finalCode = 429;
    } else {
      finalMessage = `AI 모델 연결 실패: ${lastLog.error || '알 수 없는 오류가 발생했습니다.'}`;
    }

    const finalErr = new Error(finalMessage);
    finalErr.status = finalCode;
    finalErr.code = finalCode;
    finalErr.type = 'ALL_CANDIDATES_FAILED';
    finalErr.logs = diagnosticLogs;
    throw finalErr;
  }

  try {
    const { action, payload } = requestBody;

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

      const reqPayload = {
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

      const { data, usedModel } = await callGeminiWithFallback(reqPayload);
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      const cleaned = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
      const items = JSON.parse(cleaned);

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          result: Array.isArray(items) ? items : [items],
          usedModel
        })
      };
    }
    else if (action === 'recommend_recipe') {
      const { ingredients } = payload || {};
      const ingredientListStr = (ingredients || [])
        .map(item => `- ${item.name} (${item.quantity}${item.unit}, 보관: ${item.storage || "냉장실"}, 소비기한: ${item.expiryDate || "미입력"})`)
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
   - usedIngredients: 냉장고 보유 재료 중 사용하는 재료 이름 배열
   - missingIngredients: 냉장고에 없어 추가로 필요한 재료/양념 배열
   - steps: 상세 조리 순서 3~5개 배열 (한국어)
   - tip: 유용한 요리 팁 (한국어)
3. 반드시 정확히 3개의 순수 JSON 배열만 출력해 주세요. 마크다운(\`\`\`json) 없이 JSON만 반환해 주세요.
`;

      const reqPayload = {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          response_mime_type: 'application/json'
        }
      };

      const { data, usedModel } = await callGeminiWithFallback(reqPayload);
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      const cleaned = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
      const recipes = JSON.parse(cleaned);

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          result: Array.isArray(recipes) ? recipes : [recipes],
          usedModel
        })
      };
    }
    else {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: { code: 400, message: `알 수 없는 action: ${action}` } })
      };
    }
  } catch (error) {
    const statusCode = error.status || error.code || 500;
    return {
      statusCode,
      headers,
      body: JSON.stringify({
        error: {
          code: statusCode,
          type: error.type || 'SERVER_ERROR',
          message: error.message || '요청 처리 중 내부 오류가 발생했습니다.',
          logs: error.logs || []
        }
      })
    };
  }
}
