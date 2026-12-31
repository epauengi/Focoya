# Focoya · Demo phòng học

Tân phụ trách Explore (TSK-11), hiệu năng phòng (TSK-32) và demo trên nhiều trình duyệt (TSK-36). Kịch bản dùng giao diện production, API Spring Boot, PostgreSQL và WebSocket STOMP của dự án.

[Bài trình bày của Tân](room-demo/Focoya-Bao-cao-Tan.pptx) · [Bản PDF để trình chiếu dự phòng](room-demo/Focoya-Bao-cao-Tan.pdf) · [Báo cáo UI/UX](room-ui.md)

Bài trình bày có 12 trang kèm lời dẫn. Trang 11 tóm tắt kịch bản hai phút cho hai cửa sổ trình duyệt. Nếu cần ghép nhanh vào bài chung, nhóm có thể dùng [bản rút gọn 5 trang](room-demo/Focoya-Tan.pptx).

![Hai thành viên trong Cozy Café khi một người bắt đầu Pomodoro](room-demo/pomodoro.jpg)

## Chuẩn bị trên Windows

Dùng Node 24, JDK 21 và một cơ sở dữ liệu PostgreSQL riêng cho demo. Mỗi lần chạy, script tạo hai người dùng mới qua API đăng ký. Email thuộc miền `example.test` và mật khẩu ngẫu nhiên chỉ tồn tại trong tiến trình kiểm thử. Tài khoản và lịch sử học vẫn còn trong cơ sở dữ liệu sau khi đóng trình duyệt. Dùng DB trống để demo không lẫn tin nhắn từ các lần chạy trước.

1. Từ thư mục gốc, cấu hình `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` cho DB thử nghiệm theo [hướng dẫn backend](../backend/README.md). Mở PowerShell và chạy máy chủ. Spring Boot tự tạo 6 phòng công khai.

   ```powershell
   Set-Location backend/study-room-backend
   $env:CORS_ALLOWED_ORIGIN = "http://127.0.0.1:5174"
   $env:SERVER_ADDRESS = "127.0.0.1"
   $env:SERVER_PORT = "18080"
   .\mvnw.cmd spring-boot:run
   ```

2. Mở PowerShell thứ hai từ thư mục gốc. Tạo bản frontend trỏ tới cùng máy chủ cục bộ.

   ```powershell
   Set-Location frontend
   npm ci
   $env:VITE_API_BASE_URL = "http://127.0.0.1:18080/api"
   npm run build
   npm run preview -- --host 127.0.0.1 --port 5174 --strictPort
   ```

3. Mở PowerShell thứ ba từ thư mục gốc. Dùng Chrome có sẵn trên máy hoặc cài Chromium bằng `npx playwright install chromium` và chọn `chromium`.

   ```powershell
   Set-Location frontend
   $env:ROOM_SITE = "http://127.0.0.1:5174"
   $env:VITE_API_BASE_URL = "http://127.0.0.1:18080/api"
   $env:ROOM_BROWSER = "chrome"
   npm run demo:rooms
   ```

Script đăng nhập Minh Anh và Gia Huy trong hai cửa sổ có phiên độc lập, rồi mở **Cozy Café**. Chỉ các địa chỉ loopback mới được chấp nhận. Đóng cả hai cửa sổ khi kết thúc. Không cần Spotify, YouTube hoặc dịch vụ âm thanh bên ngoài.

## Kịch bản thuyết trình trong 2 phút

| Mốc | Thao tác | Dấu hiệu cần thấy |
| --- | --- | --- |
| 0–20 giây | Ở cửa sổ Minh Anh, bấm logo Focoya, chọn **Thiên nhiên**, tìm từ khóa không có kết quả rồi chọn **Xem tất cả phòng**. | Có Sakura Garden và Forest Hideaway khi lọc. Danh sách phục hồi sau khi xóa lọc. |
| 20–40 giây | Tìm **Cozy**, mở xem trước và vào lại Cozy Café. | Gia Huy thấy Minh Anh trở lại và số thành viên tăng. Số trên thẻ chỉ phản ánh lần đọc API gần nhất. |
| 40–65 giây | Chọn **Đổi nhanh không gian** → **Vườn anh đào**, sau đó **Theo phòng**. Mở **Âm thanh nền**, phát, tắt tiếng, bật lại rồi tạm dừng. | Cảnh và âm thanh đổi riêng ở cửa sổ Minh Anh. Escape đóng bảng và trả tiêu điểm về nút mở. |
| 65–95 giây | Minh Anh chọn **Pomodoro** → **Bắt đầu** → **Tạm dừng** → **Tiếp tục**. | Gia Huy thấy trạng thái Minh Anh đổi giữa đang học và sẵn sàng. |
| 95–120 giây | Gửi một câu chat, kết thúc phiên và đóng cửa sổ Gia Huy. | Chat xuất hiện ở bên kia. Minh Anh thấy số người giảm. Phiên ngắn không đủ điều kiện nhận XP. |

Nếu máy trình chiếu gặp sự cố, sử dụng [ảnh Explore](room-demo/explore.jpg), [ảnh Pomodoro](room-demo/pomodoro.jpg) và [ảnh màn hình hẹp](room-demo/mobile.jpg). Các ảnh được chụp từ ứng dụng chạy với hai tài khoản mẫu.

## Chạy kiểm thử

Giữ hai máy chủ và biến môi trường như trên. Chạy từng trình duyệt lần lượt để số người trong phòng không lẫn giữa các lần thử. Ảnh kết quả nằm trong `frontend/coverage/room-demo/<trình duyệt>/`.

```powershell
npm run test:rooms
node --test "src/**/*.test.mjs"
npx eslint src/features/rooms scripts/*.mjs src/routes/index.tsx src/routes/landing/FocoyaRoomPreview.tsx src/main.tsx public/room-worker.js
npx playwright install firefox webkit
foreach ($browser in "chrome", "firefox", "webkit") {
  $env:ROOM_BROWSER = $browser
  npm run test:room-browser
  if ($LASTEXITCODE -ne 0) { throw "Kiểm thử thất bại trên $browser" }
}
```

### Tệp cá nhân, thao tác chạm và phục hồi sau lỗi

Dùng Chrome hoặc Edge trên bản build production. Lệnh sau kiểm tra cả kịch bản phòng học chính và phần mở rộng. Script tạo thêm tài khoản Khánh Linh ở tab khác trong cùng ngữ cảnh trình duyệt với Minh Anh để kiểm tra tách dữ liệu. Video WebM và WAV im lặng được tạo trong lúc chạy. Mọi yêu cầu gửi tới Cloudinary đều được Playwright chặn và trả phản hồi giả lập.

```powershell
$env:ROOM_BROWSER = "chrome"
npm run test:room-personal
```

Nếu để trống cấu hình Cloudinary, script bỏ qua nút sao lưu. Để chạy cả bước này, đặt `VITE_CLOUDINARY_CLOUD_NAME=focoya-test-only` và `VITE_CLOUDINARY_SCENE_PRESET=test-only` trong môi trường build dành riêng cho kiểm thử rồi chạy lại bước 2. Bỏ hai biến này khi build để sử dụng bình thường.

### Đo hiệu năng

Chạy riêng trên Chrome hoặc Chromium. Script đo tốc độ callback `requestAnimationFrame` và chụp số liệu heap JavaScript, nút DOM, trình lắng nghe sự kiện qua Chrome DevTools Protocol sau khi thu gom rác ở hai đầu khoảng đo. Có thể tăng thời lượng để theo dõi cả buổi học.

```powershell
$env:ROOM_BROWSER = "chrome"
$env:ROOM_SOAK_SECONDS = "180"
npm run test:room-browser
Remove-Item Env:ROOM_SOAK_SECONDS
```

## Hiệu năng

| Chỉ số | Trước | Sau |
| --- | ---: | ---: |
| Tổng dung lượng 7 ảnh dùng làm hình thu nhỏ | 4.597.274 byte | 155.850 byte |
| Tệp JavaScript chính do Vite tạo | 2.094,64 kB | 679,73 kB mặc định, 681,45 kB khi bật sao lưu thử nghiệm |
| Số giọt mưa ở chiều rộng tối đa 640 px | 18 | 10 |
| Tần suất cập nhật đồng hồ giờ và phút | Mỗi giây | Đầu mỗi phút khi hiển thị |

Ảnh thu nhỏ WebP 640 × 360 giảm 96,6% dung lượng cho cùng bảy ảnh. Banner, trang xem trước và nền toàn màn hình giữ ảnh gốc. Số liệu JavaScript chỉ tính tệp chính chưa nén. Mã Focus Room, biểu đồ và trò chơi được tách theo trang. Vite còn cảnh báo kích thước ở tệp chính, Three.js và trang trò chơi.

Khi tab ẩn hoặc hệ điều hành yêu cầu giảm chuyển động, phòng bỏ các hiệu ứng trang trí. Pomodoro vẫn tính theo thời điểm kết thúc. Tắt tiếng hoặc đưa âm lượng về 0 tạm ngưng xử lý Web Audio. Thao tác chỉnh âm lượng sau khi tạm dừng không tự phát lại.

## Biên bản kiểm thử ngày 31/12/2026

Môi trường Windows, Node 24.15.0, Playwright 1.66.1, Java 21, Spring Boot 3.5.16 và PostgreSQL 19 cục bộ. Mã nguồn gốc ở `develop` tại `0c3c96c`. Các cửa sổ desktop và mobile dùng tài khoản tách biệt. Kích thước kiểm tra gồm 320 × 640, 375 × 812, 768 × 1024, 844 × 390 và 1366 × 768. Đây là mô phỏng viewport trên máy tính. Chưa xác minh trên thiết bị iOS hoặc Android vật lý.

| Hạng mục | Kết quả |
| --- | --- |
| Chrome 159 và Firefox 162 | Đăng nhập, lọc, tìm kiếm, trạng thái rỗng, preview, đổi bảy cảnh, giảm chuyển động, phát và điều chỉnh âm thanh, Pomodoro, chat và rời phòng đều đạt. |
| WebKit 27.2 trên Windows | Đạt cùng luồng. Bản WebKit này không cung cấp `AudioContext`, nên chỉ kiểm tra thông báo lỗi và nút thử lại ở bước âm thanh. |
| Hiển thị và bàn phím | Bảng âm thanh từng lệch trái 43 px ở 768 px. Sau sửa, bảng âm thanh, chọn cảnh và thông báo nằm trong viewport. Escape trả tiêu điểm về nút âm thanh. Thanh công cụ có hai hàng ở 320 px. |
| Chrome 159 và Edge 159, bản có tệp cá nhân | Đạt `test:room-personal` với ba tài khoản. Đã kiểm tra vuốt, bàn phím, các trạng thái khi tải phòng, đổi và xóa tệp, giảm chuyển động, kiểm tra tách tài khoản và phục hồi sau mất mạng. Cloudinary dùng phản hồi giả lập. |
| Kiểm thử tự động | 160 bài phần phòng học đạt, nằm trong 273 bài frontend đạt. ESLint các tệp phòng học, router, xem trước, service worker và script demo đạt. Lint toàn dự án còn lỗi ở Draco, Monopoly và kiểm thử lịch sử học. |

**Đo 180 giây ở Cozy Café** trên Chrome headless 1366 × 768, chế độ đồng hồ, cảnh mưa, âm thanh đã tạm dừng. Có lượt vào và rời phòng từ trình duyệt khác trong lúc đo. Trung bình 59,9 callback mỗi giây. Heap JS sau thu gom rác thay đổi từ 10,32 xuống 10,04 MiB. Số listener giữ ở 222, số nút DOM từ 404 lên 415. Mẫu ngắn này chưa đủ để kết luận về rò rỉ bộ nhớ sau nhiều giờ.

Số đo 180 giây cùng kiểm thử Firefox và WebKit thuộc bản trước khi thêm tệp cá nhân (`8dad2e1`). Kiểm thử kết thúc Pomodoro sớm để kiểm tra luồng trạng thái qua WebSocket. Chưa kiểm tra XP cho phiên hoàn thành đủ thời gian hoặc dịch vụ production.

### Đo lại trên bản có tệp cá nhân ngày 31/12/2026

Tại `41c6ba6`, cả 273 bài kiểm thử frontend đều đạt, gồm 160 bài phòng học. ESLint đạt trên các tệp thuộc phạm vi phòng học và bản build mặc định thành công. Vite vẫn cảnh báo một số gói JavaScript vượt 500 kB sau khi thu gọn.

Nhóm chạy `npm run test:room-personal` lần lượt trên Chrome 159 và Edge 159 với PostgreSQL 19 cục bộ riêng, Java 25, Node 24 và bản build bật cấu hình Cloudinary thử nghiệm. Mỗi lượt dùng ba tài khoản mẫu. Cả hai trình duyệt đều qua các bước lọc phòng, đổi cảnh, kiểm tra tệp riêng từng tài khoản, tải lại khi mất mạng, đồng bộ Pomodoro, trò chuyện và rời phòng. Playwright giả lập phản hồi Cloudinary. Năm kích thước màn hình đều là mô phỏng.

Riêng Chrome chạy thêm với `ROOM_SOAK_SECONDS=180` tại Cozy Café ở 1366 × 768. Trong 3 phút, trình duyệt gọi `requestAnimationFrame` trung bình 60 lần mỗi giây. Đây là tần suất gọi hàm, không đo trực tiếp số khung hình hiển thị.

| Chỉ số | Lúc bắt đầu | Sau 180 giây |
| --- | ---: | ---: |
| Bộ nhớ JavaScript sau thu gom rác | 10,79 MiB | 10,36 MiB |
| Số nút DOM | 386 | 386 |
| Số trình lắng nghe sự kiện | 223 | 223 |

Kết quả này là số đo trên trang 9 của bài trình bày. Cần theo dõi lâu hơn để đánh giá bộ nhớ trong cả buổi học.
