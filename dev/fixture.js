// Localhost-only fake GitHub for layout checks: open /?fixture#/ on a local server.
// Real login cannot run locally (OAuth redirect and Worker origin are fixed to github.io).
const me = 'TrungKien2810'
const bot = 'claude[bot]'
const t = (min) => new Date(Date.now() - min * 60000).toISOString()
const long = 'Làm bộ sprite idle 8 frame cho nhân vật nữ, 64x64, nền trong, cùng palette với body-female.png; thêm một bản nhìn nghiêng nếu kịp. '.repeat(3)
const issues = [
  { number: 14, title: 'Sprite idle cho nhân vật nữ — 8 frame, 64x64, cùng palette với body-female', state: 'OPEN', createdAt: t(30), author: { login: me }, bodyText: '@claude ' + long,
    comments: { totalCount: 2, nodes: [{ author: { login: bot }, createdAt: t(5), bodyText: 'Xong 8 frame, QC 8/8 pass. Nhánh claude/issue-14-idle.' }] } },
  { number: 13, title: 'Sửa lỗi chính tả trong HANDOFF', state: 'OPEN', createdAt: t(20), author: { login: me }, bodyText: '@claude sửa chính tả', comments: { totalCount: 0, nodes: [] } },
  { number: 12, title: 'Icon kiếm', state: 'OPEN', createdAt: t(300), author: { login: me }, bodyText: '@claude icon kiếm 32px', comments: { totalCount: 0, nodes: [] } },
  { number: 9, title: 'Thử pipeline', state: 'CLOSED', createdAt: t(3000), author: { login: me }, bodyText: '@claude hello',
    comments: { totalCount: 1, nodes: [{ author: { login: bot }, createdAt: t(2900), bodyText: 'Chào, pipeline chạy ổn.' }] } },
]
const refs = [
  { name: 'claude/issue-14-idle', target: { oid: 'a'.repeat(40), committedDate: t(5), messageHeadline: 'feat: idle sprite 8 frames (lane QC 8/8)' } },
  { name: 'master', target: { oid: 'b'.repeat(40), committedDate: t(600), messageHeadline: 'feat(agent): scaffold phone-driven agent pipeline' } },
]
const html = (s) => `<p>${s}</p>`
const thread = {
  14: [
    { id: 1, user: { login: bot }, created_at: t(25), updated_at: t(5), body_html: html('Đang làm: brief → lane codex → QC.') },
    { id: 2, user: { login: bot }, created_at: t(5), updated_at: t(5), body_html: html('Xong 8 frame, QC 8/8 pass.') +
      '<p><a href="https://github.com/trungkien2810/Sect-Master/tree/claude/issue-14-idle">View branch</a> · <a href="https://github.com/trungkien2810/Sect-Master/compare/master...claude/issue-14-idle?quick_pull=1">Create PR ➔</a></p><pre>tempart/idle/frame_01.png … frame_08.png</pre>' },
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
  if ((m = path.match(/issues\/(\d+)\/comments/))) {
    const n = Number(m[1])
    if (opts.method === 'POST') { (thread[n] ??= []).push({ id: Date.now(), user: { login: me }, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), body_html: html(JSON.parse(opts.body).body) }); return delay({}) }
    return delay(thread[n] ?? [])
  }
  if ((m = path.match(/issues\/(\d+)$/))) {
    const it = issues.find((i) => i.number === Number(m[1]))
    if (!it) throw new Error('GitHub 404: Not Found')
    return delay({ title: it.title, state: it.state.toLowerCase(), updated_at: t(5), created_at: it.createdAt, user: it.author, body_html: html(it.bodyText) })
  }
  if (path.endsWith('/labels')) throw new Error('422')
  if (path.endsWith('/issues') && opts.method === 'POST') {
    const b = JSON.parse(opts.body); const n = 15 + issues.length
    issues.unshift({ number: n, title: b.title, state: 'OPEN', createdAt: new Date().toISOString(), author: { login: me }, bodyText: b.body, comments: { totalCount: 0, nodes: [] } })
    return delay({ number: n })
  }
  throw new Error(`fixture: no route for ${path}`)
}
