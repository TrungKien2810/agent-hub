// Cloudflare Worker: swaps a GitHub App OAuth code (or refresh token) for a user token, and (cron)
// sends scheduled chat messages - see schedule.js.
// Secrets (wrangler secret put): CLIENT_ID, CLIENT_SECRET, GH_TOKEN (user token: Issues RW on REPOS).
// Vars: ALLOWED_ORIGIN (https://<you>.github.io), REPOS (owner/repo,...).
import { runSchedules } from './schedule.js'

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runSchedules(env).then((log) => log.length && console.log(log.join('\n'))))
  },

  async fetch(req, env) {
    const cors = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    }
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (req.method !== 'POST' || new URL(req.url).pathname !== '/token') {
      return new Response('not found', { status: 404, headers: cors })
    }
    const { code, refresh_token } = await req.json()
    const body = { client_id: env.CLIENT_ID, client_secret: env.CLIENT_SECRET }
    if (code) body.code = code
    else if (refresh_token) Object.assign(body, { refresh_token, grant_type: 'refresh_token' })
    else return new Response('{"error":"code or refresh_token required"}', { status: 400, headers: cors })
    const r = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return new Response(await r.text(), {
      status: r.status,
      headers: { ...cors, 'Content-Type': 'application/json' },
    })
  },
}
