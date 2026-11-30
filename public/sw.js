const CACHE_NAME = 'fridgeon-v3';

// Static resources to cache on install
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
  '/icon.svg'
];

// Install Event: cache core app shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[Service Worker] Pre-caching core app shell');
      return cache.addAll(PRECACHE_ASSETS);
    }).then(() => self.skipWaiting())
  );
});

// Activate Event: cleanup old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keyList) => {
      return Promise.all(
        keyList.map((key) => {
          if (key !== CACHE_NAME) {
            console.log('[Service Worker] Removing old cache:', key);
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch Event: Network-first for dynamic and API calls, Cache-first for static shell assets with offline fallback
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // 0. 서비스 워커가 건드리지 않는 요청
  //    - 다른 사이트(Firebase 로그인·데이터베이스, Gemini, 바코드 상품 정보, 이미지 등): 브라우저가 직접 처리
  //    - 개발 서버 파일(/src, /node_modules, /@vite): 캐시하면 수정한 코드와 옛 코드가 섞임
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/src/') || url.pathname.startsWith('/node_modules/') || url.pathname.startsWith('/@')) return;

  // 1. Never cache serverless Netlify function requests
  if (url.pathname.startsWith('/.netlify/functions')) {
    event.respondWith(
      fetch(event.request).catch((err) => {
        console.warn('[Service Worker] API network offline:', err);
        return new Response(
          JSON.stringify({
            error: {
              code: 503,
              message: '인터넷 연결이 오프라인 상태입니다. 네트워크 연결을 확인한 후 다시 시도해 주세요.'
            }
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 503 }
        );
      })
    );
    return;
  }

  // GET이 아닌 요청은 저장하지 않음
  if (event.request.method !== 'GET') return;

  // 2. Navigation requests: Network first with index.html fallback
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          return caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, networkResponse.clone());
            return networkResponse;
          });
        })
        .catch(() => {
          return caches.match('/index.html') || caches.match('/');
        })
    );
    return;
  }

  // 3. Static assets: Stale-while-revalidate strategy
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseToCache);
            });
          }
          return networkResponse;
        })
        .catch((err) => {
          console.log('[Service Worker] Fetch failed, returning cached fallback if available for:', event.request.url);
        });

      return cachedResponse || fetchPromise;
    })
  );
});

// Notification Click: 알림을 누르면 앱을 열고 해당 식재료 상세 화면으로 이동
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });

    // 이미 열려 있는 앱 화면이 있으면 그 화면으로 이동
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
        await client.focus();
        client.postMessage({ type: 'OPEN_INGREDIENT', itemId: data.itemId, fridgeId: data.fridgeId });
        return;
      }
    }

    // 앱이 닫혀 있으면 새로 열기 (주소에 식재료 정보를 붙여서 전달)
    const params = new URLSearchParams();
    if (data.itemId) params.set('item', data.itemId);
    if (data.fridgeId) params.set('fridge', data.fridgeId);
    const query = params.toString();
    await self.clients.openWindow(query ? `/?${query}` : '/');
  })());
});

// Push: 서버(Firebase 클라우드 메시징)가 보낸 푸시를 받아 알림으로 보여주기 (앱이 닫혀 있어도 동작)
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = { data: { body: event.data ? event.data.text() : '' } };
  }
  const d = payload.data || {};
  const n = payload.notification || {};
  event.waitUntil(
    self.registration.showNotification(d.title || n.title || '[냉장고ON] 소비기한 알림', {
      body: d.body || n.body || '확인할 식재료가 있어요.',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: d.tag || 'fridgeon-push',
      lang: 'ko',
      data: { itemId: d.itemId, fridgeId: d.fridgeId }
    })
  );
});
