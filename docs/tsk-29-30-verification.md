# TSK-29 / TSK-30 — Triển khai và kiểm chứng

Ngày: 2026-12-05. Nhánh: `feature/tsk-29-30-settings-chat`; nền `aa419e7`. Không merge, không đánh dấu TASK.md/Sheets hoàn tất.

## TSK-29 — Settings

- Giữ modal tối Manrope; bốn mục Chủ đề, Hẹn giờ, Tài khoản, Trợ giúp. Loại bỏ thống kê giả và chuông riêng chưa có engine.
- Tùy chọn trình duyệt được kiểm tra trước khi đọc/ghi: giữ key Pomodoro và ambient volume hiện có; hình nền chỉ từ registry bundled. Volume mặc định 35%, giá trị 0 hợp lệ; Settings và audio dùng chung state, không tự phát hoặc tái tạo engine.
- Notification hiển thị permission thật, đồng bộ khi mở/focus/visibility; chỉ hỏi quyền sau thao tác rõ ràng khi permission `default`. Phân biệt thông báo hệ thống với phản hồi kết quả/lỗi StudySession cần thiết.
- Tài khoản dùng `profileQuery`/`ProfileAvatar`, email/bio/XP thật, chỉ đọc; liên kết hồ sơ và đăng xuất giữ guard phiên học.
- Reset chỉ tác động tùy chọn local; phiên chưa kết thúc giữ duration/autoStart. Storage bị chặn vẫn dùng state trong phiên, báo không lưu được thay vì báo thành công giả.

## TSK-30 — Chat

- Dùng một STOMP client hiện có; queue chat độc lập Presence ACK/error. Chỉ subscribe topic và gửi/history sau JOIN xác nhận.
- Sender lấy từ membership phía máy chủ. Transport, service và outbound guard kiểm tra socket/session/room/expiry, kể cả queue trả riêng; private admission giữ nguyên.
- Trim tương thích ECMAScript; tối đa 200 Unicode code points, LF được phép, từ chối surrogate/control/bidi không hợp lệ. JSON strict, raw payload tối đa 4096 bytes.
- RAM: 50 tin/phòng, idle 30 phút, 2.000 room buckets; 5 tin được chấp nhận/10 giây/user dùng chung các tab, tối đa 10.000 rate buckets, fail closed. Không DB/Redis/browser storage cho nội dung chat. Giới hạn single-JVM được ghi rõ.
- Panel có unread, history/live merge, dedup, pending xác nhận, timeout/cooldown, giữ draft khi lỗi, không tự retry; Enter/Shift+Enter/IME/Escape, scroll tới tin mới, lịch sử không đọc lại qua live region.

Contract: [realtime-chat.md](realtime-chat.md). UI/lifecycle: [REALTIME.md](../frontend/src/features/rooms/REALTIME.md), [rooms README](../frontend/src/features/rooms/README.md), [DESIGN.md](../DESIGN.md).

## Kiểm thử tự động

PostgreSQL riêng cổng `55433`: `focoya_tsk2930_test`; browser dùng DB riêng `focoya_tsk2930_browser`. Không dùng/chỉnh DB đang chạy trên 5432.

| Thư mục | Lệnh | Kết quả |
| --- | --- | --- |
| `frontend` | `npm run lint` | Exit 0 |
| `frontend` | `npm run build` | Exit 0; cảnh báo Vite chunk >500 kB, không thêm dependency |
| `frontend` | `node --test src/features/rooms/*.test.mjs src/features/profile/profile.test.mjs src/auth/session.test.mjs` | Exit 0, 184/184 |
| `frontend` | `npm run test:rooms` | Exit 0 |
| `backend/study-room-backend` | `DB_URL=jdbc:postgresql://127.0.0.1:55433/focoya_tsk2930_test`, `DB_USERNAME=postgres`, `DB_PASSWORD=''`, `.\mvnw.cmd test` | Exit 0, 67/67, không skip |

Backend bao phủ private-room PostgreSQL integration, StudySession/XP, Presence, JWT, chat validation/dedup/rate/cap/expiry, socket chưa JOIN, stale subscription sau LEAVE, token expiry, same-room multi-tab history isolation, outbound nested-room mismatch và payload smuggling. Frontend bao phủ parser/Unicode, bounded state/history, reconnect/epoch, Presence FIFO, history-error, late ACK, unread, storage/reset và các regression hiện có.

Sau sửa key React cuối, parent chạy lại `npm run lint`, `npm run build` và `node --test src/features/rooms/privateRoomAccess.test.mjs src/features/rooms/roomPreferences.test.mjs src/features/rooms/pomodoroPreferences.test.mjs`: exit 0, 23/23 tests. `git diff --check`: exit 0. Independent browser review bị hủy trước khi báo cáo; browser evidence phía trên do parent thực hiện, không gán là independent acceptance.

Independent review đã phát hiện/sửa: collision tên file trên Windows; cooldown stale clock; bộ nhớ seen/self IDs; history error treo loading; validation bidi lệch frontend/backend; late ACK còn banner lỗi; registry lock-order; rate-limited send tạo/evict room bucket; persistence feedback; guard active timer; duplicate sibling React keys. Security re-review xác nhận không còn blocker được chứng minh trong scope.

## Browser thực tế

Chromium local, hai tài khoản test riêng, public room, backend thật:

- JOIN hiển thị 2/16; gửi hai chiều, ACK/topic không nhân đôi. Chuỗi HTML `<img ...>` hiển thị nguyên văn, không tạo image/handler.
- Tin từ người khác khi panel đóng tăng unread đúng 1; mở panel xóa badge. ACK xác nhận xóa draft.
- IME Enter không gửi. Escape đóng chat, trả focus toggle.
- Settings desktop 1366×900, mobile 390×844 không tràn ngang; account trả tên/email, cấp 1 / 0 XP thật. Volume 0 lưu đúng key, control audio cập nhật 0. Permission ban đầu `default`, không xuất hiện prompt ngoài thao tác.
- Giả lập `Storage.prototype.setItem` ném `QuotaExceededError`: chọn hình nền vẫn áp dụng trong phiên, hiện cảnh báo không lưu cục bộ. Khôi phục prototype sau kiểm thử. Escape Settings trả focus nút mở khi nút được focus đúng thao tác bàn phím.

Artifact local (không đưa token/mật khẩu vào repo):

- `C:\Users\Slim5\AppData\Local\Temp\opencode\tsk29-settings-desktop.png`
- `C:\Users\Slim5\AppData\Local\Temp\opencode\tsk29-settings-account-mobile.png`
- `C:\Users\Slim5\AppData\Local\Temp\opencode\tsk30-chat-mobile.png`

## Giới hạn kiểm chứng

- Chưa nghe âm thanh bằng thiết bị thật; chưa kiểm tra native notification OS ở cả granted/denied qua hộp thoại quyền thật. Logic permission/storage/audio đã có unit tests.
- Chưa chạy lại toàn bộ manual private-room/active-Pomodoro navigation/logout/XP nhiều phút; regression tự động kiểm tra admission, timer lifecycle/lock và StudySession/XP. Không sửa đồng hồ để giả XP.
- Chưa manual toàn bộ chat cooldown/scroll bằng cảm ứng, offline/account-switch nhiều tab; unit/STOMP tests bao phủ phần logic và security tương ứng. Không coi kiểm thử tự động là bằng chứng tương tác thiết bị thật.
- Chat không bền vững, mất khi JVM restart/expiry/eviction. Triển khai nhiều replica cần shared state/broker; chưa thực hiện trong scope.

Đã dừng Vite 5174, Spring Boot 8080 và cluster PostgreSQL test 55433 do tác vụ khởi tạo. DB/service 5432 không bị dừng. Shell dev-server kết thúc exit 1 do chủ động dừng process, không phải kết quả build/test.
