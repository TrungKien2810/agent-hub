# DSH lên remote — ghi chú (2026-12-07)

Câu hỏi: bê **DSH hiện tại** lên "remote agent hub" được không, **không cần PC/laptop host 24/24**, chỉ dùng free tier.
Chưa chốt hướng, chưa đổi gì. Session sau đọc file này rồi quyết.

## Máy này đang có gì (đo lúc ghi chú)

- DSH CLI `0.2.2-rc.5`, `DSH_HOME=C:\Users\tinyg\.dsh`, profile đang chạy `dsh-tui`.
- Profile `dsh-tui`: `@deepseek-ai/dsh-base` + `@deepseek-harness-tui/dsh-tui@0.20.2` + `@local/governance-dsh`
  (= `link:D:/Edu/Project/OptimizedTokenProject/dsh-bundle`), route `opencode-go` / `deepseek-v4.1-flash`,
  key ở `~/.dsh/.credentials.yaml` (ref `OPENCODE_GO_API_KEY`).
- Profile có sẵn trong `~/.dsh/profiles`: `desktop`, `dsh-tui`, `web`. Node 24.22.1, pnpm 12.25.1.
- Docs đã đọc: `<DSH_INSTALL_DIR>/docs/user/guide/public-deployments.md`, `network-proxy.md`,
  `python-sdk.md`; CLI help `dsh`, `dsh --profile web --help`.

## Kết luận khả thi

Repo này (agent-hub) là static GitHub Pages + chat qua GitHub Issues/Actions — **không tự chạy được DSH**.
Muốn "DSH trên remote" thì phải có một nơi chạy process DSH; dưới đây là các nơi free mà không cần máy nhà bật 24/24.

### A. GitHub Actions + `dsh headless` (ít ops nhất, giữ nguyên UI điện thoại)

- Package `@deepseek-ai/dsh-headless` đã có trong bản cài; CLI có `dsh headless "<task>"` (chạy 1 việc, in kết quả, thoát).
- Dùng đúng kiến trúc hiện tại: chat = issue → workflow trả lời, không cần host riêng.
- Giới hạn thật: private repo 2000 phút/tháng (mỗi tin tốn ~1–3 phút queue + install + chạy); job tối đa 6h;
  prompt/context phải gửi lại mỗi lần (không giữ session như `dsh web`).
- Cần trên runner: `DEEPSEEK_API_KEY` (+ `DEEPSEEK_BASE_URL` nếu endpoint riêng). **Chưa xác minh** là key
  `OPENCODE_GO_API_KEY` (subscription) dùng được từ CI — có thể gắn thiết bị/tài khoản.

### B. VM free 24/7 + `dsh web` (nhanh, giữ session, không tốn phút)

- Oracle Cloud **Always Free** ARM A1 (hoặc tương đương) chạy `dsh --profile web` thường trực.
- `--host` chỉ nhận **một IP cụ thể của card mạng local, từ chối wildcard** → bind IP Tailscale, mở từ điện thoại
  trong tailnet; hoặc Cloudflare Tunnel/reverse proxy.
- Reverse proxy phải: giữ nguyên `Host`, strip mount prefix, forward WebSocket `Upgrade`, cookie `Secure` +
  rewrite `Path`, redirect `/ui` → `/ui/`. Authority trình duyệt dùng phải khai báo `--trusted-host`
  (`--public-url` chỉ là quảng cáo, không mở quyền — sai là 403 mọi API).
- TLS: `--tls-cert/--tls-key` trên listener, hoặc terminate ở proxy (Tailscale Serve cũng được).
- URL in ra chứa **launch token** = credential → chỉ chia sẻ với người dùng dự định; giới hạn port cho proxy.
- Rủi ro: săn instance free ARM hay hết slot; phải tự quản Linux/update.

### Không nên chọn

- **Cloudflare Workers**: DSH cần process Node sống lâu + filesystem + subprocess (bash tool) → không chạy được.
- **Render/Koyeb free**: service free sleep sau ~15 phút, cold start mất session; không hợp chat.
- **Viết bridge để agent-hub gọi DSH**: DSH không có REST API ổn định cho app ngoài (web UI bị fence bằng launch
  token + cookie; đường chính thức là Python SDK). Đắt hơn 2 hướng trên, chỉ làm nếu thật cần giữ UI này.

## Bê profile `dsh-tui` sang máy khác — 4 vướng

1. `link:D:/Edu/Project/OptimizedTokenProject/dsh-bundle` là đường dẫn Windows → phải publish hoặc copy rồi link lại.
2. **Không copy `node_modules`** (sharp 0.35.5, ws… binary native build theo Windows) → `pnpm install` lại trên máy đích.
3. Credential `~/.dsh/.credentials.yaml` + `.env` chuyển tay, không commit.
4. `dsh-tui` là TUI cần terminal thật → remote phải SSH + tmux; muốn dùng từ điện thoại thì phải là `dsh web`.

## Việc kế tiếp khi có quyết định

1. Nếu chọn A: thử trên một workflow nháp `npx -y @deepseek-ai/dsh headless "say ok"` với `DEEPSEEK_API_KEY`
   (đo thời gian + số phút), rồi mới thay `codex-chat.yml`/`agent.yml`.
2. Nếu chọn B: tạo VM, cài Node 22.19+/24 + pnpm, `dsh --profile web`, dựng Tailscale/proxy, thử mở `/ui/` từ điện thoại.
3. Cả hai: chốt xem dùng key gì (DeepSeek API key riêng hay subscription hiện tại) — đây là điểm chưa xác minh lớn nhất.

## Chốt 2026-12-11: hướng A, đã làm workflow

- Đã thử `dsh --profile headless --patch <overlay>` với `OPENCODE_GO_API_KEY` (key subscription đang dùng):
  trả lời `ok`, exit 0. Key DeepSeek official trong credential store trả 401 (hết hạn) → CI dùng OpenCode Go.
- Phía Sect-Master: `.github/workflows/dsh-chat.yml` + `.agent/dsh-chat.sh` + `.agent/dsh-chat.md` +
  `.agent/dsh-ci.patch.yml` (route `opencode-go` / `deepseek-v4.1-flash`).
- Phía agent-hub: switch thứ ba **DSH** (tin nhắn `@dsh`), tắt chạy đêm cho DSH, link log trỏ workflow `dsh-chat`.
- Cần làm tay: đặt secret `OPENCODE_GO_API_KEY` trong Sect-Master, push/merge 4 file mới, rồi thử một tin
  `@dsh` nhỏ. Chưa chạy thật trên runner (IP GitHub của key subscription, Codex lane lồng trong DSH;
  DSH chạy `danger-full-access` vì lane cần `~/.codex`, step không có token repo).

## Kết quả chạy thật 11.12

- Secret đã đặt; 4 file đã push lên `master` (commit `9b0bbabb`, `33101480`), UI agent-hub đã push + Pages
  phục vụ switch DSH.
- Smoke test issue #56: chat mới (`issues.opened`) → `DSH OK`; comment (`issue_comment`) → `DSH OK 2`.
  Mỗi lượt ~4 phút, job xanh, key OpenCode Go gọi từ runner được. Chưa thử lượt sửa file / lane asset.
- Phải hợp nhất `master` vào `agent-review` một lần (xung đột `Docs/project-state/HANDOFF.md`; giữ bản
  snapshot trên master) trước khi workflow sync chạy được.
- Cache BuildBuild bị từ chối ghi (`token has no writable scopes`) dù job có `actions: write`; repo để
  workflow permissions = read, nên mỗi lượt clone lại (vẫn trong ~4 phút).

