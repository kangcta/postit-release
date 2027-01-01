// 1) 인터넷이 잠깐 끊겨도 화면이 열리게 우리 파일을 간직한다(늘 새 것을 먼저 받는다). 메모는 간직하지 않는다.
// 2) 안드로이드의 공유 메뉴로 받은 것을 스크랩 화면에 넘긴다. 받은 내용은 이 기기를 떠나지 않는다.
const KEEP = 'thync-app', SHARE = 'thync-share';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
// 알람 알림을 누르면 싱크메모 화면을 앞으로
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil((async () => { const l = await self.clients.matchAll({ type: 'window' }); return l.length ? l[0].focus() : self.clients.openWindow('./'); })()); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), here = new URL('./', self.registration.scope);
  if (u.origin !== location.origin || u.pathname.startsWith('/spell/')) return;   // 맞춤법 자료는 커서 spell/worker.js가 따로 간직한다
  if (e.request.method === 'POST' && u.pathname === here.pathname + 'share') return e.respondWith((async () => {
    try {
      const f = await e.request.formData(), c = await caches.open(SHARE), pics = f.getAll('files').filter(x => x.size);
      for (const k of await c.keys()) await c.delete(k);
      for (let i = 0; i < pics.length; i++) await c.put('./shared-' + i, new Response(pics[i], { headers: { 'Content-Type': pics[i].type, 'X-Name': encodeURIComponent(pics[i].name) } }));
      await c.put('./shared', new Response(JSON.stringify({ title: f.get('title') || '', text: f.get('text') || '', url: f.get('url') || '', pics: pics.length })));
      return Response.redirect('./#shared', 303);
    } catch { return Response.redirect('./#sharefail', 303); }
  })());
  if (e.request.method !== 'GET') return;
  e.respondWith((async () => {
    const c = await caches.open(KEEP);
    try { const r = await fetch(e.request.url, { cache: 'no-cache' }); if (r.ok) c.put(e.request, r.clone()); return r; }
    catch (x) { const r = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('./')); if (r) return r; throw x; }
  })());
});
