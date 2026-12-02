import { loadAuth, saveAuth, exchange } from './github-auth.js'

const REPO = 'trungkien2810/Sect-Master'
const REQUEST = '<!-- pmg-codex-study:v1 -->\n'
const RESULT = '<!-- pmg-codex-result:v1 -->\n'
const MODELS = new Set(['gpt-6-luna', 'gpt-5.6-luna', 'gpt-6.2-sol', 'gpt-6.2-astra'])
const api = 'https://api.github.com'

export async function studyAuth() {
  let auth = await loadAuth()
  if (!auth?.access_token) return null
  if (auth.expires_at && Date.now() >= auth.expires_at) {
    try {
      const login = auth.login
      auth = await exchange({ refresh_token: auth.refresh_token })
      if (login) { auth.login = login; await saveAuth(auth) }
    } catch { return null }
  }
  if (auth.login?.toLowerCase() !== 'trungkien2810') return null
  return auth
}

export async function sendStudy(data, auth) {
  if (!data || !MODELS.has(data.model) || typeof data.prompt !== 'string' ||
      !data.prompt.trim() || typeof data.context !== 'string') {
    throw new Error('Câu hỏi hoặc model Codex không hợp lệ.')
  }
  // Escaping @ prevents mentions at the GitHub layer while preserving the original JSON data.
  const body = REQUEST + JSON.stringify({ model: data.model, prompt: data.prompt, context: data.context })
    .replaceAll('@', '\\u0040')
  if (new TextEncoder().encode(body).length > 60000) throw new Error('Câu hỏi và ngữ cảnh quá dài.')

  async function request(path, options = {}) {
    const r = await fetch(api + '/repos/' + REPO + '/issues' + path, {
      cache: 'no-store', ...options,
      headers: {
        Authorization: 'Bearer ' + auth.access_token,
        Accept: 'application/vnd.github+json',
        ...options.headers,
      },
      signal: AbortSignal.timeout(20000),
    })
    if (r.status === 401) throw new Error('Phiên Agent Hub đã hết hạn. Mở Agent Hub và đăng nhập lại.')
    if (r.status === 403 || r.status === 404) throw new Error('Tài khoản Agent Hub cần có quyền Issues trên Sect-Master.')
    if (!r.ok) throw new Error('GitHub trả lỗi ' + r.status + '.')
    return r.json()
  }

  const issue = await request('', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'PMG201c · Hỏi Codex', body }),
  })
  const deadline = Date.now() + 480000
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 5000))
    let comments
    try { comments = await request('/' + issue.number + '/comments?per_page=30') }
    catch (error) {
      if (error instanceof TypeError || error.name === 'TimeoutError') continue
      throw error
    }
    const reply = [...comments].reverse().find(c =>
      c.user?.login === 'github-actions[bot]' && c.body?.startsWith(RESULT))
    if (!reply) continue
    const result = JSON.parse(reply.body.slice(RESULT.length))
    if (typeof result.error === 'string') throw new Error(result.error + ' ' + issue.html_url)
    if (result.model !== data.model || typeof result.answer !== 'string' || !result.answer.trim()) {
      throw new Error('Agent Hub trả kết quả không hợp lệ. ' + issue.html_url)
    }
    return result.answer
  }
  throw new Error('Codex chưa trả lời. Bạn có thể kiểm tra yêu cầu tại ' + issue.html_url)
}
