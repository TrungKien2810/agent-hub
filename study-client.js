(() => {
  const hub = new URL('https://trungkien2810.github.io/agent-hub/')
  const relay = new URL('study.html', hub)

  function askViaWindow(payload) {
    const popup = window.open(relay.href, '_blank', 'popup,width=590,height=640')
    if (!popup) return Promise.reject(new Error('Hãy cho phép mở cửa sổ Agent Hub rồi gửi lại.'))
    return new Promise((resolve, reject) => {
      const channel = new MessageChannel()
      const cleanup = () => {
        clearInterval(closed)
        clearTimeout(timeout)
        window.removeEventListener('message', ready)
        channel.port1.close()
      }
      const ready = event => {
        if (event.origin !== hub.origin || event.source !== popup || event.data !== 'pmg-study-ready') return
        window.removeEventListener('message', ready)
        popup.postMessage({ type: 'pmg-study-request', payload }, hub.origin, [channel.port2])
      }
      window.addEventListener('message', ready)
      channel.port1.onmessage = ({ data }) => {
        cleanup()
        if (typeof data?.answer === 'string') { popup.close(); resolve(data.answer) }
        else reject(new Error(data?.error || 'Agent Hub chưa trả lời.'))
      }
      const closed = setInterval(() => {
        if (!popup.closed) return
        cleanup()
        reject(new Error('Cửa sổ Agent Hub đã đóng trước khi nhận được câu trả lời.'))
      }, 750)
      const timeout = setTimeout(() => {
        cleanup()
        reject(new Error('Đã hết thời gian chờ Agent Hub.'))
      }, 12 * 60000)
    })
  }

  window.PMGRemoteCodex = {
    ask(payload) {
      if (location.origin !== hub.origin) return askViaWindow(payload)
      return import(new URL('study-api.js', hub).href).then(async ({ studyAuth, sendStudy }) => {
        const auth = await studyAuth()
        if (!auth) throw new Error('Mở Agent Hub và đăng nhập bằng tài khoản chủ repo, rồi gửi lại.')
        return sendStudy(payload, auth)
      })
    },
  }
})()

