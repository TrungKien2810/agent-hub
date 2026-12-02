import { studyAuth, sendStudy } from './study-api.js'

const $ = id => document.getElementById(id)
const status = $('status')
const opener = window.opener
if (opener) {
  window.addEventListener('message', receive)
  // The opener may be a file:// page. This announcement contains no request or credentials.
  opener.postMessage('pmg-study-ready', '*')
} else {
  status.textContent = 'Mở FE Quiz hoặc PE Web rồi bấm Hỏi Codex để gửi câu hỏi.'
}

function receive(event) {
  if (event.source !== opener || event.data?.type !== 'pmg-study-request' || !event.ports[0]) return
  window.removeEventListener('message', receive)
  const port = event.ports[0]
  const payload = event.data.payload
  if (!payload || typeof payload.prompt !== 'string' || typeof payload.context !== 'string') {
    port.postMessage({ error: 'Câu hỏi không hợp lệ.' })
    return
  }
  $('model').textContent = 'Model: ' + String(payload.model)
  $('question').textContent = payload.prompt
  $('context').textContent = payload.context
  $('request').hidden = false
  status.textContent = 'Xem lại câu hỏi rồi bấm Gửi cho Codex.'
  $('send').onclick = async () => {
    $('send').disabled = true
    let auth
    try { auth = await studyAuth() } catch {}
    if (!auth) {
      status.textContent = 'Đăng nhập Agent Hub bằng tài khoản chủ repo rồi bấm Gửi cho Codex.'
      $('send').disabled = false
      return
    }
    status.textContent = 'GitHub Actions đang xử lý câu hỏi…'
    try {
      const answer = await sendStudy(payload, auth)
      status.textContent = 'Đã trả lời.'
      port.postMessage({ answer })
    } catch (error) {
      status.textContent = error.message
      port.postMessage({ error: error.message })
    }
  }
}
