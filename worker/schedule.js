// Hẹn giờ gửi (02.12): Agent Hub posts a "schedule comment" on a chat issue and labels it `scheduled`.
// This cron (every 5 min) finds due schedule comments and posts the real "@claude …" / "@codex …"
// comment AS THE USER (secret GH_TOKEN) - only a user's comment triggers the game's workflows.
//
// Schedule comment format (written by app.js, never contains a raw @mention so it triggers nothing):
//   <!-- agent-hub:schedule {"at":"2026-12-03T01:20:00+07:00","agent":"claude"} -->
//   ⏰ Hẹn gửi cho Claude lúc …
//   <message text>            ← everything after the first line that starts with "⏰"
// After sending, the marker becomes `agent-hub:schedule-sent` and the header says when it went out.
// Only comments written by the token's own user are honoured. Label removed when nothing is pending.

const API = 'https://api.github.com'
const MARK = /<!-- agent-hub:schedule (\{.*?\}) -->/

async function gh(env, path, init = {}) {
  const r = await fetch(API + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.GH_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'agent-hub-scheduler',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  })
  if (!r.ok) throw new Error(`${init.method || 'GET'} ${path} -> ${r.status} ${await r.text()}`)
  return r.status === 204 ? null : r.json()
}

// Text the user typed: drop the marker + "⏰" header line, strip any leading mention.
export function parseSchedule(body) {
  const m = MARK.exec(body)
  if (!m) return null
  let spec
  try { spec = JSON.parse(m[1]) } catch { return null }
  const at = Date.parse(spec.at)
  if (!Number.isFinite(at) || !['claude', 'codex'].includes(spec.agent)) return null
  const lines = body.slice(m.index + m[0].length).split('\n')
  const head = lines.findIndex((l) => l.startsWith('⏰'))
  const text = lines.slice(head + 1).join('\n').trim().replace(/^@?(claude|codex)\b[:,]?\s*/i, '')
  return { at, agent: spec.agent, text, test: spec.test === true }
}

export async function runSchedules(env, now = Date.now()) {
  const log = []
  if (!env.GH_TOKEN) return ['GH_TOKEN secret not set - scheduler idle']
  const me =(await gh(env, '/user')).login
  for (const repo of (env.REPOS || '').split(',').map((s) => s.trim()).filter(Boolean)) {
    const issues = await gh(env, `/repos/${repo}/issues?labels=scheduled&state=open&per_page=50`)
    for (const issue of issues) {
      // newest comments last; a chat rarely has > 100, take the last page if it does
      const pages = Math.max(1, Math.ceil(issue.comments / 100))
      const comments = await gh(env, `/repos/${repo}/issues/${issue.number}/comments?per_page=100&page=${pages}`)
      let pending = 0
      for (const c of comments) {
        if (c.user.login !== me) continue
        const s = parseSchedule(c.body)
        if (!s) continue
        if (s.at > now) { pending++; continue }
        // Mark sent BEFORE posting: a failed mark must never lead to a second paid agent run.
        // test:true = post without the mention (proves the scheduler fires, starts no agent run)
        const mention = s.test ? '[thử hẹn giờ]' : s.agent === 'codex' ? '@codex' : '@claude'
        const sentAt = new Date(now).toLocaleString('vi-VN', { timeZone: env.TZ || 'Asia/Ho_Chi_Minh' })
        const body = c.body.replace('agent-hub:schedule ', 'agent-hub:schedule-sent ').replace(/^⏰[^\n]*/m, `⏰ Đã gửi tự động lúc ${sentAt}`)
        await gh(env, `/repos/${repo}/issues/comments/${c.id}`, { method: 'PATCH', body: JSON.stringify({ body }) })
        try {
          await gh(env, `/repos/${repo}/issues/${issue.number}/comments`, {
            method: 'POST', body: JSON.stringify({ body: `${mention} ${s.text}` }),
          })
          log.push(`${repo}#${issue.number} sent to ${s.agent}`)
        } catch (e) {
          await gh(env, `/repos/${repo}/issues/comments/${c.id}`, { method: 'PATCH', body: JSON.stringify({ body: c.body }) }).catch(() => {})
          throw e
        }
      }
      if (!pending) {
        await gh(env, `/repos/${repo}/issues/${issue.number}/labels/scheduled`, { method: 'DELETE' }).catch(() => {})
        log.push(`${repo}#${issue.number} nothing pending, label removed`)
      }
    }
  }
  return log
}
