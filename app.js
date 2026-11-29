import { CONFIG } from './config.js'

const $ = (id) => document.getElementById(id)
const LABEL = 'agent-chat'
let auth = null
let game = CONFIG.games[0]
let openIssue = null
let pollTimer = null

// ---- token storage (IndexedDB, so the service worker can read it too) ----
function idb(mode, fn) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('agent-hub', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('kv')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const req = fn(open.result.transaction('kv', mode).objectStore('kv'))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    }
  })
}
const loadAuth = () => idb('readonly', (s) => s.get('auth'))
const saveAuth = (a) => idb('readwrite', (s) => s.put(a, 'auth'))

async function exchange(payload) {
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

async function token() {
  if (auth.expires_at && Date.now() > auth.expires_at) {
    const login = auth.login
    auth = await exchange({ refresh_token: auth.refresh_token })
    if (login) { auth.login = login; await saveAuth(auth) }
  }
  return auth.access_token
}

async function gh(path, opts = {}) {
  const r = await fetch(`https://api.github.com${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${await token()}`, Accept: 'application/vnd.github+json', ...opts.headers },
  })
  if (r.status === 401) { await saveAuth(null); location.reload() }
  if (!r.ok) throw new Error(`GitHub ${r.status}: ${(await r.text()).slice(0, 200)}`)
  return r.status === 204 ? null : r.json()
}

// ---- login (GitHub App web flow; the Worker holds client_secret) ----
async function initAuth() {
  const q = new URLSearchParams(location.search)
  if (q.get('code')) {
    history.replaceState(null, '', location.pathname)
    if (q.get('state') !== sessionStorage.getItem('oauth-state')) throw new Error('state không khớp, đăng nhập lại')
    return exchange({ code: q.get('code') })
  }
  return loadAuth()
}

$('login-btn').onclick = () => {
  const state = crypto.randomUUID()
  sessionStorage.setItem('oauth-state', state)
  const u = new URL('https://github.com/login/oauth/authorize')
  u.searchParams.set('client_id', CONFIG.clientId)
  u.searchParams.set('redirect_uri', location.origin + location.pathname)
  u.searchParams.set('state', state)
  location.href = u
}

// ---- chat = issues labelled agent-chat; replies come from the game repo's agent workflow ----
async function listIssues() {
  stopPoll()
  openIssue = null
  $('thread').hidden = $('send').hidden = $('thread-bar').hidden = true
  $('list-bar').hidden = $('issues').hidden = false
  const items = await gh(`/repos/${game.repo}/issues?labels=${LABEL}&state=all&per_page=30`)
  $('issues').replaceChildren(...items.map((it) => {
    const li = document.createElement('li')
    li.innerHTML = `<div></div><div class="muted"></div>`
    li.children[0].textContent = `#${it.number} ${it.title}`
    li.children[1].textContent = `${it.state} · ${new Date(it.updated_at).toLocaleString()} · ${it.comments} trả lời`
    li.onclick = () => showThread(it)
    return li
  }))
  if (!items.length) $('issues').innerHTML = '<li class="muted">Chưa có chat nào.</li>'
}

function bubble(author, html) {
  const d = document.createElement('div')
  d.className = 'msg' + (author === auth.login ? ' me' : '')
  d.innerHTML = `<div class="who"></div><div></div>`
  d.children[0].textContent = author
  d.children[1].innerHTML = html // GitHub-rendered, already sanitized
  return d
}

let lastSig = ''
async function renderThread() {
  const html = { Accept: 'application/vnd.github.html+json' }
  const [issue, comments] = await Promise.all([
    gh(`/repos/${game.repo}/issues/${openIssue.number}`, { headers: html }),
    gh(`/repos/${game.repo}/issues/${openIssue.number}/comments?per_page=100`, { headers: html }),
  ])
  const sig = issue.updated_at + comments.map((c) => c.id + c.updated_at).join()
  if (sig === lastSig) return
  lastSig = sig
  const t = $('thread')
  const atBottom = t.scrollHeight - t.scrollTop - t.clientHeight < 40
  t.replaceChildren(bubble(issue.user.login, issue.body_html || ''),
    ...comments.map((c) => bubble(c.user.login, c.body_html || '')))
  if (atBottom) t.scrollTop = t.scrollHeight
}

async function showThread(issue) {
  openIssue = issue
  lastSig = ''
  $('list-bar').hidden = $('issues').hidden = true
  $('thread').hidden = $('send').hidden = $('thread-bar').hidden = false
  $('thread-title').textContent = `#${issue.number} ${issue.title}`
  $('thread-link').href = issue.html_url
  $('thread').replaceChildren()
  await renderThread()
  $('thread').scrollTop = $('thread').scrollHeight
  startPoll()
}

function startPoll() {
  stopPoll()
  pollTimer = setInterval(() => { if (!document.hidden && openIssue) renderThread().catch(showErr) }, 10000)
}
function stopPoll() { clearInterval(pollTimer) }

const withMention = (s) => (/@claude\b/.test(s) ? s : `@claude ${s}`)

$('new-chat').onclick = async () => {
  const text = prompt('Yêu cầu cho agent:')
  if (!text?.trim()) return
  await gh(`/repos/${game.repo}/labels`, { method: 'POST', body: JSON.stringify({ name: LABEL, color: '2f6feb' }) })
    .catch(() => {}) // 422 = label already exists
  const issue = await gh(`/repos/${game.repo}/issues`, {
    method: 'POST',
    body: JSON.stringify({ title: text.trim().slice(0, 70), body: withMention(text.trim()), labels: [LABEL] }),
  })
  showThread(issue)
}

$('send').onsubmit = async (e) => {
  e.preventDefault()
  const text = $('text').value.trim()
  if (!text) return
  $('text').value = ''
  await gh(`/repos/${game.repo}/issues/${openIssue.number}/comments`, {
    method: 'POST', body: JSON.stringify({ body: withMention(text) }),
  })
  await renderThread()
  $('thread').scrollTop = $('thread').scrollHeight
}
$('back').onclick = () => listIssues().catch(showErr)

// ---- review.html, served through sw.js at view/<owner>/<repo>/<sha>/<path> ----
async function loadBranches() {
  const repo = await gh(`/repos/${game.repo}`)
  const branches = await gh(`/repos/${game.repo}/branches?per_page=100`)
  branches.sort((a, b) => (a.name === repo.default_branch ? -1 : b.name === repo.default_branch ? 1 : 0))
  $('branch').replaceChildren(...branches.map((b) => new Option(b.name, b.commit.sha)))
}

async function showReview() {
  await token() // refresh before the service worker uses it
  await navigator.serviceWorker.ready
  const src = `view/${game.repo}/${$('branch').value}/${game.review}`
  $('review').src = src
  $('open-full').href = src
  $('review-msg').textContent = `${$('branch').selectedOptions[0].text} @ ${$('branch').value.slice(0, 7)}`
}

// ---- tabs / game switch ----
function tab(name) {
  $('tab-chat').setAttribute('aria-pressed', name === 'chat')
  $('tab-review').setAttribute('aria-pressed', name === 'review')
  $('pane-chat').classList.toggle('on', name === 'chat')
  $('pane-review').classList.toggle('on', name === 'review')
  if (name === 'review' && !$('review').src) showReview().catch(showErr)
}
$('tab-chat').onclick = () => tab('chat')
$('tab-review').onclick = () => tab('review')
$('branch').onchange = () => showReview().catch(showErr)
$('reload').onclick = async () => { await loadBranches(); await showReview() }

$('game').replaceChildren(...CONFIG.games.map((g, i) => new Option(g.repo.split('/')[1], i)))
$('game').onchange = async () => {
  game = CONFIG.games[$('game').value]
  $('review').removeAttribute('src')
  await Promise.all([listIssues(), loadBranches()])
  if ($('pane-review').classList.contains('on')) await showReview()
}

function showErr(e) { console.error(e); alert(e.message) }

// ---- boot ----
navigator.serviceWorker.register('sw.js')
try {
  auth = await initAuth()
} catch (e) {
  $('login-err').textContent = e.message
}
if (!auth) {
  $('login').hidden = false
  document.querySelectorAll('.pane, header button, #game').forEach((el) => (el.hidden = true))
} else {
  if (!auth.login) { auth.login = (await gh('/user')).login; await saveAuth(auth) }
  $('me').textContent = auth.login
  await Promise.all([listIssues(), loadBranches()]).catch(showErr)
}
