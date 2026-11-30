import { useEffect } from 'react';

/**
 * Netlify 무료 요금제가 화면 오른쪽 아래에 넣는 "Powered by Netlify" 표시(#nl-badge-frame)가
 * 아래쪽 메뉴·창의 버튼을 가리지 않도록, 표시의 높이만큼 CSS 변수(--nl-badge-offset)를 정합니다.
 *
 * - 표시는 숨기지 않습니다. (Netlify가 넣는 것이라 그대로 두고, 우리 앱 배치만 비켜 줌)
 * - 표시가 없거나(유료 요금제·로컬 실행) 사용자가 숨기면 0으로 돌아갑니다.
 */
const BADGE_ID = 'nl-badge-frame';

function measure() {
  const el = document.getElementById(BADGE_ID);
  let offset = 0;
  if (el) {
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const visible = style.display !== 'none' && style.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    // 화면 맨 아래에 붙어 있을 때만, 화면 아래에서 표시 윗부분까지의 거리만큼 비킴
    if (visible && r.bottom >= window.innerHeight - 4) {
      offset = Math.max(0, Math.ceil(window.innerHeight - r.top));
    }
  }
  document.documentElement.style.setProperty('--nl-badge-offset', `${offset}px`);
}

export function useNetlifyBadgeOffset() {
  useEffect(() => {
    measure();
    // 표시는 페이지가 열린 뒤에 늦게 붙거나, 사용자가 숨기면 사라지므로 계속 지켜봄
    const badgeWatch = new MutationObserver(() => measure());
    const attachBadgeWatch = () => {
      measure();
      const el = document.getElementById(BADGE_ID);
      if (el) badgeWatch.observe(el, { attributes: true, attributeFilter: ['style', 'class', 'height', 'width'] });
    };
    attachBadgeWatch();
    const bodyWatch = new MutationObserver(attachBadgeWatch); // 표시가 붙거나 떨어질 때
    bodyWatch.observe(document.body, { childList: true });
    window.addEventListener('resize', measure);
    const timer = setInterval(measure, 3000); // 표시 안의 크기 변화 대비 (가벼운 확인)
    return () => {
      badgeWatch.disconnect();
      bodyWatch.disconnect();
      window.removeEventListener('resize', measure);
      clearInterval(timer);
    };
  }, []);
}
