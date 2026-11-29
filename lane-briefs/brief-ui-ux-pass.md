# Brief: UI/UX + responsive pass cho agent-hub (trang điện thoại)

## Việc cần làm (một câu)
Nâng chất lượng giao diện và trải nghiệm của `index.html` + `app.js` (chỉ phần markup, CSS, và DOM
render), **responsive tốt từ 320px đến desktop**, theo đúng bộ skill UI/UX của skill-craft —
không đổi hành vi logic, auth, route hay dữ liệu.

## Đọc trước, đúng thứ tự (bắt buộc — đây là "luật" của bạn)
Thư mục skill: `D:/Edu/Project/skill-craft/skills/`

1. `ui-pipeline/SKILL.md` + `ui-pipeline/references/triage.md` — viết lại 6 dòng intent.
2. `ui-design-direction/SKILL.md` + `references/anti-ai-tells.md`, `space-layout.md`,
   `type-system.md`, `color-system.md`, `motion-interaction.md`.
3. `design-tokens/SKILL.md` + `references/structure.md`, `dials.md` — giữ token đang đúng, chỉ
   chỉnh/bổ sung token thiếu (ví dụ radius, type scale, elevation, z-index), không bê nguyên
   starter tokens.
4. `frontend-engineering/SKILL.md` + `references/accessibility-checklist.md`,
   `performance-checklist.md`.
5. `ui-motion/SKILL.md` — chỉ để biết **không** thêm gì; tier 1 thì motion tối đa là phản hồi
   trạng thái (press, focus, loading) ≤ 150ms và tắt dưới `prefers-reduced-motion`.
6. `mobile-app-ui/SKILL.md` — lấy phần áp dụng được cho web trên điện thoại: safe area, vùng ngón
   cái, bàn phím ảo, list. Bỏ phần native.
7. `acceptance-walkthrough/SKILL.md` — cuối cùng, đóng vai người dùng thật (xem "Persona") đi qua
   app ở fixture, ghi phát hiện bug / confusing / missing / wrong default, sửa cái nằm trong phạm vi.

## Bối cảnh dự án (bạn không có context nào khác — đọc kỹ)
Đọc `README.md` ở root. Mục **"## UI (2026-11-29)"** là quyết định thiết kế đã chốt:
**tier 1, utility** — một chủ duy nhất, trên điện thoại, mỗi lần dùng ngắn; việc chính = giao việc
cho agent và review kết quả; mỗi lần gửi là một lần agent chạy tốn tiền. Không hero, không motion
trang trí, system font, màu chỉ dùng cho trạng thái. Quyết định kiềm chế: mỗi chat nói rõ đang
tới lượt ai, và nhánh agent nhắc tới thành nút một chạm "Review <branch>".

→ **Giữ tier 1. Nâng craft trong tier 1**, không biến nó thành landing page. "Đẹp hơn" ở đây nghĩa
là: nhịp spacing/typography chặt, trạng thái rõ, đọc nhanh, bấm chắc tay, không chỗ nào vỡ.

Persona cho walkthrough: chủ dự án game, đang ôn thi, mở app trên điện thoại Android ~360–400px
lúc rảnh 2 phút, một tay, muốn biết "agent làm xong chưa", giao thêm một việc, và xem nhanh
review.html của nhánh agent vừa đẩy. Đôi khi mở trên laptop 1280–1920px.

## Ứng viên cải thiện (bạn tự đánh giá theo skill, không bắt buộc làm hết, không giới hạn ở đây)
- Màn rộng (≥ 768px): hiện mọi thứ kéo giãn full width. Cần cột nội dung có max-width hợp lý cho
  list/thread/new (header, compose, tabs bám theo), riêng Review giữ iframe rộng.
- Icon đang là ký tự unicode (`‹ ↻ ⤢ ×`) — cân nhắc inline SVG nhỏ, nét đều, kích thước nhất quán.
- Trạng thái loading/empty/error: hiện là chữ "Đang tải…" trơn; banner lỗi. Làm rõ và nhất quán
  (skeleton nhẹ cho list là được nếu đúng tier 1), không spinner nhảy layout.
- Chat list: phân cấp title / status / thời gian / preview, chấm unread, vùng bấm, trạng thái
  `:active`/`:hover` (hover chỉ khi `(hover:hover)`).
- Thread: bong bóng, dòng "who · time", link bar "Review <branch>", hint cảnh báo, compose
  (textarea autogrow + nút Gửi — cân nhắc disable khi rỗng, đặt ở vùng ngón cái), khi bàn phím ảo
  mở (`interactive-widget=resizes-content` đã khai) compose không bị che.
- New chat: hướng dẫn ngắn hơn/đọc được hơn, nút gửi luôn với tới khi bàn phím mở.
- Review: select nhánh tên dài không tràn, meta commit, nút reload/mở toàn màn hình.
- Tabs dưới: có active state rõ hơn (icon + label nếu hợp), safe-area đáy.
- Landscape điện thoại (740x360): header + tabs + compose không được ăn hết chiều cao.
- Dark mode: kiểm tra contrast từng token (muted, tag màu, hint, banner).

## Luật cứng (vi phạm = FAIL)
- Giữ nguyên **mọi `id`** element và mọi hash route (`#/`, `#/c/<n>`, `#/new`, `#/review[/<branch>]`).
- KHÔNG đụng logic: `idb`, `loadAuth`, `saveAuth`, `exchange`, `token`, `gh`, `gql`, `signedOut`,
  `initAuth`, login button handler, `chatStatus`, `findLinks`, `updateHint` (logic), `route`,
  `poll`, `loadRefs`, đoạn boot, và mọi chuỗi GraphQL. Chỉ được sửa phần dựng DOM trong
  `renderList`, `bubble`, `renderLinks`, `renderThread` (phần DOM), `show`, và thêm handler UI
  thuần (ví dụ bật/tắt disable nút Gửi). Text tiếng Việt giữ nguyên nghĩa; được sửa câu chữ cho
  gọn nếu rõ hơn.
- `body_html` từ GitHub vẫn render qua innerHTML như cũ (đã sanitize); text người dùng vẫn qua
  `textContent`.
- Không thêm file JS/CSS mới ngoài allowlist; CSS ở trong `<style>` của `index.html` như hiện tại.
- `dev/fixture.js` được phép bổ sung dữ liệu giả (ví dụ tên nhánh rất dài, chat nhiều tin, chat
  rỗng) để kiểm layout — không đổi hình dạng API nó trả.
- Nền tảng tối thiểu ở mọi màn: WCAG AA, target ≥ 44px, focus ring thấy được, `color-scheme`
  khai báo, không cuộn ngang, tôn trọng `prefers-reduced-motion`.

## Đầu ra
Sửa trực tiếp `index.html`, `app.js`, (tuỳ) `dev/**`. Ảnh kiểm tra để trong run dir. Báo cáo đúng
khuôn trong contract.
