/**
 * 바코드 상품 정보 조회 (냉장고ON)
 * 1) Netlify 함수(/.netlify/functions/barcode) — 식품안전나라(키가 있을 때) + Open Food Facts
 * 2) 함수가 없는 환경(로컬 npm run dev)에서는 브라우저에서 Open Food Facts를 직접 조회
 */
import { normalizeCategory, estimateExpiryDate, parseShelfLife, estimateFromShelfLife } from '../utils/scanUtils';
import { UNITS } from '../data/constants';
import { parseAmount } from '../utils/quantityUtils';
import { classifyBarcode, barcodeVariants } from '../shared/barcodeKind';

async function lookupViaFunction(code) {
  const res = await fetch(`/.netlify/functions/barcode?code=${encodeURIComponent(code)}`);
  const text = await res.text();
  try {
    const data = JSON.parse(text);
    if (data.error) throw Object.assign(new Error(data.error.message), { userFacing: true });
    return data;
  } catch (e) {
    if (e.userFacing) throw e;
    return null; // JSON이 아님 = 함수가 없는 환경
  }
}

async function lookupOpenFoodFactsDirect(code) {
  for (const variant of barcodeVariants(code)) {
    const r = await lookupOpenFoodFactsOne(variant);
    if (r.found) return { ...r, code };
  }
  return { found: false, code, tried: ['Open Food Facts'] };
}

async function lookupOpenFoodFactsOne(code) {
  const fields = 'product_name,product_name_ko,brands,quantity,categories,image_front_small_url';
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${fields}`);
  if (!res.ok && res.status !== 404) throw new Error(`HTTP ${res.status}`);
  const data = await res.json().catch(() => ({}));
  const p = data?.status === 1 ? data.product : null;
  const name = p?.product_name_ko || p?.product_name;
  if (!name) return { found: false, code, tried: ['Open Food Facts'] };
  return {
    found: true,
    code,
    source: 'Open Food Facts',
    product: {
      name,
      maker: p.brands || '',
      foodType: (p.categories || '').split(',').slice(-1)[0]?.trim() || '',
      shelfLife: '',
      quantityText: p.quantity || '',
      imageUrl: p.image_front_small_url || ''
    }
  };
}

/** "400 g", "1L", "500ml", "10개" → { quantity, unit } (모르면 1개) */
export function parseQuantityText(...texts) {
  for (const text of texts) {
    const parsed = parseAmount(text);
    if (parsed && UNITS.includes(parsed.unit)) return parsed;
  }
  return { quantity: 1, unit: '개' };
}

/**
 * 바코드로 상품을 찾아 등록용 정보로 만들어 돌려줍니다.
 * @returns {Promise<{found: boolean, source?: string, hint?: string, draft: object}>}
 */
export async function lookupBarcode(rawCode) {
  const code = String(rawCode || '').replace(/\D/g, '');
  if (code.length < 8 || code.length > 14) {
    throw new Error('바코드 번호는 숫자 8~14자리여야 합니다.');
  }

  const kind = classifyBarcode(code);
  let data;
  if (kind === 'in-store') {
    // 마트 자체 라벨은 어디에도 정보가 없으므로 조회하지 않음
    data = { found: false, code, kind };
  } else {
    data = await lookupViaFunction(code).catch(() => null);
    if (!data) data = await lookupOpenFoodFactsDirect(code);
  }

  const p = data.product || {};
  const name = (p.name || '').trim();
  const category = normalizeCategory(`${p.foodType || ''} ${name}`);
  const storage = category === '가공식품' || category === '곡류/잡곡' || category === '양념/소스' ? '실온보관' : '냉장실';
  const { quantity, unit } = parseQuantityText(p.quantityText, name);

  const memoParts = [];
  if (p.maker) memoParts.push(p.maker);
  if (p.originalName) memoParts.push(`원래 이름: ${p.originalName}`); // 해외 데이터 이름을 한국어로 바꾼 경우
  if (p.shelfLife) memoParts.push(`소비기한 안내: ${p.shelfLife}`);

  return {
    found: !!data.found,
    source: data.source || '',
    hint: data.hint || '',
    kind: data.kind || kind,
    draft: {
      name,
      category,
      storage,
      quantity,
      unit,
      // 식품안전나라 보관 기간이 있으면 그걸로 추정, 없으면 종류별 보통 기간
      expiryDate: estimateFromShelfLife(parseShelfLife(p.shelfLife)) || estimateExpiryDate(name, category, storage),
      expiryEstimated: true,
      imageUrl: p.imageUrl || '',
      memo: memoParts.join(' · '),
      barcode: code,
      shelfLifeText: p.shelfLife || '' // 제조일 사진으로 정확한 날짜를 계산할 때 사용
    }
  };
}
