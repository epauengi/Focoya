import type { AmbientPreset } from "@/features/rooms/ambientAudio";

export interface RoomSeatPreview {
  name: string;
  status: "Đang học" | "Nghỉ ngắn";
}

export interface RoomShowcaseItem {
  id: string;
  name: string;
  image: string;
  preset: AmbientPreset;
  ambienceLabel: string;
  moodHex: string;
  subtitle: string;
  description: string;
  seats: RoomSeatPreview[];
}

export interface WorkbenchStarterTask {
  id: string;
  text: string;
  done: boolean;
}

export interface PresenceChatSeat {
  name: string;
  status: "Đang học" | "Nghỉ ngắn" | "Chờ";
  isCurrentUser?: boolean;
}

export interface PresenceChatMessage {
  sender: string;
  time: string;
  content: string;
}

export interface PrivateRoomPreviewData {
  roomName: string;
  inviteCode: string;
  completedMinutes: number;
  earnedXp: number;
  levelLabel: string;
  levelProgressPercent: number;
}

export interface SecondaryCapabilityItem {
  id: "ambience" | "tasks";
  title: string;
  description: string;
}

export interface StudyStepItem {
  step: string;
  title: string;
  description: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export const ROOM_SHOWCASE_ITEMS: RoomShowcaseItem[] = [
  {
    id: "rainy",
    name: "Rainy Café",
    image: "/room-assets/rainy.jpg",
    preset: "rain",
    ambienceLabel: "Tiếng mưa bên cửa sổ",
    moodHex: "#3B82F6",
    subtitle: "Ánh đèn bàn ấm bên khung cửa kính nhòe mưa",
    description: "Ánh đèn bàn ấm và tiếng mưa đều ngoài khung kính cho những giờ đọc tài liệu dài.",
    seats: [
      { name: "Minh Quân", status: "Đang học" },
      { name: "Khánh Linh", status: "Đang học" },
      { name: "Gia Huy", status: "Nghỉ ngắn" },
    ],
  },
  {
    id: "midnight",
    name: "Midnight Library",
    image: "/room-assets/midnight.png",
    preset: "library",
    ambienceLabel: "Không gian thư viện đêm",
    moodHex: "#6366F1",
    subtitle: "Góc thư viện tĩnh lặng nhìn ra ánh đèn thành phố",
    description: "Bàn học yên tĩnh nhìn ra ánh đèn thành phố, phù hợp cho phiên ôn thi muộn và viết lách sâu.",
    seats: [
      { name: "Thanh Thảo", status: "Đang học" },
      { name: "Đức Anh", status: "Đang học" },
      { name: "Hoài Nam", status: "Đang học" },
    ],
  },
  {
    id: "autumn",
    name: "Autumn Forest",
    image: "/room-assets/autumn.png",
    preset: "forest",
    ambienceLabel: "Gió thu qua tán lá",
    moodHex: "#E59A3C",
    subtitle: "Nắng chiều vàng dịu và tiếng gió qua tán lá",
    description: "Sắc nắng chiều vàng dịu và gió nhẹ giúp bắt đầu buổi học mới thoải mái, không áp lực.",
    seats: [
      { name: "Ngọc Mai", status: "Đang học" },
      { name: "Tuấn Kiệt", status: "Nghỉ ngắn" },
      { name: "Phương Vy", status: "Đang học" },
    ],
  },
  {
    id: "sunset",
    name: "Sunset Beach",
    image: "/room-assets/sunset.jpg",
    preset: "ocean",
    ambienceLabel: "Tiếng sóng hoàng hôn",
    moodHex: "#F47264",
    subtitle: "Chiều hoàng hôn thoáng đãng và tiếng sóng dịu êm",
    description: "Bầu trời hoàng hôn thoáng đãng và tiếng sóng dịu để giữ nhịp nhẹ nhàng hoặc tổng hợp ghi chú.",
    seats: [
      { name: "Bảo Trâm", status: "Đang học" },
      { name: "Nhật Minh", status: "Đang học" },
      { name: "Hà My", status: "Nghỉ ngắn" },
    ],
  },
];

export const DEFAULT_WORKBENCH_TASKS: WorkbenchStarterTask[] = [
  { id: "task-1", text: "Đọc xong chương 4 và tóm tắt ý chính", done: false },
  { id: "task-2", text: "Hoàn thành 5 câu hỏi ôn tập cuối bài", done: false },
];

export const PRESENCE_CHAT_PREVIEW: {
  roomTitle: string;
  seats: PresenceChatSeat[];
  messages: PresenceChatMessage[];
} = {
  roomTitle: "Rainy Café",
  seats: [
    { name: "Bạn", status: "Đang học", isCurrentUser: true },
    { name: "Khánh Linh", status: "Đang học" },
    { name: "Gia Huy", status: "Nghỉ ngắn" },
  ],
  messages: [
    {
      sender: "Khánh Linh",
      time: "21:14",
      content: "Mình vừa mở một phiên 25 phút để hoàn thành phần tóm tắt.",
    },
    {
      sender: "Gia Huy",
      time: "21:16",
      content: "Nghỉ ngắn 5 phút rồi quay lại làm tiếp phần bài tập nhé.",
    },
  ],
};

export const PRIVATE_ROOM_PREVIEW: PrivateRoomPreviewData = {
  roomName: "Nhóm ôn thi cuối kỳ",
  inviteCode: "FCY-842K",
  completedMinutes: 25,
  earnedXp: 25,
  levelLabel: "Cấp 4",
  levelProgressPercent: 68,
};

export const SECONDARY_CAPABILITIES: SecondaryCapabilityItem[] = [
  {
    id: "ambience",
    title: "Âm thanh nền tự tạo trên trình duyệt",
    description:
      "Tiếng mưa, thư viện đêm, gió rừng và sóng biển được tạo trực tiếp trên trình duyệt mà không cần cài thêm tiện ích, luôn tắt mặc định cho tới khi bạn bật.",
  },
  {
    id: "tasks",
    title: "Danh sách việc gọn cho từng buổi",
    description:
      "Ghi nhanh mục tiêu trong phiên ngay cạnh đồng hồ Pomodoro (25 phút tập trung, 5 phút nghỉ) để giữ mạch làm việc rõ ràng.",
  },
];

export const STUDY_STEPS: StudyStepItem[] = [
  {
    step: "Bước 1",
    title: "Chọn phòng học hợp tâm trạng",
    description:
      "Đăng ký miễn phí trong vài giây, xem trước không gian ở trang Khám phá hoặc nhập mã mời phòng riêng.",
  },
  {
    step: "Bước 2",
    title: "Bật nhịp Pomodoro và âm thanh nền",
    description:
      "Chọn chu kỳ 25, 5 hoặc 15 phút, ghi nhanh việc cần xong và tùy chọn mở tiếng mưa hay gió rừng.",
  },
  {
    step: "Bước 3",
    title: "Giữ mạch tập trung cùng mọi người",
    description:
      "Trạng thái của bạn tự cập nhật cho cả bàn học, còn tổng phút hoàn thành được cộng điểm kinh nghiệm vào hồ sơ.",
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: "Focoya có miễn phí không?",
    answer:
      "Hoàn toàn miễn phí. Bạn có thể tham gia mọi phòng công khai, tạo phòng riêng chia sẻ bằng mã mời, dùng đồng hồ Pomodoro và bật âm thanh nền mà không có gói trả phí ẩn.",
  },
  {
    question: "Vào phòng học có cần bật camera hay micro không?",
    answer:
      "Không. Focoya chỉ hiển thị tên, ảnh đại diện, trạng thái học và khung chat chữ để bạn có cảm giác học cùng mọi người mà vẫn giữ trọn sự riêng tư.",
  },
  {
    question: "Âm thanh nền có tự động phát khi mở trang hoặc vào phòng không?",
    answer:
      "Không bao giờ. Âm thanh được tạo trực tiếp trên trình duyệt mà không cần tải thêm file ngoài, luôn tắt mặc định và chỉ phát khi bạn chủ động bấm bật.",
  },
  {
    question: "Tôi có thể tạo phòng học riêng cho nhóm bạn không?",
    answer:
      "Có. Mỗi tài khoản có thể tạo tối đa hai phòng riêng và gửi mã mời cho bạn bè nhập để xem trước không gian rồi cùng vào bàn học.",
  },
];

export function getUnicodeInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .map((word) => {
      const letters = Array.from(word).filter((ch) => /\p{L}/u.test(ch));
      return letters[0] ?? "";
    })
    .filter(Boolean);

  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].toLocaleUpperCase("vi-VN");
  return `${words[0]}${words[words.length - 1]}`.toLocaleUpperCase("vi-VN");
}
