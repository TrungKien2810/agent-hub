import { CONFIG } from './config.js'

function idb(mode, fn) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('agent-hub', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('kv')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('kv', mode)
      const req = fn(tx.objectStore('kv'))
      tx.oncomplete = () => { db.close(); resolve(req.result) }
      tx.onabort = () => { db.close(); reject(tx.error || req.error) }
    }
  })
}
export const loadAuth = () => idb('readonly', (s) => s.get('auth'))
export const saveAuth = (a) => idb('readwrite', (s) => s.put(a, 'auth'))

export async function exchange(payload) {
  const r = await fetch(`${CONFIG.workerUrl}/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  })
  const j = await r.json()
  if (!j.access_token) throw new Error(j.error_description || j.error || `token ${r.status}`)
  const a = { access_token: j.access_token, refresh_token: j.refresh_token,
              expires_at: j.expires_in ? Date.now() + (j.expires_in - 300) * 1000 : 0 }
  await saveAuth(a)
  return a
}
