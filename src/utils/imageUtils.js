/**
 * 사진 용량 줄이기 도구 (냉장고ON)
 *
 * 왜 필요한가요?
 * - 스마트폰 사진은 보통 3~10MB입니다.
 * - Netlify 함수는 약 6MB 이상의 요청을 받지 못해서, 큰 사진은 AI 분석이 실패합니다.
 * - 사진 원본을 그대로 저장하면 브라우저 저장 공간(localStorage, 약 5MB)이
 *   금방 가득 차서 식재료 목록이 저장되지 않을 수 있습니다.
 *
 * 그래서 사진을 작게 줄인 JPEG로 바꿔서 사용합니다.
 */

// AI 분석용: 식재료가 또렷하게 보이면서 용량은 작게 (보통 100~250KB)
export const ANALYSIS_IMAGE = { maxSize: 1024, quality: 0.8 };

// 목록 썸네일 저장용: 아주 작게 (보통 10~30KB)
export const THUMBNAIL_IMAGE = { maxSize: 320, quality: 0.7 };

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const isFile = typeof source !== 'string';
    const url = isFile ? URL.createObjectURL(source) : source;
    const img = new Image();

    img.onload = () => {
      if (isFile) URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      if (isFile) URL.revokeObjectURL(url);
      reject(new Error('사진을 읽을 수 없습니다. 다른 사진(JPG, PNG)으로 다시 시도해 주세요.'));
    };
    img.src = url;
  });
}

/**
 * 사진(파일 또는 data URL)을 작은 JPEG data URL로 변환합니다.
 * @param {File|Blob|string} source - 사진 파일 또는 data URL
 * @param {{maxSize?: number, quality?: number}} options - 가로/세로 중 긴 쪽 최대 픽셀, JPEG 품질(0~1)
 * @returns {Promise<string>} "data:image/jpeg;base64,..." 형태의 문자열
 */
export async function compressImage(source, { maxSize = 1024, quality = 0.8 } = {}) {
  const img = await loadImage(source);
  const srcWidth = img.naturalWidth;
  const srcHeight = img.naturalHeight;

  if (!srcWidth || !srcHeight) {
    throw new Error('사진 크기를 확인할 수 없습니다. 다른 사진으로 다시 시도해 주세요.');
  }

  // 원본이 이미 작으면 키우지 않고, 크면 비율을 유지하며 줄입니다.
  const scale = Math.min(1, maxSize / Math.max(srcWidth, srcHeight));
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  // PNG처럼 투명한 부분이 있는 사진이 JPEG로 바뀔 때 검은색이 되지 않도록 흰색으로 먼저 칠합니다.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return canvas.toDataURL('image/jpeg', quality);
}
