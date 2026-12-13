# agent-hub

Phone page for the game agent pipeline: **chat** with the agent (each chat = an issue labelled
`agent-chat` in the game repo; the game's `.github/workflows/agent.yml` answers) and **review** each
game's `review.html` from any branch. Static site (GitHub Pages); all game data is fetched at runtime
with your own GitHub token, so this public repo holds no game content.

- `index.html` + `app.js` — UI, login, chat, branch picker.
- `sw.js` — service worker: `view/<owner>/<repo>/<sha>/<path>` → GitHub contents API with your token,
  so `review.html` and every relative image/script it loads work for a private repo. Cached per commit.
- `worker/` — Cloudflare Worker that swaps the login code for a token (holds `client_secret`).
- `config.js` — public values + the list of game repos.

## Handoff — setup status (2026-11-29)

- ✅ 1 Repo created (public). ✅ 2 Pages live at `https://trungkien2810.github.io/agent-hub/`
  (serves branch `claude/cool-mendel-2l3oxs`; verified HTTP 200). ✅ 3 GitHub App created + installed
  on Sect-Master (user). ✅ 4 Worker `https://agent-hub-auth.kientrung281005.workers.dev` deployed (2026-11-29),
  secrets `CLIENT_ID` + `CLIENT_SECRET` set (verified by `wrangler secret list`). GitHub App redirect URI set.
- ✅ 5 `config.js` filled. NEXT: user logs in on the phone and opens Review.
- Then: (a) check a Git LFS image renders through `sw.js` (unverified); (b) Sect-Master needs secrets
  `CLAUDE_CODE_OAUTH_TOKEN` + `CODEX_AUTH_JSON` before chat gets replies; first test = one small asset issue.
- Open: Pages serves the dev branch, not `main` — merge via PR when the user wants.
- Plan/decisions: OptimizedTokenProject `docs/project-state/IDEAS.md` §AB; game side: Sect-Master
  `Docs/project-state/HANDOFF.md`.

## UI (2026-11-29)

Intent (skill-craft `ui-pipeline`): **tier 1, utility** — one owner, on a phone, short visits;
job = hand work to the agent and review it; each send is a paid agent run. No hero, no motion,
system font, colour only for state. Restraint decision: every chat says whose turn it is, and a
branch the agent links to becomes a one-tap "Review <branch>" button.

- Routes live in the hash (`#/`, `#/c/<n>`, `#/new`, `#/review/<branch>`) so the phone's Back
  button works and the OAuth redirect stays `/agent-hub/`. The route survives login.
- Chat status comes only from who wrote last and when (no bot text is matched). claude-code-action
  posts one comment per run and edits it, so time and the unread dot follow the comment's
  `updatedAt`, and "Agent đã phản hồi" can still mean "working". Mine last → `Chờ agent`, then
  `Chưa thấy trả lời` + a link to the Actions runs after 70 min (workflow timeout 60). The
  "don't stack messages" hint shows for 70 min after any message of yours.
- Drafts are kept per chat; a failed send puts the text back.
- Dev: `python -m http.server` then open `http://127.0.0.1:<port>/?fixture#/` — fake data from
  `dev/fixture.js` (localhost only; real login cannot run locally).

Verified (fixture, Playwright 375px, light + dark): every view rendered and looked at; no
horizontal overflow; console clean; flows walked — open chat, send, back, new chat, branch
button → review, browser back, missing chat; axe 0 violations and focus ring on every view;
craft-probe `--touch` clean; ai-tells-scan 0 high. GraphQL queries run against the real repo
via `gh`.
Not verified: with the phone's GitHub App token (GraphQL should work for user tokens, not tried);
on a real phone keyboard / iOS safe areas; how claude-code-action's real comments look (status
and branch links are generic, untested on a real run); 200% zoom.

UI pass 2 (2026-11-29, agy lane `lane-briefs/brief-ui-ux-pass.md`, still tier 1): fuller tokens
(radius/type/state badges, AA in both themes), 680px column on screens >= 720px (Review stays full
width), inline SVG icons + tab icons, list skeleton, status badges, Send/Create disabled while empty
or in flight (one tap = one agent run), landscape (max-height 480px) compaction. Verified by fixture
Playwright at 320/375/768/1280 + 740x360, light + dark: no overflow, no target < 44px, flows walked.

## Night loop / chạy đêm (2026-12-01)

Tick "Chạy đêm" in a chat (or on a new chat) → the app adds the `night-loop` label, then sends.
Sect-Master's agent.yml then chains runs (≤ 50 min each) until Claude or Codex runs out of usage,
the queue `tempart/_night/issue-<N>.md` is empty, 10 runs are done, or you press **Dừng** (removes
the label; the run in progress still finishes). The workflow removes the label and posts why it
stopped. Rules: Sect-Master `.agent/night-loop.md`, chain logic `.agent/night-chain.sh`.

- Each next run is started by a comment `@claude tiếp tục chạy đêm (lượt K/10)` posted **as you**
  through `SECRETS_PAT` (comments by the job token never trigger workflows), so it shows as "Bạn".
  `SECRETS_PAT` needs **Issues: Read and write** on Sect-Master besides Secrets.
- Cost: Sect-Master is private; a full night ≈ 10 × ≤ 50 min of Actions (free plan 2000 min/month).
- Avoid chatting on another issue during the night: two runs refreshing the Codex login at once can
  break it.
- **Dừng** removes the label. The run in progress finishes its hop, then posts "Đã dừng chạy đêm theo
  yêu cầu" and does not chain. A hop already queued checks the label again when it starts
  (`.agent/night-gate.sh`), skips Claude and posts "bỏ qua lượt K". Closing the chat also stops it.

### Sự cố 12.12 — đêm dừng sau 2/12 lượt (đã sửa)

Hop ~01:00 (issue #58, Codex lượt 2/12, run `48842914831`) **không crash**: exit 0, commit + merge đủ,
nhưng ghi `.night-status = done` chỉ vì hàng đợi hết dòng `- [ ]` — trong khi còn **4 mục `[!]`**
(`trannhac`, `loidonvet`, `khoiloi` v2, `cuucung` v2) và chỉ tiêu 10 skill chưa đạt. Chain đọc `done`
→ bỏ nhãn, đóng đêm lúc 01:06 sau 2/12 lượt. Nguyên nhân: `done` định nghĩa bằng "hết `[ ]`", body
issue lại ghi *"chạy tới khi hết hàng đợi"*, và ngoại lệ refill chỉ bật khi body có chuỗi
`VÒNG LẶP NGHIÊN CỨU`.

Đã sửa (`Sect-Master 05b8edd4`, 12.12):

- `.agent/night-loop.md`: `[!]` là **việc còn lại** — mở lại `[ ]` bằng hướng khác; sau 2 hướng vẫn
  hỏng thì đưa vào `## Cần bạn quyết` + `blocked`. `done` chỉ khi hết cả `[ ]` **và** `[!]`. Mỗi lượt
  ghi dòng máy đọc `<!-- night: target=T done=D failed=N open=M -->` ở đầu hàng đợi.
- `.agent/night-chain.sh`: `status=done` mà còn việc thì không dừng, chain lượt kế (*"còn N mục chưa
  xong..."*); hết lượt thì dừng với lý do thật. Dòng `- [ ]` trong file **luôn được đếm trực tiếp**
  (không phụ thuộc agent nhớ marker); phần `[!]` chỉ đếm được khi có dòng `<!-- night: ... -->` —
  thiếu thì giữ hành vi cũ.
- Đêm sau: body issue nên ghi "chạy tới khi **đủ chỉ tiêu**", và mỗi skill là một mục `- [ ]` trong
  hàng đợi (đừng chỉ liệt kê `fx:`).

Còn lại từ đêm 12.12: hàng đợi #58 còn 3 mục `[ ]` (`trannhac` v3, `khoiloi` v4, `cuucung` v3);
nhãn `night-loop` đã bị gỡ nên phải gắn lại mới chạy tiếp.

### Việc còn lại — chạy đêm (ghi 2026-12-01, bạn làm sau)
1. [x] **Merge Sect-Master PR #6** (`night-loop` → `master`): merged 2026-12-01. Before this
   the toggle ran only 1 hop, because issue workflows always run from `master`.
2. [x] (done 2026-12-01) **Give `SECRETS_PAT` Issues permission:** GitHub → Settings → Developer settings → Personal
   access tokens → Fine-grained tokens → the token saved as `SECRETS_PAT` → Edit → Repository
   permissions → **Issues: Read and write** → Save. If GitHub gives you a new token value, set it
   again: `gh secret set SECRETS_PAT -R TrungKien2810/Sect-Master`.
3. [ ] **Cheap test night:** new chat, tick Chạy đêm, send "2 icon 32px, mỗi lượt chỉ làm 1 icon".
   Expected:
   - hop 2 starts by itself (a "Bạn" comment saying "tiếp tục chạy đêm (lượt 2/10)", and the run is
     not skipped);
   - it ends with "hết việc trong hàng đợi", the label is gone, and
     `tempart/_night/issue-<N>.md` is on `agent-review`.
4. [ ] **Test Dừng on a real run:** start a night, press Dừng while hop 1 is running → after hop 1
   you get "Đã dừng chạy đêm theo yêu cầu", no hop 2. Then press Dừng while hop 2 is queued →
   "bỏ qua lượt 2" and no agent run.
5. [ ] Not yet verified on the runner: when a hop is killed at 50 min, the merge step falls back to the
   newest `claude/issue-N-*` branch so the work still lands in `agent-review`. Check it the first time
   a hop runs into the timeout (Actions log of "Merge this run into agent-review").
6. [ ] Check Actions minutes before each night: GitHub → Settings → Billing → Usage. My `gh` token
   lacks the `user` scope, so I cannot read it.
7. [ ] Optional: delete the worktree `D:/Edu/GameDev/sm-night` after the merge:
   `git -C D:/Edu/GameDev/Sect-Master worktree remove ../sm-night`.

## Chat thẳng với Codex (2026-12-02)

For when Claude is out of usage. The switch **Gửi cho Claude | Codex** (above the message box and on
New chat) is one global choice, kept in localStorage. In Codex mode a message is sent as `@codex ...`
(any `@claude` in it is removed, so agent.yml does not also run) and Sect-Master's
`.github/workflows/codex-chat.yml` answers it: `codex exec` on `agent-review` with the whole chat as
the prompt (`.agent/codex-chat.md` + `.agent/codex-chat.sh`), commits only the files Codex touched,
merges them into `agent-review`, edits its "Codex đang chạy…" comment into the reply, and saves the
refreshed Codex login. Night loop stays Claude-only (its chain posts `@claude`), so the toggle is
hidden in Codex mode. When the last agent message in a chat says Claude hit its usage limit, the
chat shows "Claude đang hết usage · Chuyển sang Codex".

Not yet verified on a real runner: the first `@codex` run (also the first time `codex exec` runs with
`-s workspace-write` on ubuntu-latest). Test: a new chat in Codex mode with a tiny doc ask; expect a
"Codex:" reply, a commit on `agent-review`, and "codex login refreshed/unchanged" in the log.
If the sandbox fails there, the fallback is `--dangerously-bypass-approvals-and-sandbox` in
`codex-chat.sh run` (the Codex step has no tokens in env or in `.git/config`).

## Setup (once)

1. **Pages**: repo Settings → Pages → Deploy from branch `main`, folder `/`.
   URL: `https://trungkien2810.github.io/agent-hub/`.
2. **GitHub App**: Settings → Developer settings → GitHub Apps → New.
   - Homepage + Callback URL: `https://trungkien2810.github.io/agent-hub/`
   - Keep "Expire user authorization tokens" on. Webhook: untick Active.
   - Repository permissions: Contents **Read**, Issues **Read and write** (Metadata Read is automatic).
   - Install only on your account, then **Install App** → select the game repos only.
   - Copy the Client ID; generate a client secret.
3. **Worker** (free Cloudflare account):
   ```sh
   cd worker
   npx wrangler deploy
   npx wrangler secret put CLIENT_ID
   npx wrangler secret put CLIENT_SECRET
   ```
4. Put the Client ID and Worker URL into `config.js`, push.

## Add a game

The game repo needs the agent workflow (see Sect-Master `.github/workflows/agent.yml` + `.agent/`),
the GitHub App installed on it, then one line in `config.js` → `games`.

## Known limits

- Files in Git LFS: the service worker redirects to GitHub's `download_url`; not yet verified that a
  private-repo LFS image loads this way.
- Token lives in the phone browser (IndexedDB), expires after 8h and is refreshed via the Worker;
  a failed refresh drops back to the login screen.
- First open of a big `review.html` fetches every file once (~700 API calls for Sect-Master; limit
  5,000/h); later opens of the same commit come from the cache.

## Hẹn giờ gửi (2026-12-02)

Gửi một tin nhắn vào giờ đặt trước (vd. khi Claude/Codex reset quota), không cần laptop. Chạy ở
Sect-Master: `.github/workflows/scheduled-send.yml` (cron 10 phút, chỉ bật khi có chat mang nhãn
`scheduled`, gửi xong tự tắt; `scheduled-arm.yml` bật lại) + `.agent/scheduled-send.sh`. Tin được đăng
dưới tên bạn qua `SECRETS_PAT` nên kích hoạt agent như bình thường. GitHub cron có thể trễ 5–20 phút.

Cách hẹn (tạm thời chưa có nút trong app): trên chat, đăng comment rồi gắn nhãn `scheduled`:

    <!-- agent-hub:schedule {"at":"2026-12-03T01:20:00+07:00","agent":"claude"} -->
    ⏰ Hẹn gửi cho Claude lúc 01:20
    nội dung tin nhắn (không cần @claude)

`agent` = `claude` | `codex`; thêm `"test":true` để thử (đăng không mention, không chạy agent).
`worker/schedule.js` là bản dự phòng cùng định dạng trên Cloudflare cron — đang tắt (chưa có secret
`GH_TOKEN`); đừng bật song song với workflow kẻo gửi hai lần.

## DSH trên remote (2026-12-07)

Đã khảo sát: bê DSH hiện tại lên remote, không cần PC/laptop host 24/24, free tier. **Chưa chốt hướng, chưa đổi gì.**
Đọc `notes/dsh-remote-2026-12-07.md`: hai hướng còn lại là (A) giữ Actions, chạy `dsh headless` trên runner, hoặc
(B) VM free 24/7 + `dsh --profile web` sau Tailscale/proxy; kèm giới hạn, 4 chỗ vướng khi bê profile `dsh-tui`, việc kế tiếp.

### Đã nối workflow — chọn hướng A (2026-12-11)

Đã xác nhận `dsh --profile headless` chạy được với key OpenCode Go ngay trên máy này (trả lời `ok`, exit 0).
Trên điện thoại: switch **DSH** trong chat hoặc New chat → tin nhắn thành `@dsh …` → Sect-Master
`.github/workflows/dsh-chat.yml` trả lời, giống cách Claude/Codex đang chạy.

- **Secret cần có** trong Sect-Master: `OPENCODE_GO_API_KEY` (đúng key subscription của profile `dsh-tui`):
  `gh secret set OPENCODE_GO_API_KEY -R TrungKien2810/Sect-Master`.
- Workflow đọc cả chat (`.agent/dsh-chat.md` + `.agent/orchestrator-prompt.md`), chạy
  `dsh --profile headless --patch .agent/dsh-ci.patch.yml` (route `opencode-go` / `deepseek-v4.1-flash`),
  commit các file DSH sửa, merge vào `agent-review`, rồi sửa comment "DSH đang chạy…" thành câu trả lời.
- Làm giống các phiên gần đây trong Sect-Master: cùng nhánh `agent-review`, đọc `CLAUDE.md` +
  `.claude/rules/*`, có reference `.refs/BuildBuild`, Python pixel pipeline và Codex lane
  (`run.sh` + `CODEX_AUTH_JSON`) cho job asset; review page vẫn bắt buộc với job asset.
- Khác Claude: một lượt mỗi tin (không giữ session), không chạy đêm, timeout 45 phút, không có Unity
  trên runner. Đang dùng chung concurrency group nên tin DSH xếp sau lượt Claude/Codex đang chạy.
- **Đã chạy thật trên runner (11.12):** issue #56 (chat mới) và một comment trên issue đó đều được DSH
  trả lời (`DSH OK`, `DSH OK 2`), mỗi lượt ~4 phút; key OpenCode Go dùng từ IP GitHub được. Chưa thử
  lượt có sửa file và job asset chạy lane thật. BuildBuild cache bị runner từ chối ghi (repo để
  workflow permissions = read) nên mỗi lượt clone lại reference, không ảnh hưởng kết quả.

## Chọn model cho DSH / Codex (2026-12-13)

If the agent switch says DSH or Codex, a **model picker** appears under it (chat view and New chat).
The choice is per agent, kept in localStorage, and travels with the message as an invisible directive:

    <!-- agent-hub:model {"agent":"dsh","model":"deepseek-v4-pro"} -->
    @dsh vẽ icon khiên 32px

- **One source of truth:** `<game repo>/.agent/models.json` (fetched from the `agent-review` branch with
  your token, cached 1 h; `config.js` has a two-model fallback for an old repo or no network). Adding a
  model is one line in that file — the phone and the runner read the same table, so the UI cannot offer
  an id the workflow rejects. Sect-Master's table includes DSH (OpenCode Go) and Codex (ChatGPT) ids.
- **Runner side:** `.agent/model-pick.mjs` (shared by `dsh-chat.sh` and `codex-chat.sh`) validates the
  directive against the table; DSH also against the OpenCode Go catalog that ships inside the installed
  DSH build. Unknown/typo/malformed → the agent's default, and the start comment + reply footer say so.
  The directive is stripped from the prompt before the model reads it.
- **DSH:** `dsh --profile headless --patch .agent/dsh-ci.patch.yml --patch <per-run model overlay>`; the
  workflow proves the overlay composes (`--dump-config`) before spending the 45-minute hop, else falls
  back to the default and notes it.
- **Codex:** `codex exec -m <id>`; `agent-review` replies carry the model in the footer. The **asset
  lane** keeps its own pinned model (`.agent/models.json` → `lane.codex.default`, written to
  `~/.codex/config.toml` by `.agent/run.sh`) so art QC stays comparable — the chat picker does not
  change the lane.
- **Night loop:** the chain comment (posted as you) carries the same directive, so hop 2..N keep the
  model hop 1 used.
- **Vision matters for asset jobs.** Models with `"vision": false` (V4 Pro, GLM-5.3) get a `· không ảnh`
  suffix and a warning under the picker; the runner tells DSH it cannot open the 1× frames, so it must
  hand the eye check to the laptop instead of claiming it. Verified 13.12: V4.1 Flash opened the smoke
  frames, measured them and **rejected** an asset that the text-only V4 Pro had passed on numeric gates
  alone (FX anchored at the torso instead of the head; 110 px ring vs the card's 44 px). The game repo
  also enforces its chain spec before any asset (`ink chain check`); a brief without `CHAIN:` is refused.

### Chạy ổn hơn (cùng đợt)

- DSH now runs on **Node 24** (`engines` requires >= 24.9; the old 22 setup only warned).
- **Asset toolchain preflight** (`.agent/agent-preflight.sh`) runs before the agent: codex version/login,
  lane doctor, ink type list, pixel deps, fxgate/vfxpx files, `review.html`. A FAIL posts one warning
  comment and the hop still runs; the reply no longer dies at minute 40 because a tool was missing.
- A failed DSH/Codex run now reports a **reason** (`timeout` / `limit` / `auth` / `model` / `error`)
  plus the last 30 log lines in a collapsed block, so the phone can see why without opening Actions.
- Pinned Codex CLI **0.177.4** (same as the laptop; the lane's model and reasoning effort are pinned
  too). The runner's `~/.codex/config.toml` also sets **`approval_policy = "never"`**: `codex exec` is
  non-interactive, and the default "ask" policy rejects every approval mid-task (seen in the 13.12
  run log). Preflight warns if it is missing.
- `.gitattributes` + `workflow-check.mjs` now fail a commit that ships CRLF shell scripts or a broken
  `.agent/models.json` — the 12.12 "run chết 0s" class of failure.

Verified on the runner (13.12): `@dsh` + `deepseek-v4-pro` → start comment "V4 Pro", log
`dsh model=deepseek-v4-pro (requested=deepseek-v4-pro)`, reply footer `deepseek-v4-pro`; `@codex` +
`gpt-6-luna` → `-m gpt-6-luna`, `approval: never`, exit 0, reply footer `gpt-6-luna` (and, before the
quota reset, a correct usage-limit reply with the model in the footer). Preflight on both:
0 FAIL / 1 WARN (agy not installed), lane model `gpt-6.3-astra`. Fixture Playwright at 320/375 px: the
table loads from `models.json`, the choice persists per agent, New chat/comment carry the directive +
one mention, a pasted directive is replaced by the picker, Claude never carries one, no horizontal
overflow, console clean. Not yet verified: a full asset lane run through DSH (the toolchain, codex
login/model/approval and the art gates it needs all passed preflight), and the models.json fetch with
the *phone's* GitHub App token (same contents API as Review, but not tried from the app).
