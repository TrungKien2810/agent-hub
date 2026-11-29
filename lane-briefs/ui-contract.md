## Ràng buộc bắt buộc (lane sửa UI web — đừng bỏ qua phần này)

Chỉ được tạo/sửa/xoá file khớp allowlist sau (tính từ project root {{ROOT}}):

{{ALLOWLIST}}

- KHÔNG chạy lệnh `git` nào làm đổi lịch sử hay working tree (commit, checkout, reset, clean,
  stash, restore, push). Người duyệt commit, không phải bạn. `git status` / `git diff` thì được.
- KHÔNG sửa file ngoài allowlist, kể cả `config.js`, `sw.js`, `worker/**`, `README.md`, `lane.json`,
  `lane-briefs/**`. Thấy cần sửa thì ghi vào NOTES.
- Thư mục `D:/Edu/Project/skill-craft` chỉ để **ĐỌC** (skill + script kiểm tra). Không ghi gì vào đó.
  Ảnh chụp màn hình / file tạm của bạn ghi vào `{{RUN_DIR}}` (không nằm trong repo được commit).
- Đây là chế độ **headless**: hook governance KHÔNG chạy — bạn phải TỰ giữ allowlist ở trên.
- Thiếu thông tin thì dừng và trả `RESULT: blocked` kèm câu hỏi cụ thể. Không đoán.
- Không thêm dependency, framework, build step, CDN, web font tải ngoài. Trang là HTML/CSS/JS tĩnh
  chạy thẳng trên GitHub Pages.

## Chuẩn kiểm tra (bắt buộc trước khi báo done)

1. Chạy server tĩnh ở project root: `python -m http.server 8765` (chạy nền), mở
   `http://127.0.0.1:8765/?fixture#/` — dữ liệu giả từ `dev/fixture.js`. Login thật KHÔNG chạy được
   ở local, đừng thử.
2. Playwright có sẵn trong `D:/Edu/Project/skill-craft/node_modules`. Script tham khảo:
   `D:/Edu/Project/skill-craft/scripts/responsive-shots.mjs`, `a11y-scan.mjs`, `ai-tells-scan.mjs`,
   `craft-probe.mjs` (đọc phần đầu file để biết cách gọi). Viết script riêng của bạn (nếu cần) vào
   `{{RUN_DIR}}`, chạy bằng `node` với `NODE_PATH=D:/Edu/Project/skill-craft/node_modules` hoặc import
   đường dẫn tuyệt đối.
3. Chụp và **mở ra nhìn** từng màn (`#/`, `#/c/14`, `#/c/9`, `#/new`, `#/review`) ở 320, 375, 768,
   1280 px, sáng và tối, cộng 1 shot landscape 740x360. Không được có cuộn ngang
   (`scrollWidth <= clientWidth`), console không lỗi.
4. axe (qua a11y-scan.mjs) 0 violation; mọi vùng bấm ≥ 44px; contrast AA cả light lẫn dark.
5. Đi lại các flow: mở chat → gửi tin → back → chat mới → nút "Review <branch>" → review → Back
   của trình duyệt → chat không tồn tại (`#/c/999`).

## Final message — đúng khuôn, không thêm gì khác

```
RESULT: done | partial | blocked
INTENT: <6 dòng intent theo ui-pipeline §1>
CHANGES:
- <thay đổi UI/UX cụ thể, mỗi dòng một việc, và vì sao>
VERIFY: <lệnh đã chạy + số nó in ra (overflow, axe, console) + danh sách file ảnh đã nhìn>
FILES_CHANGED:
- <path>
NOTES: <thứ người duyệt cần biết để kiểm; thứ bạn muốn sửa nhưng nằm ngoài allowlist>
BLOCKED: <lý do, hoặc none>
```

Ngày: {{DATE}}. Run dir của lần chạy này (log, prompt gốc, ảnh của bạn): {{RUN_DIR}}
