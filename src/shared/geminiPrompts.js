/**
 * Gemini 요청 문구 (앱과 Netlify 함수가 함께 사용)
 *
 * 예전에는 같은 문구가 src/services/geminiService.js 와 netlify/functions/gemini.mjs 에
 * 두 번 들어 있었습니다. 한쪽만 고치면 서로 달라지므로 이 파일 하나로 모았습니다.
 * (브라우저 기능을 쓰지 않는 순수 JavaScript라서 양쪽에서 모두 불러올 수 있음)
 */

export function buildImageRequest(payload) {
  const { base64Image, mimeType = 'image/jpeg' } = payload || {};
  const cleanBase64 = (base64Image || '').replace(/^data:image\/[\w.+-]+;base64,/, '');
  if (!cleanBase64) {
    const err = new Error('분석할 사진 데이터가 없습니다. 사진을 다시 선택해 주세요.');
    err.status = 400;
    err.type = 'BAD_REQUEST';
    throw err;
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
    generationConfig: { temperature: 0.1, response_mime_type: 'application/json' }
  };
}

const describe = (item) =>
  `- ${item.name} (${item.quantity}${item.unit || ''}, 보관: ${item.storage || '냉장실'}, 소비기한: ${item.expiryDate || '미입력'})`;

/**
 * 레시피 요청
 * payload:
 *  - mode: 'selected'(사용자가 고른 재료 중심) | 'expiring'(임박 재료 우선) | 없음(예전 방식: 전체 재료)
 *  - selected: 중심으로 쓸 재료 목록
 *  - others: 냉장고에 있는 나머지 재료 (곁들여 써도 됨)
 *  - ingredients: 예전 방식의 전체 재료 목록 (호환용)
 */
export function buildRecipeRequest(payload) {
  const { mode, selected, others, ingredients } = payload || {};
  const main = Array.isArray(selected) && selected.length ? selected : (ingredients || []);
  const rest = Array.isArray(selected) && selected.length ? (others || []) : [];

  if (!Array.isArray(main) || main.length === 0) {
    const err = new Error('레시피에 사용할 식재료를 하나 이상 선택해 주세요.');
    err.status = 400;
    err.type = 'BAD_REQUEST';
    throw err;
  }

  const focus = mode === 'expiring'
    ? '아래 "중심 재료"는 소비기한이 임박한 재료입니다. 이 재료들을 최대한 많이, 우선적으로 소비하는 레시피를 추천해 주세요.'
    : mode === 'selected'
      ? '아래 "중심 재료"는 사용자가 직접 고른 재료입니다. 이 재료들을 최대한 활용하는 레시피를 추천해 주세요.'
      : '아래 재료로 만들 수 있는 레시피를 추천하되, 소비기한이 가까운 재료를 먼저 활용해 주세요.';

  const prompt = `
당신은 실용적인 가정 요리 전문가입니다.
${focus}

중심 재료:
${main.map(describe).join('\n')}
${rest.length ? `\n냉장고에 함께 있는 다른 재료 (필요하면 곁들여 사용):\n${rest.map(describe).join('\n')}\n` : ''}
요구사항:
1. 레시피 3가지를 추천해 주세요.
   - 최소 1가지는 위 냉장고 재료와 기본 양념만으로 만들 수 있는 레시피
   - 최소 1가지는 냉장고에 없는 재료를 추가로 사야 하는 레시피
2. 사용자가 어떤 재료를 가지고 있는지는 위 목록만 기준으로 하세요. 목록에 없는 재료(양념 포함)는 가지고 있다고 가정하지 마세요.
3. 각 레시피 형식:
   - title: 요리 이름 (한국어)
   - description: 한두 문장 소개 (한국어)
   - emoji: 이 요리를 나타내는 음식 이모지 1개 (예: "🍳")
   - time: 예상 조리 시간 (예: "15분")
   - difficulty: "쉬움" | "보통" | "어려움"
   - category: "한식" | "양식" | "중식" | "일식" | "간식류"
   - servings: 몇 인분 기준인지 (예: "2인분")
   - ingredients: 이 요리에 필요한 "모든" 재료 배열. 각 항목은 { "name": 재료 이름, "amount": 필요한 양 (예: "200ml", "2개", "1큰술", "약간") }
     · 냉장고 재료를 쓸 때는 name을 위 목록에 적힌 이름 그대로 써 주세요.
   - steps: 조리 순서 3~6단계 배열 (한국어, 각 단계는 한 문장)
   - tip: 유용한 요리 팁 한 문장 (한국어)
4. 반드시 순수 JSON 배열만 출력해 주세요. 마크다운(\`\`\`json) 없이 JSON만 반환해 주세요.
`;

  return {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.4, response_mime_type: 'application/json' }
  };
}

/** Gemini 응답에서 JSON 배열을 꺼냅니다. 실패하면 status/type이 붙은 오류를 던집니다. */
export function parseGeminiJson(data) {
  const candidate = data?.candidates?.[0];
  const text = (candidate?.content?.parts || []).map(p => p.text || '').join('').trim();

  if (!text) {
    const reason = candidate?.finishReason || data?.promptFeedback?.blockReason || '응답 없음';
    const err = new Error(`AI가 결과를 돌려주지 않았습니다(${reason}). 다른 사진으로 바꾸거나 잠시 후 다시 시도해 주세요.`);
    err.status = 502;
    err.type = 'EMPTY_AI_RESPONSE';
    throw err;
  }

  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();
  try {
    const parsed = JSON.parse(cleaned);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch (e) {
    const err = new Error('AI 응답 형식이 올바르지 않습니다. 잠시 후 다시 시도해 주세요.');
    err.status = 502;
    err.type = 'BAD_AI_RESPONSE';
    throw err;
  }
}

// ---------- 응답 속도: '생각' 줄이기 ----------
// 최신 Gemini 모델은 답하기 전에 길게 '생각'해서 느릴 수 있습니다. (Netlify 함수 10초 제한에 걸림)
// 식재료 인식·레시피 추천은 짧게 생각해도 충분하므로 생각 수준을 낮춰 요청합니다.
// 모델마다 받는 설정이 달라서, 거절(400)되면 다음 설정 → 마지막에는 설정 없이 요청합니다.
export const THINKING_OPTIONS = [
  { thinkingLevel: 'minimal' },
  { thinkingLevel: 'low' },
  { thinkingBudget: 0 },
  null // 설정 없이 (모델 기본값)
];

/** 요청에 생각 설정을 넣은 사본 (option이 null이면 원래 요청 그대로) */
export function withThinking(requestBody, option) {
  if (!option) return requestBody;
  return {
    ...requestBody,
    generationConfig: { ...(requestBody.generationConfig || {}), thinkingConfig: option }
  };
}

/** 400 오류가 '생각 설정을 지원하지 않음' 때문인지 */
export function isThinkingConfigError(status, message) {
  return status === 400 && /think/i.test(String(message || ''));
}
