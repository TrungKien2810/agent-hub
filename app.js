import { CONFIG } from './config.js'
import { loadAuth, saveAuth, exchange } from './github-auth.js'

// Routes live in the hash: the OAuth redirect_uri must stay exactly `/agent-hub/`.
//   #/            chat list          #/c/<n>        one chat
//   #/new         new chat           #/review[/<branch>]
const $ = (id) => document.getElementById(id)
const LABEL = 'agent-chat'
// Night loop (Sect-Master .agent/night-loop.md): with this label each agent run starts the next one
// until Claude or Codex runs out of usage; the workflow removes it when the night ends.
const NIGHT = 'night-loop'
const NO_REPLY_MIN = 70 // agent.yml timeout is 60 min
const FIXTURE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has('fixture')
let fx = null // dev fixture module (localhost only)

let auth = null
let game = CONFIG.games[Number(localStorage.getItem('game')) || 0] ?? CONFIG.games[0]
let viewSeq = 0 // bumped on every route change; async renders drop stale results
let pollTimer = null
let inApp = 0 // in-app navigations, so ‹ can use history.back()

// ---------- storage ----------
const local = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
}

// ---------- GitHub ----------
async function token() {
  if (auth.expires_at && Date.now() > auth.expires_at) {
    const login = auth.login
    try { auth = await exchange({ refresh_token: auth.refresh_token }) } catch { return signedOut() } // revoked/expired → login screen
    if (login) { auth.login = login; await saveAuth(auth) }
  }
  return auth.access_token
}

async function gh(path, opts = {}) {
  if (fx) return fx.gh(path, opts)
  const r = await fetch(`https://api.github.com${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${await token()}`, Accept: 'application/vnd.github+json', ...opts.headers },
  })
  if (r.status === 401) return signedOut()
  if (!r.ok) throw new Error(`GitHub ${r.status}: ${(await r.text()).slice(0, 160)}`)
  return r.status === 204 ? null : r.json()
}

async function gql(query, variables) {
  if (fx) return fx.gql(query, variables)
  const j = await gh('/graphql', { method: 'POST', body: JSON.stringify({ query, variables }) })
  if (j.errors?.length) throw new Error(j.errors[0].message)
  return j.data
}

async function signedOut() {
  await saveAuth(null)
  location.reload()
  return new Promise(() => {}) // page is going away
}

const repoVars = () => { const [owner, name] = game.repo.split('/'); return { owner, name } }

// ---------- small helpers ----------
const rtf = new Intl.RelativeTimeFormat('vi', { numeric: 'auto' })
function ago(iso) {
  const s = (new Date(iso) - Date.now()) / 1000
  for (const [u, n] of [['day', 86400], ['hour', 3600], ['minute', 60]]) if (Math.abs(s) >= n) return rtf.format(Math.round(s / n), u)
  return 'vừa xong'
}
const minutesSince = (iso) => (Date.now() - new Date(iso)) / 60000
// Who answers: Claude (agent.yml, "@claude"), DSH headless (Sect-Master dsh-chat.yml, "@dsh") or
// Codex directly (codex-chat.yml, "@codex"), for when the others are out of usage. One global
// choice: when Claude is out, it is out for every chat. A message must name only one of them, or
// several workflows answer it.
const AGENTS = {
  claude: { label: 'Claude', workflow: 'agent', night: true },
  dsh: { label: 'DSH', workflow: 'dsh-chat', night: false },
  codex: { label: 'Codex', workflow: 'codex-chat', night: false },
}
const AGENT_IDS = Object.keys(AGENTS)
// Agents whose runner reads a model choice from the message (Sect-Master .agent/models.json).
const MODEL_AGENTS = ['dsh', 'codex']
const MODELS_TTL = 60 * 60 * 1000 // the runner's table changes when someone edits it, not per visit
let models = null // { repo, agents } from <game repo>/.agent/models.json; null = not loaded yet
let agent = AGENTS[local.get('agent', 'claude')] ? local.get('agent', 'claude') : 'claude'
const withMention = (s) => {
  for (const id of AGENT_IDS) if (id !== agent) s = s.replace(new RegExp(`@${id}\\b\\s*`, 'g'), '')
  s = s.trim()
  return new RegExp(`@${agent}\\b`).test(s) ? s : `@${agent} ${s}`
}
// The model choice travels with the message as an invisible directive; the runner strips it before the
// model reads the chat. Rendering on GitHub ignores HTML comments, so the message still looks clean.
// A directive pasted from an older message is removed first: the picker, not the draft, is authoritative.
const withModel = (s) => {
  s = String(s).replace(/<!--\s*agent-hub:model[\s\S]*?-->\s*/g, '')
  if (!MODEL_AGENTS.includes(agent)) return s
  const id = chosenModel(agent)
  return id ? `<!-- agent-hub:model ${JSON.stringify({ agent, model: id })} -->\n${s}` : s
}
const stripMention = (s) => s.replace(/<!--\s*agent-hub:model[\s\S]*?-->\s*/g, '').replace(/^@(claude|dsh|codex)\s*/, '')
// Another agent run failed or hit its limit: the phone should offer the other agent, not only Claude.
// This runs on the rendered comment text, so it matches what each workflow posts as its failure line.
const AGENT_OUT = /usage limit|hit your limit|out of extra usage|hết usage|rate limit|quota|429|Claude encountered an error|Agent run failed|DSH cũng bị giới hạn|Codex cũng đang hết usage|dừng giữa chừng|Model đã chọn không chạy được/i

// ---------- models ----------
// One source: the game repo's .agent/models.json, the same file the runner's model-pick.mjs reads, so
// the phone can never offer an id the workflow would reject. Fallback only when the file is unreadable.
function modelTable(a) {
  const fetched = models?.repo === game.repo ? models.agents?.[a] : null
  return fetched?.models?.length ? fetched : CONFIG.modelsFallback?.[a]
}
function chosenModel(a) {
  const t = modelTable(a)
  const saved = local.get(`model:${a}`, '')
  return t?.models?.some((m) => m.id === saved) ? saved : (t?.default ?? '')
}
function chosenVision(a) {
  return modelTable(a)?.models?.find((m) => m.id === chosenModel(a))?.vision
}
function agentNote() {
  const base = AGENTS[agent].night ? '' : agent === 'dsh' ? 'DSH headless · không chạy đêm' : 'Không qua Claude · không chạy đêm'
  const warn = MODEL_AGENTS.includes(agent) && chosenVision(agent) === false
    ? 'Model này không đọc ảnh — job asset sẽ không soi được ảnh 1×'
    : ''
  return [base, warn].filter(Boolean).join(' · ')
}
function renderModelPickers() {
  const t = modelTable(agent)
  const show = MODEL_AGENTS.includes(agent) && !!t?.models?.length
  for (const [sel, wrap] of [[$('model'), $('model-opt')], [$('model-new'), $('model-new-opt')]]) {
    wrap.hidden = !show
    if (!show) { sel.replaceChildren(); continue }
    const chosen = chosenModel(agent)
    sel.replaceChildren(...t.models.map((m) => {
      const o = new Option(m.vision === false ? `${m.label || m.id} · không ảnh` : (m.label || m.id), m.id)
      o.title = m.note || m.id
      return o
    }))
    sel.value = chosen
    sel.setAttribute('aria-label', `Model cho ${AGENTS[agent].label}`)
    sel.title = t.models.find((m) => m.id === chosen)?.note || chosen
  }
  const note = agentNote()
  $('agent-note').textContent = note
  $('new-agent-note').textContent = note
}
function decodeBase64(s) {
  const bin = atob(String(s).replace(/\s+/g, ''))
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
}
async function loadModels() {
  const key = `models:${game.repo}`
  const cached = local.get(key, null)
  const fresh = cached?.at && Date.now() - cached.at < MODELS_TTL && cached.agents
  if (fresh) { models = { repo: game.repo, agents: cached.agents }; renderModelPickers(); return }
  try {
    const ref = game.reviewBranch ? `?ref=${encodeURIComponent(game.reviewBranch)}` : ''
    const file = await gh(`/repos/${game.repo}/contents/.agent/models.json${ref}`)
    const data = JSON.parse(file.encoding === 'base64' ? decodeBase64(file.content) : file.content)
    if (!data?.agents || typeof data.agents !== 'object') throw new Error('agents missing')
    models = { repo: game.repo, agents: data.agents }
    local.set(key, { at: Date.now(), agents: data.agents })
  } catch (e) {
    // A stale table still beats no table; with neither, the built-in defaults keep sending possible.
    models = { repo: game.repo, agents: cached?.agents ?? null }
    console.debug('models.json unavailable, using fallback:', e.message)
  }
  renderModelPickers()
}

function banner(msg) {
  $('banner-text').textContent = msg
  $('banner').hidden = !msg
}
$('banner-close').onclick = () => banner('')
const fail = (e) => { console.error(e); banner(e.message || String(e)) }

function autogrow(t) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; if (t.id === 'text') syncSendBtn() }

// ---------- login ----------
async function initAuth() {
  const q = new URLSearchParams(location.search)
  if (q.get('code')) {
    const back = sessionStorage.getItem('after-login') || ''
    history.replaceState(null, '', location.pathname + back)
    if (q.get('state') !== sessionStorage.getItem('oauth-state')) throw new Error('Phiên đăng nhập không khớp, hãy đăng nhập lại.')
    return exchange({ code: q.get('code') })
  }
  return loadAuth()
}

$('login-btn').onclick = () => {
  const state = crypto.randomUUID()
  sessionStorage.setItem('oauth-state', state)
  sessionStorage.setItem('after-login', location.hash)
  const u = new URL('https://github.com/login/oauth/authorize')
  u.searchParams.set('client_id', CONFIG.clientId)
  u.searchParams.set('redirect_uri', location.origin + location.pathname)
  u.searchParams.set('state', state)
  location.href = u
}

// ---------- chat list ----------
const LIST_Q = `query($owner:String!,$name:String!){repository(owner:$owner,name:$name){
  issues(labels:["${LABEL}"],first:30,orderBy:{field:UPDATED_AT,direction:DESC}){nodes{
    number title state createdAt author{login} bodyText labels(first:10){nodes{name}}
    comments(last:1){nodes{author{login} createdAt updatedAt bodyText}}}}}}`

// claude-code-action posts ONE comment when a run starts and keeps editing it, so "activity" is
// the comment's updatedAt, and "Agent đã phản hồi" may still mean "working".
const seenAt = (n) => { const v = local.get('seen', {})[`${game.repo}#${n}`]; return typeof v === 'string' ? v : '' }
function markSeen(n, iso) { const s = local.get('seen', {}); s[`${game.repo}#${n}`] = iso; local.set('seen', s) }

function chatStatus(it) {
  const c = it.comments.nodes[0]
  const last = c ?? { author: it.author, createdAt: it.createdAt, updatedAt: it.createdAt, bodyText: it.bodyText }
  const mine = last.author?.login === auth.login
  let tag
  if (it.state === 'CLOSED') tag = ['closed', 'Đã đóng']
  else if (!mine) tag = ['reply', 'Agent đã phản hồi']
  else if (minutesSince(last.createdAt) > NO_REPLY_MIN) tag = ['wait', 'Chưa thấy trả lời']
  else tag = ['wait', 'Chờ agent']
  return { last, mine, tag, at: last.updatedAt, unread: it.state !== 'CLOSED' && !mine && last.updatedAt > seenAt(it.number) }
}

async function renderList(seq) {
  if (!$('chats').children.length && !$('chats-state').textContent.startsWith('Chưa có')) {
    $('chats-skeleton').hidden = false
    $('chats-state').hidden = true
  }
  const data = await gql(LIST_Q, repoVars())
  if (seq !== viewSeq) return
  $('chats-skeleton').hidden = true
  const items = data.repository.issues.nodes
  $('chats').replaceChildren(...items.map((it) => {
    const s = chatStatus(it)
    const li = document.createElement('li')
    li.innerHTML = `<a><span class="c-title"></span><span class="c-time"></span>
      <span class="c-last"><span class="tag"></span><span class="c-text"></span></span></a>`
    const a = li.firstElementChild
    a.href = `#/c/${it.number}`
    a.querySelector('.c-title').textContent = it.title
    if (s.unread) a.querySelector('.c-title').insertAdjacentHTML('afterbegin', '<span class="new" aria-label="mới"></span>')
    a.querySelector('.c-time').textContent = ago(s.at)
    a.querySelector('.tag').className = `tag ${s.tag[0]}`
    a.querySelector('.tag').textContent = s.tag[1]
    a.querySelector('.c-text').textContent = `${s.mine ? 'Bạn: ' : ''}${stripMention(s.last.bodyText).slice(0, 120)}`
    if (it.state === 'OPEN' && it.labels?.nodes.some((l) => l.name === NIGHT)) a.querySelector('.tag').insertAdjacentHTML('afterend', '<span class="tag night">Chạy đêm</span>')
    return li
  }))
  $('chats-state').textContent = items.length ? '' : 'Chưa có chat nào. Bấm “Chat mới” bên dưới để giao việc đầu tiên cho agent.'
  $('chats-state').hidden = !!items.length
}

// ---------- agent switch ----------
function setAgent(a) {
  if (!AGENTS[a]) a = 'claude'
  agent = a
  local.set('agent', agent)
  for (const r of document.querySelectorAll('input[name="agent"], input[name="new-agent"]')) r.checked = r.value === agent
  // Night loop chains with "@claude" comments: it is Claude-only.
  $('new-night-opt').hidden = !AGENTS[agent].night
  if (!AGENTS[agent].night) { $('new-night').checked = false; $('night-toggle').checked = false }
  renderModelPickers()
  if (thread) { renderNight(); updateHint() }
  syncSendBtn(); syncNewBtn()
}
for (const r of document.querySelectorAll('input[name="agent"], input[name="new-agent"]')) r.onchange = () => setAgent(r.value)
for (const sel of [$('model'), $('model-new')]) sel.onchange = (e) => { local.set(`model:${agent}`, e.target.value); renderModelPickers() }

// ---------- thread ----------
let thread = null // { n, sig, myLatest, lastIsMine, closed, night, agentOut }

function bubble(author, html, when, edited) {
  const d = document.createElement('div')
  d.className = 'msg' + (author === auth.login ? ' me' : '')
  d.innerHTML = `<div class="who"><span></span> · <time></time></div><div class="body"></div>`
  d.querySelector('.who span').textContent = author === auth.login ? 'Bạn' : author.endsWith("[bot]") ? 'Agent' : author
  d.querySelector('time').textContent = when ? ago(when) : 'đang gửi…'
  if (when) d.querySelector('time').dateTime = when
  if (when && edited && new Date(edited) - new Date(when) > 60000) d.querySelector('time').textContent += ` · cập nhật ${ago(edited)}`
  d.querySelector('.body').innerHTML = html // GitHub-rendered body_html, already sanitized
  return d
}

// Links the agent's replies point at: branches (tree/compare) and PRs. Only shown when they appear.
function findLinks(htmls) {
  const base = `https://github.com/${game.repo}/`
  const branches = new Set(); const prs = new Set()
  for (const h of htmls) {
    for (const m of h.matchAll(/href="([^"]+)"/g)) {
      const href = m[1].replace(/&amp;/g, '&')
      if (!href.toLowerCase().startsWith(base.toLowerCase())) continue
      const rest = href.slice(base.length).split(/[?#]/)[0]
      let b = rest.match(/^tree\/(.+)$/)?.[1] ?? rest.match(/^compare\/[^.]+\.\.\.?(.+)$/)?.[1]
      if (b) branches.add(decodeURIComponent(b))
      const pr = rest.match(/^pull\/(\d+)/)?.[1]
      if (pr) prs.add(pr)
    }
  }
  return { branches: [...branches], prs: [...prs] }
}

async function renderThread(seq, n, { force = false } = {}) {
  const html = { Accept: 'application/vnd.github.html+json' }
  const [issue, comments] = await Promise.all([
    gh(`/repos/${game.repo}/issues/${n}`, { headers: html }),
    gh(`/repos/${game.repo}/issues/${n}/comments?per_page=100`, { headers: html }),
  ])
  if (seq !== viewSeq) return
  $('title').textContent = issue.title
  const sig = issue.updated_at + issue.state + (issue.labels ?? []).map((l) => l.name).join() + comments.map((c) => c.id + c.updated_at).join()
  if (!force && thread?.sig === sig) return
  markSeen(n, comments.reduce((m, c) => (c.updated_at > m ? c.updated_at : m), ''))

  const box = $('thread-scroll')
  const atBottom = !thread?.sig || box.scrollHeight - box.scrollTop - box.clientHeight < 60
  const all = [{ user: issue.user, body_html: issue.body_html, created_at: issue.created_at, updated_at: issue.created_at }, ...comments]
  $('thread').replaceChildren(...all.map((c) => bubble(c.user.login, c.body_html || '', c.created_at, c.updated_at)))
  if (issue.state === 'closed') $('thread').insertAdjacentHTML('beforeend', '<p class="state">Chat đã đóng. Gửi tin mới sẽ không mở lại — hãy tạo chat mới.</p>')
  $('thread-state').hidden = true

  const last = all[all.length - 1]
  const myLatest = all.filter((c) => c.user.login === auth.login).pop()?.created_at ?? null
  const lastAgent = [...comments].reverse().find((c) => c.user.login !== auth.login)
  thread = { n, sig, myLatest, lastIsMine: last.user.login === auth.login, closed: issue.state === 'closed',
             night: (issue.labels ?? []).some((l) => l.name === NIGHT),
             agentOut: !!lastAgent && AGENT_OUT.test(lastAgent.body_html || '') }
  updateHint()
  renderNight()
  renderLinks(findLinks(all.map((c) => c.body_html || '')))
  if (atBottom) box.scrollTop = box.scrollHeight
}

function renderLinks({ branches, prs }) {
  const box = $('thread-links')
  const items = [
    // With a fixed review branch every run lands there, so one button replaces the per-run branches.
    ...(game.reviewBranch && branches.length ? [game.reviewBranch] : branches).map((b) => { const a = document.createElement('a'); a.className = 'btn'; a.href = `#/review/${encodeURIComponent(b)}`; a.textContent = `Review ${b}`; return a }),
    ...prs.map((p) => { const a = document.createElement('a'); a.className = 'btn ghost'; a.href = `https://github.com/${game.repo}/pull/${p}`; a.target = '_blank'; a.rel = 'noopener'; a.textContent = `PR #${p}`; return a }),
  ]
  box.replaceChildren(...items)
  box.hidden = !items.length
}

// agent.yml runs one job per chat (concurrency group, no cancel-in-progress): while one runs, only
// one more waits; a newer message replaces the waiting one. Warn whenever a run may be in flight.
function updateHint() {
  const h = $('thread-hint')
  const age = thread?.myLatest ? minutesSince(thread.myLatest) : Infinity
  if (!thread || thread.closed) h.hidden = true
  else if (thread.agentOut && !thread.lastIsMine) {
    const others = AGENT_IDS.filter((id) => id !== agent)
    h.innerHTML = `Agent vừa lỗi hoặc hết usage. ${others.map((id) => `<button type="button" class="btn ghost" data-agent="${id}">${AGENTS[id].label}</button>`).join(' ')}`
    for (const b of h.querySelectorAll('button')) b.onclick = () => { setAgent(b.dataset.agent); $('text').focus() }
    h.hidden = false
  } else if (age < NO_REPLY_MIN) {
    h.textContent = 'Agent có thể vẫn đang chạy tin trước của bạn. Gửi thêm nhiều tin lúc này thì tin đang xếp hàng có thể bị bỏ qua — nên gộp ý vào một tin.'
    h.hidden = false
  } else if (thread.lastIsMine) {
    h.innerHTML = 'Chưa thấy agent trả lời. <a target="_blank" rel="noopener">Xem lần chạy trên GitHub Actions</a> để biết vì sao.'
    h.querySelector('a').href = `https://github.com/${game.repo}/actions/workflows/${AGENTS[agent].workflow}.yml`
    h.hidden = false
  } else h.hidden = true
}

// Night loop: off -> a checkbox that makes the next send start the night; on -> a line + Dừng.
function renderNight() {
  const on = !!thread?.night
  $('night-bar').hidden = !thread || thread.closed || (!on && !AGENTS[agent].night)
  $('agent-bar').hidden = !thread || thread.closed
  $('night-on').hidden = !on
  $('night-opt').hidden = on
  if (on) $('night-toggle').checked = false
  syncSendBtn()
}
const ensureLabel = (name, color) =>
  gh(`/repos/${game.repo}/labels`, { method: 'POST', body: JSON.stringify({ name, color }) }).catch(() => {}) // 422 = exists
$('night-toggle').onchange = () => syncSendBtn()
$('night-stop').onclick = async () => {
  if (!thread || sending) return
  const n = thread.n; const seq = viewSeq
  $('night-stop').disabled = true
  try {
    await gh(`/repos/${game.repo}/issues/${n}/labels/${NIGHT}`, { method: 'DELETE' })
    banner('Đã tắt chạy đêm. Lượt đang chạy (và lượt đang xếp hàng, nếu có) vẫn làm xong rồi mới dừng.')
    if (seq === viewSeq) await renderThread(seq, n, { force: true })
  } catch (err) { fail(new Error(`Chưa tắt được: ${err.message}`)) }
  finally { $('night-stop').disabled = false }
}

const draftKey = (k) => `draft:${game.repo}:${k}`
let sending = false // a send/create is in flight: keep its button off so one tap = one agent run
const syncSendBtn = () => {
  $('send-btn').disabled = sending || !$('text').value.trim()
  $('send-btn').textContent = !AGENTS[agent].night ? `Gửi · ${AGENTS[agent].label}` : $('night-toggle').checked && !thread?.night ? 'Gửi · chạy đêm' : 'Gửi'
}
const syncNewBtn = () => {
  $('new-btn').disabled = sending || !$('new-text').value.trim()
  $('new-btn').textContent = !AGENTS[agent].night ? `Gửi cho ${AGENTS[agent].label}` : 'Gửi cho agent'
}
$('text').oninput = (e) => { autogrow(e.target); localStorage.setItem(draftKey(thread?.n), e.target.value); syncSendBtn() }
$('text').onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('send').requestSubmit() }

$('send').onsubmit = async (e) => {
  e.preventDefault()
  const text = $('text').value.trim()
  if (!text || !thread) return
  if (sending) return
  const n = thread.n; const seq = viewSeq
  sending = true; syncSendBtn()
  const pending = bubble(auth.login, '', null)
  pending.classList.add('pending')
  pending.querySelector('.body').textContent = text
  $('thread').append(pending)
  $('thread-scroll').scrollTop = $('thread-scroll').scrollHeight
  $('text').value = ''; autogrow($('text'))
  try {
    // The label must be on the issue before the comment: the workflow reads it from the event.
    if ($('night-toggle').checked && !thread.night && agent === 'claude') {
      await ensureLabel(NIGHT, '3b2a7a')
      await gh(`/repos/${game.repo}/issues/${n}/labels`, { method: 'POST', body: JSON.stringify({ labels: [NIGHT] }) })
      $('night-toggle').checked = false
    }
    await gh(`/repos/${game.repo}/issues/${n}/comments`, { method: 'POST', body: JSON.stringify({ body: withModel(withMention(text)) }) })
    localStorage.removeItem(draftKey(n))
    if (seq === viewSeq) await renderThread(seq, n, { force: true })
  } catch (err) {
    pending.remove()
    if (seq === viewSeq) { $('text').value = text; autogrow($('text')) }
    fail(new Error(`Chưa gửi được: ${err.message}`))
  } finally {
    sending = false; syncSendBtn()
  }
}

// ---------- new chat ----------
$('new-text').oninput = (e) => { localStorage.setItem(draftKey('new'), e.target.value); syncNewBtn() }
$('new-form').onsubmit = async (e) => {
  e.preventDefault()
  const text = $('new-text').value.trim()
  if (!text || sending) return
  sending = true; syncNewBtn()
  try {
    const night = $('new-night').checked && agent === 'claude'
    await ensureLabel(LABEL, '2457c5')
    if (night) await ensureLabel(NIGHT, '3b2a7a')
    const title = stripMention(text.split('\n')[0]).slice(0, 80) || 'Chat với agent'
    const issue = await gh(`/repos/${game.repo}/issues`, {
      method: 'POST', body: JSON.stringify({ title, body: withModel(withMention(text)), labels: night ? [LABEL, NIGHT] : [LABEL] }),
    })
    localStorage.removeItem(draftKey('new'))
    $('new-text').value = ''; $('new-night').checked = false
    location.replace(`#/c/${issue.number}`)
  } catch (err) {
    fail(new Error(`Chưa tạo được chat: ${err.message}`))
  } finally {
    sending = false; syncNewBtn()
  }
}

// ---------- review ----------
const REFS_Q = `query($owner:String!,$name:String!){repository(owner:$owner,name:$name){
  defaultBranchRef{name}
  refs(refPrefix:"refs/heads/",first:100,orderBy:{field:TAG_COMMIT_DATE,direction:DESC}){nodes{
    name target{... on Commit{oid committedDate messageHeadline}}}}}}`
let refs = null // { repo, def, list: [{name, oid, date, headline}] }

async function loadRefs(force) {
  if (refs?.repo === game.repo && !force) return refs
  const d = await gql(REFS_Q, repoVars())
  refs = { repo: game.repo, def: d.repository.defaultBranchRef?.name,
           list: d.repository.refs.nodes.map((n) => ({ name: n.name, oid: n.target.oid, date: n.target.committedDate, headline: n.target.messageHeadline })) }
  return refs
}

async function renderReview(seq, wanted, force) {
  const r = await loadRefs(force)
  if (seq !== viewSeq) return
  const pick = r.list.find((b) => b.name === wanted) ?? r.list.find((b) => b.name === game.reviewBranch) ?? r.list.find((b) => b.name === r.def) ?? r.list[0]
  if (!pick) { $('review-state').textContent = 'Repo chưa có nhánh nào.'; return }
  if (wanted && pick.name !== wanted) banner(`Không thấy nhánh “${wanted}”, đang mở ${pick.name}.`)
  $('branch').replaceChildren(...r.list.map((b) => new Option(`${b.name}${b.name === game.reviewBranch ? ' (review)' : b.name === r.def ? ' (mặc định)' : ''} · ${ago(b.date)}`, b.name)))
  $('branch').value = pick.name
  $('title').textContent = 'Review'
  $('review-meta').innerHTML = '<span class="oid"></span> · <span class="msg-head"></span>'
  $('review-meta').querySelector('.oid').textContent = pick.oid.slice(0, 7)
  $('review-meta').querySelector('.msg-head').textContent = pick.headline
  const src = fx ? 'dev/review-sample.html' : `view/${game.repo}/${pick.oid}/${game.review}`
  $('open-full').href = src
  if ($('review').getAttribute('src') !== src) {
    if (!fx) { await token(); await navigator.serviceWorker.ready } // fresh token before sw.js reads it
    $('review-state').textContent = 'Đang tải review… lần đầu mở một commit có thể mất vài chục giây.'
    $('review-state').hidden = false
    $('review').src = src
  }
}
$('review').onload = () => { $('review-state').hidden = true }
$('branch').onchange = () => location.replace(`#/review/${encodeURIComponent($('branch').value)}`)
$('reload').onclick = () => { const seq = viewSeq; renderReview(seq, $('branch').value, true).catch(fail) }

// ---------- router ----------
const VIEWS = ['view-list', 'view-thread', 'view-new', 'view-review']
function show(view, { tabs = true, back = false, title = 'Agent Hub' } = {}) {
  document.body.classList.toggle('wide', view === 'view-review')
  for (const v of VIEWS) $(v).hidden = v !== view
  $('tabs').hidden = !tabs
  $('back').hidden = !back
  $('game').hidden = back || CONFIG.games.length < 2
  $('title').textContent = title
  $('tab-chat').toggleAttribute('aria-current', view === 'view-list')
  $('tab-review').toggleAttribute('aria-current', view === 'view-review')
  if (view === 'view-list') $('tab-chat').setAttribute('aria-current', 'page')
  if (view === 'view-review') $('tab-review').setAttribute('aria-current', 'page')
  if (view === 'view-thread') syncSendBtn()
  if (view === 'view-new') queueMicrotask(syncNewBtn)
}

function poll(fn, ms) {
  clearInterval(pollTimer)
  pollTimer = setInterval(() => { if (!document.hidden) fn().catch(fail) }, ms)
}

function route() {
  const seq = ++viewSeq
  clearInterval(pollTimer)
  const [, a, b] = location.hash.slice(1).split('/')
  if (a === 'c' && /^\d+$/.test(b)) {
    const n = Number(b)
    show('view-thread', { tabs: false, back: true, title: `#${n}` })
    if (thread?.n !== n) { thread = null; $('thread').replaceChildren(); $('thread-links').hidden = true; $('night-bar').hidden = true; $('night-toggle').checked = false; $('thread-state').textContent = 'Đang tải…'; $('thread-state').hidden = false }
    $('text').value = localStorage.getItem(draftKey(n)) ?? ''; autogrow($('text'))
    const go = () => renderThread(seq, n)
    go().catch((e) => { if (seq === viewSeq && !thread) $('thread-state').textContent = 'Không mở được chat này.'; fail(e) }); poll(go, 10000)
  } else if (a === 'new') {
    show('view-new', { tabs: false, back: true, title: 'Chat mới' })
    $('new-text').value = localStorage.getItem(draftKey('new')) ?? ''
    $('new-text').focus()
  } else if (a === 'review') {
    show('view-review')
    renderReview(seq, b ? decodeURIComponent(b) : null).catch(fail)
  } else {
    show('view-list')
    const go = () => renderList(seq)
    go().catch(fail); poll(go, 30000)
  }
}

window.addEventListener('hashchange', () => { inApp++; banner(''); route() })
document.addEventListener('visibilitychange', () => { if (!document.hidden && auth) route() })
$('back').onclick = () => (inApp > 0 ? history.back() : location.replace('#/'))

setAgent(agent)
$('game').replaceChildren(...CONFIG.games.map((g, i) => new Option(g.repo.split('/')[1], i)))
$('game').value = String(CONFIG.games.indexOf(game))
$('game').onchange = () => {
  game = CONFIG.games[$('game').value]
  localStorage.setItem('game', $('game').value)
  refs = null; thread = null; models = null; $('review').removeAttribute('src')
  renderModelPickers()
  loadModels().catch((e) => console.debug(e))
  route()
}

// ---------- boot ----------
if (FIXTURE) fx = await import('./dev/fixture.js')
else navigator.serviceWorker.register('sw.js')
try {
  auth = fx ? fx.auth : await initAuth()
} catch (e) {
  $('login-err').textContent = e.message
}
if (!auth) {
  $('login').hidden = false
} else {
  try {
    if (!auth.login) { auth.login = (await gh('/user')).login; await saveAuth(auth) }
    route()
    // The picker starts with the built-in defaults and upgrades once the repo table arrives.
    loadModels().catch((e) => console.debug(e))
  } catch (e) { fail(e) }
}
