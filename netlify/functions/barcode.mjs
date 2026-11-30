/**
 * 냉장고ON 바코드 상품 정보 조회 (Netlify Function)
 *
 * 사용: GET /.netlify/functions/barcode?code=8801234567890
 *
 * 조회 순서
 * 1) 식약처 식품안전나라 '바코드연계제품정보'(C005) — Netlify 환경 변수 FOODSAFETY_API_KEY 가 있을 때만
 *    (인증키는 식품안전나라에서 무료로 신청, 서버에만 보관되어 브라우저에 노출되지 않음)
 * 2) Open Food Facts (키 필요 없음, 국내 상품은 적음)
 * 둘 다 없으면 found: false 를 돌려주고, 앱에서 직접 입력하도록 안내합니다.
 * 마트 자체 바코드(2로 시작)는 조회하지 않고 kind: 'in-store' 로 바로 알려 줍니다.
 */
import { classifyBarcode, barcodeVariants } from '../../src/shared/barcodeKind.js';

const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'public, max-age=86400' // 같은 바코드는 하루 동안 다시 조회하지 않아도 됨
};

const REQUEST_TIMEOUT_MS = 4000;

function json(statusCode, body) {
  return { statusCode, headers, body: JSON.stringify(body) };
}

async function fetchJson(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// 1) 식품안전나라 C005
async function lookupFoodSafetyKorea(code, apiKey) {
  const url = `http://openapi.foodsafetykorea.go.kr/api/${encodeURIComponent(apiKey)}/C005/json/1/5/BAR_CD=${code}`;
  const data = await fetchJson(url);
  // 응답 모양: { C005: { total_count, row: [...], RESULT: { CODE, MSG } } } (형식이 달라도 안전하게 읽기)
  const body = data?.C005 || Object.values(data || {})[0] || {};
  const code_ = body?.RESULT?.CODE;
  if (code_ && code_ !== 'INFO-000') {
    if (code_ === 'INFO-200') return null; // 해당 데이터 없음
    throw new Error(`식품안전나라 ${code_}: ${body?.RESULT?.MSG || ''}`);
  }
  const row = Array.isArray(body?.row) ? body.row.find(r => !r.END_DT) || body.row[0] : null;
  if (!row || !row.PRDLST_NM) return null;
  return {
    name: row.PRDLST_NM,
    maker: row.BSSH_NM || '',
    foodType: row.PRDLST_DCNM || '',
    shelfLife: row.POG_DAYCNT || '',
    quantityText: '',
    imageUrl: ''
  };
}

// 2) Open Food Facts
async function lookupOpenFoodFacts(code) {
  const fields = 'product_name,product_name_ko,brands,quantity,categories,image_front_small_url';
  const data = await fetchJson(
    `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${fields}`,
    { headers: { 'User-Agent': 'FridgeON/1.0 (barcode lookup)' } }
  );
  const p = data?.status === 1 ? data.product : null;
  const name = p?.product_name_ko || p?.product_name;
  if (!name) return null;
  return {
    name,
    maker: p.brands || '',
    foodType: (p.categories || '').split(',').slice(-1)[0]?.trim() || '',
    shelfLife: '',
    quantityText: p.quantity || '',
    imageUrl: p.image_front_small_url || ''
  };
}

export async function handler(event) {
  const code = String(event.queryStringParameters?.code || '').replace(/D/g, '');
  if (code.length < 8 || code.length > 14) {
    return json(400, { error: { message: '바코드 번호는 숫자 8~14자리여야 합니다.' } });
  }

  const kind = classifyBarcode(code);
  // 마트가 직접 붙인 무게·가격 라벨: 어떤 데이터베이스에도 없으므로 조회하지 않고 바로 안내
  if (kind === 'in-store') {
    return json(200, { found: false, code, kind, tried: [] });
  }

  const tried = [];
  const errors = [];
  const apiKey = process.env.FOODSAFETY_API_KEY;

  if (apiKey) {
    tried.push('식품안전나라');
    try {
      const product = await lookupFoodSafetyKorea(code, apiKey);
      if (product) return json(200, { found: true, code, kind, source: '식품안전나라', product, tried });
    } catch (e) {
      errors.push(`식품안전나라: ${e.message}`);
    }
  }

  tried.push('Open Food Facts');
  for (const variant of barcodeVariants(code)) {
    try {
      const product = await lookupOpenFoodFacts(variant);
      if (product) return json(200, { found: true, code, kind, source: 'Open Food Facts', product, tried });
    } catch (e) {
      errors.push(`Open Food Facts(${variant}): ${e.message}`);
    }
  }

  return json(200, {
    found: false,
    code,
    kind,
    tried,
    errors,
    // 식품안전나라는 국내 제조 상품(880…) 정보라서, 그런 바코드일 때만 키 등록을 안내
    hint: kind === 'korea' && !apiKey
      ? '국내 상품을 더 많이 찾으려면 앱 관리자가 Netlify 환경 변수에 FOODSAFETY_API_KEY(식품안전나라 인증키)를 등록하면 돼요.'
      : ''
  });
}
