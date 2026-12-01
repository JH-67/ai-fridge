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
 *  - count: 추천 개수 (기본 3, 최대 6) — 한 번에 너무 많이 받으면 느려져서 앱이 여러 번 나눠 요청
 *  - style: 이번 요청에서 중점을 둘 요리 종류 (여러 요청이 서로 겹치지 않도록)
 *  - avoid: 이미 받은 요리 이름 (같은 요리를 또 추천하지 않도록)
 */
export function buildRecipeRequest(payload) {
  const { mode, selected, others, ingredients, style, avoid } = payload || {};
  const count = Math.min(6, Math.max(1, Math.round(Number(payload?.count) || 3)));
  const avoidList = Array.isArray(avoid) ? avoid.filter(t => typeof t === 'string' && t.trim()).slice(0, 40) : [];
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
1. 서로 다른 레시피 ${count}가지를 추천해 주세요.
   - 최소 1가지는 위 냉장고 재료와 기본 양념만으로 만들 수 있는 레시피
   - 최소 1가지는 냉장고에 없는 재료를 추가로 사야 하는 레시피${style ? `
   - 이번에는 ${style}` : ''}${avoidList.length ? `
   - 다음 요리는 이미 추천했으니 제외하고, 겹치지 않는 다른 요리로: ${avoidList.join(', ')}` : ''}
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
   - steps: 조리 순서 3~5단계 배열 (한국어, 각 단계는 짧은 한 문장)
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

// ---------- 영수증 읽기 ----------

function cleanImage(payload, label) {
  const { base64Image, mimeType = 'image/jpeg' } = payload || {};
  const data = (base64Image || '').replace(/^data:image\/[\w.+-]+;base64,/, '');
  if (!data) {
    const err = new Error(`${label} 사진 데이터가 없습니다. 사진을 다시 선택해 주세요.`);
    err.status = 400;
    err.type = 'BAD_REQUEST';
    throw err;
  }
  return { mime_type: mimeType, data };
}

/**
 * 장보기 영수증 사진 → 식재료 목록
 * 결과: { purchaseDate: "YYYY-MM-DD" | "", items: [{ rawName, name, category, storage, quantity, unit, isFood }] }
 */
export function buildReceiptRequest(payload) {
  const image = cleanImage(payload, '영수증');
  const prompt = `
당신은 장보기 영수증을 읽는 AI입니다. 사진 속 영수증의 구매 품목을 읽어 냉장고 등록용 목록으로 정리해 주세요.

규칙:
1. 영수증에 실제로 인쇄된 품목만 읽으세요. 보이지 않거나 흐린 줄은 추측해서 만들지 마세요.
2. 각 품목 필드:
   - rawName: 영수증에 적힌 상품명 그대로
   - name: 알아보기 쉬운 자연스러운 한국어 식재료 이름 (브랜드·용량 표기는 빼거나 간단히. 예: "CJ햇반210g*3" → "햇반", "서울우유1L" → "우유")
   - isFood: 먹는 식품·음료·양념이면 true, 봉투·세제·휴지·생활용품·할인/포인트/합계 줄이면 false
   - category: '채소류', '과일류', '수산물', '육류/계란', '유제품', '가공식품', '곡류/잡곡', '양념/소스', '기타' 중 하나
   - storage: '냉장실', '냉동실', '신선실', '실온보관' 중 알맞은 곳
   - quantity: 구매 수량 (영수증 수량 칸 또는 "*3" 같은 표기, 모르면 1)
   - unit: 개, 팩, 봉, 병, 캔, g, kg, ml, L 중 알맞은 것
3. purchaseDate: 영수증의 구매(거래) 날짜를 "YYYY-MM-DD"로. 보이지 않으면 "".
4. 같은 상품이 여러 줄이면 수량을 합쳐 한 줄로.
5. 반드시 순수 JSON 객체 하나만 출력: {"purchaseDate": "...", "items": [ ... ]} (마크다운 금지)
`;
  return {
    contents: [{ parts: [{ text: prompt }, { inline_data: image }] }],
    generationConfig: { temperature: 0.1, response_mime_type: 'application/json' }
  };
}

// ---------- 온라인 주문내역 (쿠팡·마켓컬리 등) ----------

/**
 * 온라인 쇼핑몰 주문내역 → 냉장고 등록용 목록 (영수증과 같은 모양으로 돌려줌)
 * payload: { base64Image?, mimeType?, text? } — 주문내역 화면 캡처 사진, 또는 복사해 붙여 넣은 글 (둘 중 하나 이상)
 * 결과: { purchaseDate, items: [{ rawName, name, isFood, category, storage, quantity, unit }] }
 */
export function buildOrderRequest(payload) {
  const text = String(payload?.text || '').slice(0, 6000).trim();
  const hasImage = !!String(payload?.base64Image || '').trim();
  if (!text && !hasImage) {
    const err = new Error('주문내역 사진이나 글이 없습니다. 캡처를 고르거나 주문내역 글을 붙여 넣어 주세요.');
    err.status = 400;
    err.type = 'BAD_REQUEST';
    throw err;
  }
  const prompt = `
당신은 온라인 쇼핑몰(쿠팡, 마켓컬리, SSG, 이마트몰, 네이버 장보기 등)의 주문내역을 읽는 AI입니다.
${hasImage ? '사진은 주문내역 또는 주문 상세 화면을 캡처한 것입니다.' : ''}${text ? '아래 글은 주문내역 화면에서 복사해 붙여 넣은 것입니다.' : ''}
주문한 상품을 냉장고 등록용 목록으로 정리해 주세요.

규칙:
1. 실제로 보이는 주문 상품만 읽으세요. 추천 상품, 광고, 배송비, 쿠폰, 할인, 합계 줄은 빼세요. 추측해서 만들지 마세요.
2. 각 품목 필드:
   - rawName: 화면에 적힌 상품명 그대로 (길면 앞부분만)
   - name: 알아보기 쉬운 한국어 식재료 이름 (브랜드·용량·옵션은 빼기. 예: "곰곰 국산 콩나물, 300g, 2개" → "콩나물", "[KF365] 1등급 무항생제 대란 30구" → "계란")
   - isFood: 먹는 식품·음료·양념이면 true, 생활용품·주방용품·기타면 false
   - category: '채소류', '과일류', '수산물', '육류/계란', '유제품', '가공식품', '곡류/잡곡', '양념/소스', '기타' 중 하나
   - storage: '냉장실', '냉동실', '신선실', '실온보관' 중 알맞은 곳 (냉동 상품은 냉동실)
   - quantity: 주문 수량 ("2개", "x 2", "수량 2" 등). 상품명 속 묶음 수("300g, 2개")도 수량으로 보세요. 모르면 1
   - unit: 개, 팩, 봉, 병, 캔, g, kg, ml, L 중 알맞은 것
3. purchaseDate: 주문일 또는 도착(배송완료)일을 "YYYY-MM-DD"로. 도착일이 보이면 도착일을 우선. 연도가 없으면 ${new Date().getFullYear()}년으로. 보이지 않으면 "".
4. 같은 상품이 여러 번 나오면 수량을 합쳐 한 줄로.
5. 반드시 순수 JSON 객체 하나만 출력: {"purchaseDate": "...", "items": [ ... ]} (마크다운 금지)
${text ? `\n[붙여 넣은 주문내역 글]\n${text}\n` : ''}`;
  const parts = [{ text: prompt }];
  if (hasImage) parts.push({ inline_data: cleanImage(payload, '주문내역') });
  return {
    contents: [{ parts }],
    generationConfig: { temperature: 0.1, response_mime_type: 'application/json' }
  };
}

// ---------- 포장지의 날짜 읽기 ----------

/**
 * 포장지에 인쇄된 소비기한/유통기한/제조일자 사진 → 날짜
 * payload.today: 기기의 오늘 날짜 (두 자리 연도 해석용)
 * 결과: { date: "YYYY-MM-DD" | "", dateType: "소비기한" | "유통기한" | "제조일자" | "", rawText, confidence }
 */
export function buildDateRequest(payload) {
  const image = cleanImage(payload, '날짜');
  const today = /^\d{4}-\d{2}-\d{2}$/.test(payload?.today || '') ? payload.today : '';
  const prompt = `
당신은 식품 포장지에 인쇄된 날짜를 읽는 AI입니다. 사진에서 날짜 표시를 찾아 읽어 주세요.
${today ? `참고: 오늘은 ${today} 입니다.` : ''}

규칙:
1. 실제로 인쇄된 글자만 읽으세요. 흐려서 확실하지 않으면 date를 ""로 두세요. (추측 금지)
2. 날짜 종류 dateType:
   - "소비기한": 소비기한, 소비기한까지, EXP, Use by 등
   - "유통기한": 유통기한, 까지, Best before, BB 등
   - "제조일자": 제조일자, 제조일, MFG, 생산일 등
   - 종류 글자가 없고 날짜만 있으면 "소비기한"으로 보세요.
3. 여러 날짜가 있으면 소비기한 → 유통기한 → 제조일자 순서로 하나만 고르세요.
4. 형식 해석: "26.12.15", "2026.12.15", "261215", "15/12/26"(일/월/연) 등 → "YYYY-MM-DD". 두 자리 연도는 20XX로.
   소비기한·유통기한이면 오늘과 가까운 앞날짜가 자연스러운 해석입니다.
5. 날짜 대신 기간이 적혀 있으면(예: "제조일로부터 12일까지", "제조일로부터 6개월", "냉장 보관 10일") 그 문구를 shelfLifeText에 그대로 적으세요. 없으면 "".
6. 반드시 순수 JSON 객체 하나만 출력: {"date": "...", "dateType": "...", "shelfLifeText": "...", "rawText": "사진 속 날짜 글자 그대로", "confidence": 1~100} (마크다운 금지)
`;
  return {
    contents: [{ parts: [{ text: prompt }, { inline_data: image }] }],
    generationConfig: { temperature: 0, response_mime_type: 'application/json' }
  };
}
