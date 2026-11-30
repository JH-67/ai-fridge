/**
 * 바코드 종류 판별 (앱과 바코드 서버 함수가 함께 사용)
 *
 * - 매장 자체 바코드: 마트가 직접 붙이는 무게·가격 라벨 (정육·채소·수산·반찬 등)
 *     12자리(UPC-A)가 2로 시작 / 13자리(EAN-13)가 2 또는 02로 시작
 *     → 매장마다 번호를 마음대로 쓰기 때문에 어떤 상품 정보 데이터베이스에도 없음
 * - 국내 제조 상품: 13자리가 880으로 시작 → 식품안전나라 인증키가 있으면 더 잘 찾음
 * - 그 밖의 상품(해외 등): Open Food Facts에서 조회
 */
export function classifyBarcode(rawCode) {
  const c = String(rawCode || '').replace(/\D/g, '');
  if ((c.length === 12 && c[0] === '2') || (c.length === 13 && (c[0] === '2' || c.startsWith('02')))) {
    return 'in-store';
  }
  if (c.length === 13 && c.startsWith('880')) return 'korea';
  return 'product';
}

/**
 * 같은 상품을 다른 자릿수로 저장한 경우까지 찾기 위한 후보 번호
 * (12자리 UPC 상품은 Open Food Facts에 앞에 0을 붙인 13자리로 저장되어 있는 경우가 많음)
 */
export function barcodeVariants(rawCode) {
  const c = String(rawCode || '').replace(/\D/g, '');
  if (c.length === 12) return [c, `0${c}`];
  if (c.length === 13 && c[0] === '0') return [c, c.slice(1)];
  return [c];
}
