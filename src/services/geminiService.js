/**
 * Gemini API Client for FridgeOn
 * Security & Flexibility Strategy:
 * 1. Primary: Netlify Functions serverless endpoint (/.netlify/functions/gemini)
 *    -> Safely hides GEMINI_API_KEY on the server.
 * 2. Fallback: Direct client-side call if user provided a key via the UI or .env during local standalone dev.
 *
 * Verified Model Architecture:
 * - Primary Default: gemini-3.8-flash (Latest high-speed multimodal vision model)
 * - Verified Fallback: gemini-3.5-flash-lite (Active verified fallback model supporting generateContent & multimodal vision)
 *
 * Error & Retry Strategy:
 * - 503 (High Demand): 2s, 4s exponential backoff wait, then graceful fallback to gemini-3.5-flash-lite.
 * - 404 (Model Not Found): Immediate switch to fallback model (no useless retries).
 * - 429 (Rate Limit): Immediate switch to fallback model.
 * - 401 / 403 (Invalid Key): Immediate notification to user without futile model swaps.
 * - Accurate Diagnostic Error: Never blanket report "server overload" when a specific status occurred.
 */

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Verified active models supporting generateContent & multimodal vision
const CANDIDATE_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite'
];

async function callGeminiBackend(action, payload, userApiKey = "", onRetryStatus = null) {
  // 1. Try Netlify Functions endpoint first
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
          console.log(`[FridgeON API] Success using model: ${data.usedModel}`);
        }
        return data.result;
      }
    }

    const errData = await netlifyRes.json().catch(() => ({}));
    const status = netlifyRes.status;

    // If Netlify function returned distinct error with logs
    if (errData.error) {
      console.error("[FridgeON API Netlify Error Logs]:", errData.error.logs || errData.error);

      if (status === 401 || status === 403) {
        throw new Error('API ?ㅺ? ?좏슚?섏? ?딄굅???ъ슜 沅뚰븳???놁뒿?덈떎. (HTTP ' + status + ') Google AI Studio?먯꽌 ?ㅻ? ?щ컻湲됰컺???뺤씤??二쇱꽭??');
      }
      if (status === 400) {
        throw new Error(`?붿껌 ?뺤떇 ?ㅻ쪟 (HTTP 400): ${errData.error.message}`);
      }
      if (status === 429) {
        throw new Error('API ?몄텧 ?ъ슜???쒕룄(429 Quota Exceeded)???꾨떖?덉뒿?덈떎. ?좎떆 ???ㅼ떆 ?쒕룄??二쇱꽭??');
      }
      if (status === 503) {
        throw new Error('Gemini AI 紐⑤뜽 ?ъ슜??湲됱쬆(503 High Demand): 湲곕낯 紐⑤뜽怨??泥?紐⑤뜽(gemini-3.5-flash-lite) 紐⑤몢 ?꾩옱 ?湲곗뿴??諛???덉뒿?덈떎. ?좎떆 ???ㅼ떆 ?쒕룄??二쇱꽭??');
      }
      if (status === 404) {
        throw new Error('?붿껌??Gemini 紐⑤뜽??李얠쓣 ???놁뒿?덈떎 (404 Not Found).');
      }
      if (status !== 405) {
        throw new Error(errData.error.message || `?붿껌 泥섎━ ?ㅽ뙣 (HTTP ${status})`);
      }
    }
  } catch (err) {
    if (err.message && !err.message.includes('Failed to fetch') && !err.message.includes('NetworkError')) {
      throw err;
    }
    console.warn("Netlify function unreachable, executing direct multi-model fallback...", err);
  }

  // 2. Direct Gemini API call with Verified Model Fallback Chain
  const apiKey = userApiKey || (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GEMINI_API_KEY) || "";

  if (!apiKey) {
    throw new Error(
      "Gemini API ?ㅺ? ?ㅼ젙?섏? ?딆븯?듬땲??\n" +
      "1) ?곗륫 ?곷떒 'API ???ㅼ젙' 踰꾪듉??Google Gemini API Key瑜??낅젰?섏떆嫄곕굹,\n" +
      "2) Netlify 諛고룷 ?섍꼍蹂?섏뿉 GEMINI_API_KEY瑜??깅줉??二쇱꽭??"
    );
  }

  let requestBody = null;
  if (action === 'analyze_image') {
    const { base64Image, mimeType = 'image/jpeg' } = payload || {};
    const cleanBase64 = (base64Image || '').replace(/^data:image\/\w+;base64,/, '');

    const prompt = `
?뱀떊? ?뺣????됱옣怨??앹옱猷??몄떇 AI?낅땲??
?낅줈?쒕맂 ?대?吏瑜?瑗쇨세??愿李고븯???ㅼ젣濡?蹂댁씠???앹옱猷??뺣낫留?異붿텧?섏뿬 ?쒖닔 JSON 諛곗뿴濡?諛섑솚?섏꽭??

洹쒖튃:
1. ?뺤떎??愿李곕릺???앹옱猷뚮쭔 ?앸퀎?섏꽭??
2. ?ъ쭊留뚯쑝濡??뺤떎?섏? ?딆? ??ぉ? 異붿륫?섏뿬 吏?대궡吏 留덉꽭??
3. 媛???ぉ ?꾨뱶:
   - name: ?앹옱猷??대쫫 (?? "?묓뙆", "?좊쭏??, "怨꾨?", "?곗쑀")
   - category: '梨꾩냼瑜?, '怨쇱씪瑜?, '?〓쪟', '?섏궛臾?, '?좎젣??, '異뺤궛臾?, '媛怨듭떇??, '?묐뀗/?뚯뒪', '湲고?' 以???
   - storage: '?됱옣??, '?됰룞??, '?좎꽑??, '?ㅼ삩蹂닿?' 以?沅뚯옣 蹂닿??μ냼
   - quantity: ?ъ쭊????듭쟻???섎웾 (?앸퀎 遺덇???1)
   - unit: ?⑥쐞 (媛? ?? 紐? ?≪씠, g ??
   - expiryDate: ?ъ쭊 ?⑦궎吏???뚮퉬湲고븳/?좏넻湲고븳 ?좎쭨(YYYY-MM-DD ?뺤떇)媛 紐낆떆?섏뼱 ?좊챸?섍쾶 蹂댁씠??寃쎌슦?먮쭔 ?대떦 ?좎쭨瑜?臾몄옄?대줈 ?곴퀬, ?ъ쭊???쒖떆媛 ?놁쑝硫?諛섎뱶??鍮?臾몄옄??"")濡??먯꽭?? (?꾩쓽 ?좎쭨 吏?대궡湲??덈? 湲덉?)
   - confidence: ?몄떇 ?좊ː??(1~100 ?レ옄)
   - memo: ?좎꽑???곹깭???뱀쭠 ?ㅻ챸
4. 諛섎뱶???쒖닔 JSON 諛곗뿴留?異쒕젰?섏꽭?? 留덊겕?ㅼ슫 肄붾뱶釉붾줉(\`\`\`json)? ?ы븿?섏? 留덉꽭??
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
      .map(item => `- ${item.name} (${item.quantity}${item.unit}, 蹂닿?: ${item.storage || '?됱옣'}, 湲고븳: ${item.expiryDate || '誘명몴湲?})`)
      .join('\n');

    const prompt = `
?뱀떊? ?ㅼ슜?곸씠怨?李쎌쓽?곸씤 ?붾━ ?꾨Ц媛?낅땲??
?ъ슜?먭? ?꾩옱 ?됱옣怨좎뿉 蹂댁쑀?섍퀬 ?덈뒗 ?ㅼ젣 ?앹옱猷?紐⑸줉??諛뷀깢?쇰줈, ?뱁엳 ?뚮퉬湲고븳???꾨컯???щ즺瑜??곗꽑 ?쒖슜?섎뒗 ?덉떆??3媛吏瑜?異붿쿇??二쇱꽭??

?꾩옱 蹂댁쑀 ?앹옱猷?紐⑸줉:
${ingredientListStr}

?붽뎄?ы빆:
1. 諛섎뱶???ㅼ젣濡?蹂댁쑀???앹옱猷뚮? 二쇱옱猷뚮줈 ?쒖슜?섏꽭??
2. 媛??덉떆???뺤떇:
   - title: ?붾━ ?대쫫
   - description: ??以??뚭컻 諛??뱀쭠
   - time: ?뚯슂 ?쒓컙 (?? "15遺?)
   - difficulty: "?ъ?" | "蹂댄넻" | "?대젮?"
   - category: "?쒖떇" | "?묒떇" | "?쇱떇" | "以묒떇" | "媛꾪렪??
   - usedIngredients: ?됱옣怨?蹂댁쑀 ?щ즺 以??ъ슜?섎뒗 ?щ즺 ?대쫫 諛곗뿴
   - missingIngredients: ?됱옣怨좎뿉 ?놁뼱??異붽?濡??꾩슂??議곕?猷?遺?щ즺 諛곗뿴
   - steps: ?곸꽭 議곕━ ?쒖꽌 3~5?④퀎 諛곗뿴
   - tip: ?ㅽ뙣 ?녿뒗 ?붾━ 轅??3. 諛섎뱶???ㅼ쭅 ?쒖닔 JSON 諛곗뿴留?異쒕젰?섏꽭?? 留덊겕?ㅼ슫(\`\`\`json) ?놁씠 JSON留?諛섑솚?섏꽭??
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
        console.log(`[Direct Gemini Call] Model: ${currentModel} (attempt ${attempt + 1})`);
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
          console.log(`[Direct Gemini Call] Successfully answered by model: ${currentModel}`);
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

        // 1. Handling 503 (High Demand)
        if (status === 503) {
          if (attempt < retryDelays.length) {
            const waitTime = retryDelays[attempt];
            if (onRetryStatus) {
              onRetryStatus(`AI 遺꾩꽍??吏꾪뻾?섍퀬 ?덉뒿?덈떎. ?좎떆留?湲곕떎??二쇱꽭?? (${waitTime / 1000}珥????ъ떆??`);
            }
            await delay(waitTime);
            continue;
          } else {
            console.warn(`[Direct Gemini Call] Model ${currentModel} 503 retry exhausted. Switching to fallback model...`);
            if (onRetryStatus) {
              onRetryStatus('AI 遺꾩꽍??吏꾪뻾?섍퀬 ?덉뒿?덈떎. ?좎떆留?湲곕떎??二쇱꽭?? (?泥?紐⑤뜽濡??꾪솚 以?');
            }
            break; // Switch to fallback model
          }
        }

        // 2. Handling 404 (Model Not Found) -> Do not wait, switch to fallback model immediately
        if (status === 404 || msg.toLowerCase().includes('not found')) {
          console.warn(`[Direct Gemini Call] Model ${currentModel} not found (404). Switching to fallback model...`);
          if (onRetryStatus) {
            onRetryStatus('AI 遺꾩꽍??吏꾪뻾?섍퀬 ?덉뒿?덈떎. ?좎떆留?湲곕떎??二쇱꽭?? (?泥?紐⑤뜽濡??꾪솚 以?');
          }
          break;
        }

        // 3. Handling 429 (Rate Limit) -> Switch to fallback model immediately
        if (status === 429) {
          console.warn(`[Direct Gemini Call] Rate limit (429) on ${currentModel}. Switching to fallback model...`);
          if (onRetryStatus) {
            onRetryStatus('AI 遺꾩꽍??吏꾪뻾?섍퀬 ?덉뒿?덈떎. ?좎떆留?湲곕떎??二쇱꽭?? (?泥?紐⑤뜽濡??꾪솚 以?');
          }
          break;
        }

        // 4. Handling 401 / 403 (Invalid Key)
        if (status === 401 || status === 403) {
          throw new Error('Gemini API ?ㅺ? ?щ컮瑜댁? ?딄굅???ъ슜 沅뚰븳???놁뒿?덈떎. (HTTP ' + status + ') ?ㅻ? ?ㅼ떆 ?뺤씤??二쇱꽭??');
        }

        // 5. Handling 400 (Bad Request)
        if (status === 400) {
          throw new Error(`?붿껌 援щЦ ?ㅻ쪟 (HTTP 400): ${msg}`);
        }

        break;
      } catch (err) {
        if (err.message && (err.message.includes('API ??) || err.message.includes('400') || err.message.includes('401') || err.message.includes('403'))) {
          throw err;
        }
        console.error(`[Direct Gemini Call] Error calling ${currentModel}:`, err);
        diagnosticLogs.push({
          model: currentModel,
          attempt: attempt + 1,
          error: err.message,
          time: new Date().toISOString()
        });

        if (attempt < retryDelays.length) {
          if (onRetryStatus) {
            onRetryStatus('AI 遺꾩꽍??吏꾪뻾?섍퀬 ?덉뒿?덈떎. ?좎떆留?湲곕떎??二쇱꽭??');
          }
          await delay(retryDelays[attempt]);
        } else {
          break;
        }
      }
    }
  }

  // Accurate diagnostic report rather than blanket "server overload"
  console.error("All Candidate Models Failed. Full Diagnostic Logs:", diagnosticLogs);
  const lastLog = diagnosticLogs[diagnosticLogs.length - 1] || {};

  if (diagnosticLogs.some(l => l.status === 503)) {
    throw new Error('Gemini AI 紐⑤뜽 ?ъ슜??湲됱쬆(503 High Demand): 湲곕낯 紐⑤뜽怨??泥?紐⑤뜽(gemini-3.5-flash-lite) 紐⑤몢 ?꾩옱 ?湲곗뿴??諛???덉뒿?덈떎. ?좎떆 ???ㅼ떆 ?쒕룄??二쇱꽭??');
  } else if (diagnosticLogs.some(l => l.status === 404)) {
    throw new Error('吏?뺣맂 AI 紐⑤뜽??李얠쓣 ???놁뒿?덈떎(404 Not Found). 紐⑤뜽 ?ㅼ젙???뺤씤??二쇱꽭??');
  } else if (diagnosticLogs.some(l => l.status === 429)) {
    throw new Error('API ?몄텧 ?쒕룄(429 Quota Exceeded)瑜?珥덇낵?덉뒿?덈떎. ?좎떆 ???ㅼ떆 ?쒕룄??二쇱꽭??');
  } else {
    throw new Error(`AI 紐⑤뜽 ?곌껐 ?ㅽ뙣: ${lastLog.message || lastLog.error || '?묐떟???섏떊?섏? 紐삵뻽?듬땲??'}`);
  }
}

export async function analyzeIngredientImage(base64Image, mimeType = "image/jpeg", userApiKey = "", onRetryStatus = null) {
  return await callGeminiBackend('analyze_image', { base64Image, mimeType }, userApiKey, onRetryStatus);
}

export async function generateRecipesWithAI(ingredients, userApiKey = "", onRetryStatus = null) {
  return await callGeminiBackend('recommend_recipe', { ingredients }, userApiKey, onRetryStatus);
}
