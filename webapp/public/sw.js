/**
 * こんだてボード Service Worker
 * - アプリシェル（HTML/JS/CSS/アイコン）をキャッシュしてオフラインでも起動できるようにする
 * - /_next/static/ はコンテンツハッシュ付き不変アセットのため Cache-First で無駄な通信を削減
 * - 献立JSON (/data/*.json) はアプリ側の localStorage キャッシュ（SWR方式）に任せ、SWでは触らない
 * - キャッシュ戦略を変えたら CACHE_VERSION を上げること（古いキャッシュは activate 時に削除される）
 */
const CACHE_VERSION = 'kondate-shell-v10';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(['/', '/manifest.json', '/icon-192x192.png', '/badge-96x96.png']))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // GET かつ同一オリジンのみ対象（GA等の外部リクエストは素通し）
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;

  // 献立JSONおよびSW本体はネットワークに任せる
  if (url.pathname.startsWith('/data/') || url.pathname === '/sw.js') return;

  // ページ遷移: ネットワーク優先（正常応答のみキャッシュ）、オフライン時はキャッシュにフォールバック
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            event.waitUntil(
              caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, copy))
            );
          }
          return res;
        })
        .catch(() =>
          caches.match(event.request).then((cached) => cached || caches.match('/'))
            .then((fallback) => fallback || Response.error())
        )
    );
    return;
  }

  // Next.js のハッシュ付き不変アセット: Cache-First（再検証通信をゼロにする）
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            event.waitUntil(
              caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, copy))
            );
          }
          return res;
        });
      })
    );
    return;
  }

  // その他の静的アセット（アイコン・サムネイル・manifest等）: stale-while-revalidate
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkPromise = fetch(event.request).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, copy));
        }
        return res;
      });

      if (cached) {
        // 裏側更新がSW終了で途切れないよう waitUntil に登録し、失敗しても無害に無視
        event.waitUntil(networkPromise.catch(() => {}));
        return cached;
      }

      return networkPromise.catch(() => Response.error());
    })
  );
});

// Web Push 受信: 朝・夕の給食通知を表示
self.addEventListener('push', (event) => {
  let payload = {
    title: 'こんだてボード',
    body: '今日の給食献立を確認できます',
    url: '/',
    tag: 'kondate-notification',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = { ...payload, ...parsed };
      }
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icon-192x192.png',
      badge: '/badge-96x96.png',
      tag: payload.tag,
      data: { url: payload.url || '/' },
    })
  );
});

// 通知タップ時: 既に開いているPWAウィンドウへフォーカス、なければ起動
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
