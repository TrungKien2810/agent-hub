// Same scheduler as the Worker cron, run from the laptop (Windows Task Scheduler) with the local `gh`
// login - for when the Worker has no GH_TOKEN secret yet, or as a backup. Safe to run alongside the
// cron: a schedule comment is marked "sent" before the message is posted, so it never goes out twice
// unless both run in the same second.
//   node worker/run-schedules-local.mjs
import { execFileSync } from 'node:child_process'
import { runSchedules } from './schedule.js'

const env = {
  GH_TOKEN: execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim(),
  REPOS: process.env.REPOS || 'TrungKien2810/Sect-Master',
  TZ: 'Asia/Ho_Chi_Minh',
}
const log = await runSchedules(env)
console.log(new Date().toISOString(), log.join('\n') || 'nothing due')
