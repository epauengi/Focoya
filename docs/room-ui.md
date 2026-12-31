# Focoya · Giao diện phòng học

Tân phụ trách trải nghiệm phòng học. Phần này mô tả cách người học tìm phòng, điều chỉnh không gian cá nhân và theo dõi bạn học. [Bài trình bày](room-demo/Focoya-Bao-cao-Tan.pptx) có ghi chú cho từng trang và [bản PDF dự phòng](room-demo/Focoya-Bao-cao-Tan.pdf). [Kịch bản demo](room-demo.md) gồm hướng dẫn khởi động, tạo tài khoản thử và đo hiệu năng.

## Luồng sử dụng

```mermaid
flowchart TD
    A["Trang chủ · /"] --> B["Đăng nhập · /login"]
    B --> C["Khám phá · /rooms"]
    C --> D["Xem trước · /rooms/:roomId/preview"]
    D --> E["Phòng học · /rooms/:roomId"]
    C --> F["Phòng của tôi · /my-rooms"]
    F --> E
    E --> G["Pomodoro và trạng thái thành viên"]
    E --> H["Cảnh nền và âm thanh riêng"]
    E --> I["Trò chuyện trong phòng"]
    E -->|Rời phòng| C
```

### Chọn không gian

Ở trang chủ, người học có thể vuốt ngang ảnh xem trước để đổi cảnh. Các phím mũi tên chuyển giữa các cảnh, Home và End tới cảnh đầu hoặc cuối. Vuốt dọc vẫn cuộn trang. Các nút điều khiển đồng hồ và âm thanh không kích hoạt thao tác đổi cảnh.

Trang Khám phá ưu tiên ảnh phòng nổi bật khi người dùng chưa lọc. Từ khóa và chủ đề nằm trong URL để có thể trở lại cùng kết quả. Trình duyệt đợi 300 ms sau lần gõ cuối trước khi tìm. Mỗi thẻ ghi số người và sức chứa tại thời điểm lấy dữ liệu. Khi vào phòng, WebSocket cập nhật người ra vào và trạng thái học.

![Trang Khám phá với sáu phòng công khai và bộ lọc theo chủ đề](room-demo/explore.jpg)

### Trong phòng

Đồng hồ nằm giữa màn hình. Thông tin người học ở ngay dưới đồng hồ để thành viên nhìn thấy ai đang tập trung hoặc nghỉ. Bấm **Pomodoro** để chọn thời lượng học, nghỉ ngắn hoặc nghỉ dài. Một người tạm dừng đồng hồ của mình không làm dừng phiên học của thành viên khác. Trên desktop, thanh công cụ nằm sát đáy. Ở màn hình hẹp, các nút xuống hai hàng và bảng điều khiển có thể cuộn.

![Hai thành viên khi Minh Anh bắt đầu một phiên Pomodoro](room-demo/pomodoro.jpg)

Cảnh nền và âm thanh tách khỏi dữ liệu chung của phòng. Khi chọn một trong [bảy cảnh có sẵn](../frontend/public/room-assets/README.md), phòng dùng ảnh gốc và loại hiệu ứng tương ứng. Màn hình rộng tối đa 640 px dùng ít hạt chuyển động hơn. Khi tab ẩn hoặc hệ điều hành yêu cầu giảm chuyển động, hiệu ứng trang trí dừng và video nền tạm ngưng.

[Điện thoại 375 × 812](room-demo/mobile.jpg) · [Máy tính bảng 768 × 1024](room-demo/room-768.jpg)

### Âm thanh và hình nền do người học chọn

- Trong **Âm thanh nền**, bấm **Thêm âm thanh từ máy** để chọn 1–5 tệp MP3, WAV, OGG hoặc M4A với tổng dung lượng tối đa 30 MB. Chọn tệp trong danh sách và bấm **Phát** để nghe lặp. Có thể tắt tiếng, đổi âm lượng, tạm dừng hoặc xóa cả bộ. Tải lại trang không tự phát âm thanh.
- **Nhạc tập trung** dùng trình phát của dự án và liên kết nhúng Spotify hiện có. Phần bổ sung cho BKL-02 dùng giao diện phát riêng và bộ âm thanh cá nhân. Không yêu cầu Spotify Web Playback SDK. Chưa kiểm thử phát nhạc từ dịch vụ ngoài hay quyền của tài khoản Spotify.
- Đăng nhập, mở **Cài đặt phòng → Chủ đề & Không gian → Hình nền cá nhân** rồi chọn JPG, PNG, WebP hoặc WebM dưới 15.000.000 byte. Ứng dụng kiểm tra kích thước, chữ ký tệp và khả năng giải mã trước khi thay nền. Video lặp và tắt tiếng. **Dùng nền có sẵn** giữ tệp cho lần sau. **Xóa hình nền trên máy** xóa tệp cục bộ.
- IndexedDB lưu một hình nền và một bộ âm thanh theo mã tài khoản trên trình duyệt hiện tại. Tệp không đi qua WebSocket. Xóa dữ liệu trang sẽ xóa các tệp này. Trên máy dùng chung, hãy xóa tệp trước khi rời máy nếu cần. Việc tách giao diện theo tài khoản không mã hóa dữ liệu trên thiết bị.

![Bộ âm thanh riêng trên nền hoàng hôn. Bài kiểm thử dùng tệp WAV im lặng](room-demo/personal-audio.jpg)

### Sao lưu Cloudinary tùy chọn

Mặc định chỉ lưu trên máy. Để hiện tùy chọn sao lưu, đặt `VITE_CLOUDINARY_CLOUD_NAME` và `VITE_CLOUDINARY_SCENE_PRESET` trong môi trường build theo [mẫu cấu hình](../frontend/.env.example), rồi build lại. Dùng [upload preset](https://cloudinary.com/documentation/upload_presets) cho phép tải không ký. Giới hạn định dạng và dung lượng tại dịch vụ, dùng tên tự sinh và tách thư mục. Không đặt API secret trong biến Vite.

Người học phải mở **Lưu thêm trên Cloudinary** rồi chọn **Tải bản sao lên Cloudinary**. Tệp đi trực tiếp tới [Upload API](https://cloudinary.com/documentation/upload_images) và ứng dụng chỉ chấp nhận liên kết HTTPS của đúng tài khoản và loại tệp. Ai có liên kết cũng có thể xem bản sao. Xóa tệp cục bộ không xóa bản sao từ xa. Liên kết lưu cùng bản ghi trên máy, chưa có đồng bộ giữa thiết bị. Bài kiểm thử dùng phản hồi giả lập, không gửi tệp lên dịch vụ thật.

### Mất kết nối

Bản production đăng ký service worker trên HTTPS hoặc localhost. Khi trình duyệt báo mất mạng, ứng dụng hiện thông báo. Nếu người học tải lại trang khi mất mạng, trang dự phòng có nút **Thử lại**. Bộ nhớ đệm của service worker chỉ giữ `/offline.html`. Phòng thời gian thực và các thao tác cần xác nhận của máy chủ vẫn cần mạng.

## Kiểm tra giao diện và khả năng tiếp cận

Các bước dưới đây chạy trên bản production cục bộ bằng `npm run test:room-personal` trong thư mục frontend. Bài thử tạo ba tài khoản trong cơ sở dữ liệu demo. Hai tài khoản dùng chung IndexedDB ở hai tab, tài khoản thứ ba dùng phiên trình duyệt riêng.

| Hạng mục | Kết quả kiểm tra |
| --- | --- |
| Trang chủ | Phím mũi tên, Home và End chuyển tiêu điểm cùng trạng thái chọn. Sự kiện vuốt mô phỏng chuyển sang cảnh kế tiếp. |
| Khám phá | [Đang tải](room-demo/loading.jpg) hiển thị khung chờ. [Lỗi HTTP 503 giả lập](room-demo/error.jpg) hiển thị Thử lại. Sau khi phục hồi, [kết quả trống](room-demo/empty.jpg) cho phép xóa bộ lọc. |
| Bàn phím | Escape đóng bảng âm thanh và trả tiêu điểm về đúng nút mở. Các nút chọn tệp có viền khi nhận tiêu điểm bằng bàn phím. |
| Độ tương phản | Chữ tối trên màu nhấn của các cảnh đạt ít nhất 4,5 trên 1 ở trạng thái thường và khi rê chuột. Phép đo chỉ áp dụng cho các cặp màu này. |
| Kích thước | Đã kiểm tra chiều rộng 320, 375, 768, 844 và 1.366 px. Bảng chọn cảnh, âm thanh và thông báo nằm trong khung nhìn. Chưa thử thiết bị vật lý. |
| Tệp cá nhân | Từ chối JPEG giả, đổi ảnh sang WebM, kiểm tra lặp không tiếng và giảm chuyển động. Tải lại vẫn giữ ảnh và bộ âm thanh, tab của tài khoản khác không hiển thị tệp đó. Xóa nền để trở về cảnh phòng. |
| Mạng | Kiểm tra thông báo mất mạng, trang dự phòng, nội dung cache và kết nối lại tới phòng sau khi bấm Thử lại. |

## Đối chiếu phần việc của Tân

| Vai trò | Mã | Bàn giao |
| --- | --- | --- |
| Phụ trách | TSK-05, TSK-11 | [Bộ cảnh và quy ước tài nguyên](../frontend/public/room-assets/README.md), trang Khám phá và xem trước |
| Phụ trách | TSK-18, TSK-19, TSK-21 | Cảnh, âm thanh, trạng thái người học và Pomodoro trong [mã phòng học](../frontend/src/features/rooms/) |
| Phụ trách | TSK-32, TSK-36 | [Số đo, môi trường thử và kịch bản demo](room-demo.md) |
| Phụ trách dự kiến | BKL-02, BKL-04 | [Bộ âm thanh và trình chọn nền](../frontend/src/features/rooms/personalMedia.ts), tích hợp sao lưu tùy chọn |
| Hỗ trợ | TSK-04, TSK-10, TSK-17, TSK-29, TSK-30 | Bố cục phòng, xem trước ở trang chủ, đồng bộ trạng thái, cài đặt và chat |
| Hỗ trợ | TSK-31, TSK-34, TSK-38 | Kiểm tra giao diện, sơ đồ điều hướng và ảnh minh họa trong chương này |
| Hỗ trợ | TSK-40, BKL-07 | [Năm slide kèm lời dẫn](room-demo/Focoya-Tan.pptx), thao tác chạm, PWA và thông báo ngoại tuyến |

## Checklist trước buổi trình bày

- [ ] Chọn các trang phù hợp từ bài trình bày 12 trang hoặc ghép bản rút gọn 5 trang vào bài chung. Dùng ghi chú để chia phần nói.
- [ ] Chạy backend và frontend với cơ sở dữ liệu demo riêng. Kiểm tra hai tài khoản cùng vào Cozy Café bằng `npm run demo:rooms`.
- [ ] Thử trước âm lượng máy chiếu và chuẩn bị một tệp được phép sử dụng. Có thể dùng tiếng mưa tích hợp nếu không cần demo bộ cá nhân.
- [ ] Kiểm tra trạng thái **Đang học** ở cửa sổ thứ hai, tạm dừng, tiếp tục rồi kết thúc phiên và gửi một tin nhắn.
- [ ] Giữ ảnh dự phòng và slide trên máy trình chiếu. Đóng hai cửa sổ khi kết thúc. Nhóm phụ trách bài chung xác nhận phần ghép slide và nghiệm thu.
