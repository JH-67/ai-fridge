export async function handler(event, context) {
  // CORS headers
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Content-Type': 'application/json; charset=utf-8'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  // Get API Key from server environment (or passed from client header/body if local)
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
          message: '?쒕쾭 ?섍꼍蹂?섏뿉 GEMINI_API_KEY媛 ?ㅼ젙?섏? ?딆븯?듬땲?? Netlify ?섍꼍蹂???먮뒗 釉뚮씪?곗? 濡쒖뺄 ?ㅻ? ?ㅼ젙?댁＜?몄슂.'
        }
      })
    };
  }

  // 1. ListModels handler (Query available models for the current API Key)
  if (requestBody.action === 'list_models' || event.httpMethod === 'GET') {
    try {
      const listEndpoint = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;
      const response = await fetch(listEndpoint);
      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        return {
          statusCode: response.status,
          headers,
          body: JSON.stringify({ error: errJson.error || { message: 'ListModels ?몄텧 ?ㅽ뙣', code: response.status } })
        };
      }
      const data = await response.json();

      // Filter models that support generateContent and multimodal image inputs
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
        body: JSON.stringify({ error: { message: err.message || 'ListModels 議고쉶 以??ㅻ쪟 諛쒖깮' } })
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
   * Verified Candidate Models Strategy:
   * 1. Primary: gemini-3.8-flash (Latest default model requested by user)
   * 2. Fallback: gemini-3.5-flash-lite (Active verified fallback model supporting generateContent & multimodal vision)
   */
  const CANDIDATE_MODELS = [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite'
  ];

  const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  // Request caller with exponential backoff on 503 and graceful model fallback
  async function callGeminiWithFallback(reqPayload) {
    // Exponential backoff retry delays on 503: 2s -> 4s
    const retryDelays = [2000, 4000];
    const diagnosticLogs = [];

    for (let mIdx = 0; mIdx < CANDIDATE_MODELS.length; mIdx++) {
      const model = CANDIDATE_MODELS[mIdx];
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

      for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
        try {
          console.log(`[Netlify Function] Calling model: ${model} (attempt ${attempt + 1}/${retryDelays.length + 1})`);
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
          console.error(`[Netlify Function] Model ${model} returned ${status}:`, errMsg);

          // 1. 503 (High Demand / Service Unavailable)
          if (status === 503) {
            if (attempt < retryDelays.length) {
              const waitTime = retryDelays[attempt];
              console.log(`[Netlify Function] 503 High Demand on ${model}. Waiting ${waitTime}ms before retry...`);
              await delay(waitTime);
              continue; // Retry same model
            } else {
              console.warn(`[Netlify Function] Model ${model} exhausted retries on 503. Switching to fallback model...`);
              break; // Switch to next candidate model
            }
          }

          // 2. 404 (Model Not Found) -> Do NOT retry, immediately switch to fallback model
          if (status === 404 || errMsg.toLowerCase().includes('not found')) {
            console.warn(`[Netlify Function] Model ${model} not found (404). Immediately switching to fallback model...`);
            break;
          }

          // 3. 429 (Rate Limit / Quota Exceeded) -> Switch to fallback model immediately
          if (status === 429) {
            console.warn(`[Netlify Function] Model ${model} rate limited (429). Switching to fallback model...`);
            break;
          }

          // 4. 400, 401, 403 (Client or Auth Errors) -> Stop immediately without futile model swaps
          if (status === 401 || status === 403 || status === 400) {
            let userMsg = errMsg;
            if (status === 401 || status === 403) {
              userMsg = 'API ?ㅺ? ?좏슚?섏? ?딄굅???ъ슜 沅뚰븳???놁뒿?덈떎. Google AI Studio?먯꽌 ?ㅻ? ?щ컻湲됰컺???뺤씤??二쇱꽭?? (HTTP ' + status + ')';
            } else if (status === 400) {
              userMsg = `API ?붿껌 ?뺤떇 ?ㅻ쪟 (HTTP 400): ${errMsg}`;
            }
            const clientErr = new Error(userMsg);
            clientErr.status = status;
            clientErr.code = status;
            clientErr.type = 'CLIENT_OR_AUTH_ERROR';
            throw clientErr;
          }

          // Other server errors (500, 502, etc.) -> Try fallback model
          break;
        } catch (fetchErr) {
          if (fetchErr.type === 'CLIENT_OR_AUTH_ERROR') {
            throw fetchErr;
          }
          console.error(`[Netlify Function] Network error calling ${model}:`, fetchErr.message);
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

    // Determine specific final failure reason instead of blanket "server overload"
    const lastLog = diagnosticLogs[diagnosticLogs.length - 1] || {};
    let finalMessage = '';
    let finalCode = lastLog.status || 500;

    if (diagnosticLogs.some(l => l.status === 503)) {
      finalMessage = `湲곕낯 紐⑤뜽(gemini-3.8-flash) 諛??泥?紐⑤뜽(gemini-3.5-flash-lite) 紐⑤몢 ?꾩옱 ?ъ슜?됱씠 湲됱쬆(503 High Demand)?섏뿬 ?쇱떆?곸쑝濡?吏?곕릺怨??덉뒿?덈떎. ?좎떆 ???ㅼ떆 ?쒕룄??二쇱꽭??`;
      finalCode = 503;
    } else if (diagnosticLogs.some(l => l.status === 404)) {
      finalMessage = `吏?뺣맂 紐⑤뜽??李얠쓣 ???놁뒿?덈떎(404). 吏?먮릺??紐⑤뜽 紐⑸줉???뺤씤??二쇱꽭??`;
      finalCode = 404;
    } else if (diagnosticLogs.some(l => l.status === 429)) {
      finalMessage = `API ?몄텧 ?쒕룄(429 Quota Exceeded)瑜?珥덇낵?덉뒿?덈떎. ?좎떆 ???ㅼ떆 ?쒕룄??二쇱꽭??`;
      finalCode = 429;
    } else {
      finalMessage = `AI 紐⑤뜽 ?곌껐 ?ㅽ뙣: ${lastLog.error || '?묐떟???섏떊?섏? 紐삵뻽?듬땲??'}`;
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
        .map(item => `- ${item.name} (${item.quantity}${item.unit}, Storage: ${item.storage || "Refrigerator"}, Expiry: ${item.expiryDate || "Unknown"})`)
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
        body: JSON.stringify({ error: { code: 400, message: `?????녿뒗 action: ${action}` } })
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
          message: error.message || '?붿껌 泥섎━ 以??ㅻ쪟媛 諛쒖깮?덉뒿?덈떎.',
          logs: error.logs || []
        }
      })
    };
  }
}
