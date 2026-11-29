// Serves view/<owner>/<repo>/<sha>/<path> from the GitHub contents API with the user's token, so a
// private repo's review.html and every relative file it loads (img, css, js, links) just work.
const BASE = new URL('./', self.location).pathname
const MIME = {
  html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  svg: 'image/svg+xml', md: 'text/plain', txt: 'text/plain',
}

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

function getToken() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('agent-hub', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('kv')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const get = open.result.transaction('kv').objectStore('kv').get('auth')
      get.onsuccess = () => resolve(get.result?.access_token)
      get.onerror = () => reject(get.error)
    }
  })
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE + 'view/')) return
  const m = url.pathname.slice(BASE.length + 5).match(/^([^/]+)\/([^/]+)\/([0-9a-f]{40})\/(.+)$/)
  if (!m) return
  e.respondWith(serve(e.request.url, ...m.slice(1)))
})

async function serve(key, owner, repo, sha, path) {
  const cache = await caches.open('gh-files')
  const hit = await cache.match(key)
  if (hit) return hit
  const token = await getToken()
  if (!token) return new Response('Not logged in', { status: 401 })
  const api = `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${sha}`
  const headers = { Authorization: `Bearer ${token}` }
  const r = await fetch(api, { headers: { ...headers, Accept: 'application/vnd.github.raw' } })
  if (!r.ok) return new Response(`GitHub ${r.status} for ${decodeURIComponent(path)}`, { status: r.status })
  const buf = await r.arrayBuffer()
  if (buf.byteLength < 400 && new TextDecoder().decode(buf).startsWith('version https://git-lfs')) {
    // LFS pointer: hand the browser the media URL GitHub gives for this file (not cached).
    const meta = await (await fetch(api, { headers: { ...headers, Accept: 'application/vnd.github+json' } })).json()
    return Response.redirect(meta.download_url, 302)
  }
  const ext = path.split('.').pop().toLowerCase()
  const res = new Response(buf, { headers: { 'Content-Type': MIME[ext] ?? 'application/octet-stream' } })
  await cache.put(key, res.clone()) // keyed by commit sha, so it never goes stale
  return res
}
