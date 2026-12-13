// Localhost-only fake GitHub for layout checks: open /?fixture#/ on a local server.
// Real login cannot run locally (OAuth redirect and Worker origin are fixed to github.io).
const me = 'TrungKien2810'
const bot = 'claude[bot]'
const t = (min) => new Date(Date.now() - min * 60000).toISOString()
const long = 'Làm bộ sprite idle 8 frame cho nhân vật nữ, 64x64, nền trong, cùng palette với body-female.png; thêm một bản nhìn nghiêng nếu kịp. '.repeat(3)
const issues = [
  { number: 14, title: 'Sprite idle cho nhân vật nữ — 8 frame, 64x64, cùng palette với body-female', state: 'OPEN', createdAt: t(30), author: { login: me }, bodyText: '@claude ' + long,
    comments: { nodes: [{ author: { login: bot }, createdAt: t(25), updatedAt: t(5), bodyText: 'Xong 8 frame, QC 8/8 pass. Nhánh claude/issue-14-idle.' }] } },
  { number: 13, title: 'Sửa lỗi chính tả trong HANDOFF', state: 'OPEN', labels: { nodes: [{ name: 'night-loop' }] }, createdAt: t(20), author: { login: me }, bodyText: '@claude sửa chính tả', comments: { nodes: [] } },
  { number: 15, title: 'Icon khiên', state: 'OPEN', createdAt: t(90), author: { login: me }, bodyText: '@claude icon khiên 32px',
    comments: { nodes: [{ author: { login: 'github-actions[bot]' }, createdAt: t(80), updatedAt: t(80), bodyText: '⚠️ Agent run failed before finishing. Claude out of usage? Switch to Codex in Agent Hub.' }] } },
  { number: 12, title: 'Icon kiếm', state: 'OPEN', createdAt: t(300), author: { login: me }, bodyText: '<!-- agent-hub:model {"agent":"dsh","model":"deepseek-v4-pro"} -->\n@dsh icon kiếm 32px', comments: { nodes: [] } },
  { number: 9, title: 'Thử pipeline', state: 'CLOSED', createdAt: t(3000), author: { login: me }, bodyText: '@claude hello',
    comments: { nodes: [{ author: { login: bot }, createdAt: t(2900), updatedAt: t(2890), bodyText: 'Chào, pipeline chạy ổn.' }] } },
]
const refs = [
  { name: 'claude/issue-14-idle', target: { oid: 'a'.repeat(40), committedDate: t(5), messageHeadline: 'feat: idle sprite 8 frames (lane QC 8/8)' } },
  { name: 'claude/feature/very-long-branch-name-for-mobile-select-overflow-check-2026', target: { oid: 'c'.repeat(40), committedDate: t(120), messageHeadline: 'fix(ui): clamp select width and meta truncation on 320px screens' } },
  { name: 'agent-review', target: { oid: 'c'.repeat(40), committedDate: t(4), messageHeadline: 'Merge claude/issue-14-idle into agent-review' } },
  { name: 'master', target: { oid: 'b'.repeat(40), committedDate: t(600), messageHeadline: 'feat(agent): scaffold phone-driven agent pipeline' } },
]
const html = (s) => `<p>${s}</p>`
const thread = {
  15: [{ id: 5, user: { login: 'claude[bot]' }, created_at: t(80), updated_at: t(80), body_html: html('Claude AI usage limit reached, resets 3am.') }],
  14: [
    // claude-code-action: one comment created when the run starts, edited until it finishes
    { id: 2, user: { login: bot }, created_at: t(25), updated_at: t(5), body_html: html('Xong 8 frame, QC 8/8 pass.') +
      '<p><a href="https://github.com/trungkien2810/Sect-Master/tree/claude/issue-14-idle">View branch</a> · <a href="https://github.com/trungkien2810/Sect-Master/compare/master...claude/issue-14-idle?quick_pull=1">Create PR ➔</a></p><pre>tempart/idle/frame_01.png … frame_08.png</pre>' },
    { id: 3, user: { login: me }, created_at: t(4), updated_at: t(4), body_html: html('Nhìn ổn rồi, kiểm tra giúp mình thêm frame nhìn nghiêng và nén lại thành spritesheet_idle_female_64x64_v2_final.png.') },
    { id: 4, user: { login: bot }, created_at: t(3), updated_at: t(1), body_html: html('Đã xuất thêm góc nghiêng 45° và đóng gói spritesheet_idle_female_64x64_v2_final.png (512×64).') },
  ],
}
export const auth = { login: me, access_token: 'fixture', expires_at: 0 }
const delay = (v) => new Promise((r) => setTimeout(() => r(structuredClone(v)), 250))

export async function gql(query) {
  if (query.includes('refs(')) return delay({ repository: { defaultBranchRef: { name: 'master' }, refs: { nodes: refs } } })
  return delay({ repository: { issues: { nodes: issues } } })
}

export async function gh(path, opts = {}) {
  let m
  // The live table normally comes from the game repo; keep the fixture's labels ASCII so btoa is safe.
  if (path.includes('/contents/.agent/models.json')) {
    const table = {
      agents: {
        dsh: { default: 'deepseek-v4.1-flash', models: [
          { id: 'deepseek-v4.1-flash', label: 'V4.1 Flash', note: 'Nhanh · default', vision: true },
          { id: 'deepseek-v4-pro', label: 'V4 Pro', note: 'Deeper reasoning · no images', vision: false },
          { id: 'kimi-k3.1-pro', label: 'Kimi K3.1 Pro', note: 'Long context', vision: true },
          { id: 'gemini-4-argon', label: 'Gemini 4 Argon', note: 'Google route', vision: true },
        ] },
        codex: { default: 'gpt-6.3-astra', models: [
          { id: 'gpt-6.3-astra', label: 'GPT-6.3 Astra', note: 'Strongest · default', vision: true },
          { id: 'gpt-6-luna', label: 'GPT-6 Luna', note: 'Lighter', vision: true },
        ] },
      },
    }
    return delay({ encoding: 'base64', content: btoa(JSON.stringify(table)) })
  }
  if ((m = path.match(/issues\/(\d+)\/comments/))) {
    const n = Number(m[1])
    if (opts.method === 'POST') { const body = JSON.parse(opts.body).body; globalThis.__fixtureLastBody = body; (thread[n] ??= []).push({ id: Date.now(), user: { login: me }, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), body_html: html(body) }); return delay({}) }
    return delay(thread[n] ?? [])
  }
  if ((m = path.match(/issues\/(\d+)$/))) {
    const it = issues.find((i) => i.number === Number(m[1]))
    if (!it) throw new Error('GitHub 404: Not Found')
    return delay({ title: it.title, state: it.state.toLowerCase(), updated_at: t(5), created_at: it.createdAt, user: it.author, body_html: html(it.bodyText), labels: it.labels?.nodes ?? [] })
  }
  if ((m = path.match(/issues\/(\d+)\/labels(?:\/(.+))?$/))) {
    const it = issues.find((i) => i.number === Number(m[1])); const names = (it.labels ??= { nodes: [] }).nodes
    if (opts.method === 'DELETE') it.labels.nodes = names.filter((l) => l.name !== m[2])
    else for (const name of JSON.parse(opts.body).labels) if (!names.some((l) => l.name === name)) names.push({ name })
    return delay(it.labels.nodes)
  }
  if (path.endsWith('/labels')) throw new Error('422')
  if (path.endsWith('/issues') && opts.method === 'POST') {
    const b = JSON.parse(opts.body); const n = 15 + issues.length
    globalThis.__fixtureLastIssue = b
    issues.unshift({ number: n, title: b.title, state: 'OPEN', createdAt: new Date().toISOString(), author: { login: me }, bodyText: b.body, labels: { nodes: (b.labels ?? []).map((name) => ({ name })) }, comments: { nodes: [] } })
    return delay({ number: n })
  }
  throw new Error(`fixture: no route for ${path}`)
}
