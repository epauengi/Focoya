import type { AmbientPreset } from "@/features/rooms/ambientAudio";
import type { ServiceIconVariant } from "./FocoyaServiceIcon";

export type LandingLang = "vi" | "en";
export type PreviewRoomId = "rainy" | "library" | "autumn" | "sunset";
export type TimerModeId = "focus" | "short" | "long";

export interface PreviewRoomMeta {
  id: PreviewRoomId;
  name: string;
  image: string;
  preset: AmbientPreset;
}

export const PREVIEW_ROOMS: PreviewRoomMeta[] = [
  {
    id: "rainy",
    name: "Rainy Café",
    image: "/room-assets/rainy.jpg",
    preset: "rain",
  },
  {
    id: "library",
    name: "Midnight Library",
    image: "/room-assets/midnight.png",
    preset: "library",
  },
  {
    id: "autumn",
    name: "Autumn Forest",
    image: "/room-assets/autumn.png",
    preset: "forest",
  },
  {
    id: "sunset",
    name: "Sunset Beach",
    image: "/room-assets/sunset.jpg",
    preset: "ocean",
  },
];

export type MarqueeAction =
  | { type: "preview"; roomId: PreviewRoomId }
  | { type: "route"; toGuest: string; toAuth: string };

export interface MarqueeSpaceItem {
  id: "rainy" | "library" | "autumn" | "sunset" | "private";
  title: Record<LandingLang, string>;
  subtitle: Record<LandingLang, string>;
  action: MarqueeAction;
}

export const MARQUEE_SPACES: MarqueeSpaceItem[] = [
  {
    id: "rainy",
    title: { vi: "Rainy Café", en: "Rainy Café" },
    subtitle: { vi: "Tiếng mưa dịu", en: "Gentle rain" },
    action: { type: "preview", roomId: "rainy" },
  },
  {
    id: "library",
    title: { vi: "Midnight Library", en: "Midnight Library" },
    subtitle: { vi: "Thư viện đêm", en: "Late-night calm" },
    action: { type: "preview", roomId: "library" },
  },
  {
    id: "autumn",
    title: { vi: "Autumn Forest", en: "Autumn Forest" },
    subtitle: { vi: "Gió qua tán lá", en: "Forest breeze" },
    action: { type: "preview", roomId: "autumn" },
  },
  {
    id: "sunset",
    title: { vi: "Sunset Beach", en: "Sunset Beach" },
    subtitle: { vi: "Sóng hoàng hôn", en: "Ocean waves" },
    action: { type: "preview", roomId: "sunset" },
  },
  {
    id: "private",
    title: { vi: "Phòng riêng", en: "Private Room" },
    subtitle: { vi: "Mời bạn bằng mã", en: "Invite by code" },
    action: { type: "route", toGuest: "/register", toAuth: "/my-rooms" },
  },
];

export interface ServiceCardMeta {
  num: string;
  iconId: ServiceIconVariant;
  iconSrc: string;
  phaseOffset: number;
  twoLine: boolean;
  routeGuest: string;
  routeAuth: string;
}

export const SERVICE_CARD_META: ServiceCardMeta[] = [
  {
    num: "/01",
    iconId: "presence",
    iconSrc: "/assets/focoya-icon-presence.png",
    phaseOffset: 0,
    twoLine: false,
    routeGuest: "/register",
    routeAuth: "/rooms",
  },
  {
    num: "/02",
    iconId: "pomodoro",
    iconSrc: "/assets/focoya-icon-pomodoro.png",
    phaseOffset: 2.1,
    twoLine: true,
    routeGuest: "/register",
    routeAuth: "/rooms",
  },
  {
    num: "/03",
    iconId: "streak",
    iconSrc: "/assets/focoya-icon-streak.png",
    phaseOffset: 4.2,
    twoLine: false,
    routeGuest: "/register",
    routeAuth: "/profile",
  },
];

export type NavItem =
  | { type: "anchor"; label: string; href: string }
  | { type: "route"; label: string; to: string }
  | {
      type: "auth";
      labelGuest: string;
      toGuest: string;
      labelAuth: string;
      toAuth: string;
    };

export interface CardCopy {
  titleLines: string[];
  description: string;
  cta: string;
}

export interface PreviewSeatSample {
  name: string;
  status: string;
  studying: boolean;
}

export interface PreviewCopy {
  title: string;
  subtitle: string;
  demoBadge: string;
  tablistAria: string;
  modes: { id: TimerModeId; label: string; seconds: number }[];
  startLabel: string;
  pauseLabel: string;
  resetLabel: string;
  soundOnLabel: string;
  soundOffLabel: string;
  soundErrorLabel: string;
  enterRoomGuest: string;
  enterRoomAuth: string;
  privacyNote: string;
  finishedAnnouncement: string;
  rooms: Record<
    PreviewRoomId,
    {
      subtitle: string;
      ambienceLabel: string;
      seats: PreviewSeatSample[];
    }
  >;
}

export interface FaqCopyItem {
  question: string;
  answer: string;
}

export interface FaqSectionCopy {
  title: string;
  subtitle: string;
  ctaGuest: string;
  ctaAuth: string;
  trustNote: string;
  heading: string;
  items: FaqCopyItem[];
}

export interface FooterCopy {
  tagline: string;
  exploreHeading: string;
  appHeading: string;
  backToTop: string;
  exploreLinks: { label: string; href: string }[];
  appLinksGuest: { label: string; to: string }[];
  appLinksAuth: { label: string; to: string }[];
  copyright: string;
}

export interface LandingCopy {
  skipToContent: string;
  langLabel: string;
  langToggleAria: string;
  nav: NavItem[];
  ctaPillGuest: string;
  ctaPillAuth: string;
  heroLine1: string;
  heroLine2: string;
  heroAriaLabel: string;
  heroActionGuest: string;
  heroActionAuth: string;
  heroParagraph: string;
  modeLabel: string;
  modeOn: string;
  modeOff: string;
  audioErrorLabel: string;
  partnersTitle: string;
  partnersParagraph: string;
  partnersLinkGuest: string;
  partnersLinkAuth: string;
  servicesTitle: string;
  servicesParagraph: string;
  servicesLinkGuest: string;
  servicesLinkAuth: string;
  cards: [CardCopy, CardCopy, CardCopy];
  preview: PreviewCopy;
  faq: FaqSectionCopy;
  footer: FooterCopy;
}

export const LANDING_COPY: Record<LandingLang, LandingCopy> = {
  vi: {
    skipToContent: "Chuyển tới nội dung chính",
    langLabel: "Tiếng Việt",
    langToggleAria: "Chuyển sang tiếng Anh",
    nav: [
      { type: "anchor", label: "Không gian", href: "#partners" },
      { type: "anchor", label: "Thử phòng", href: "#preview" },
      { type: "anchor", label: "Tính năng", href: "#services" },
      {
        type: "auth",
        labelGuest: "Đăng nhập",
        toGuest: "/login",
        labelAuth: "Hồ sơ",
        toAuth: "/profile",
      },
    ],
    ctaPillGuest: "Bắt đầu",
    ctaPillAuth: "Vào phòng",
    heroLine1: "Tập trung sâu",
    heroLine2: "cùng bạn học.",
    heroAriaLabel: "Tập trung sâu cùng bạn học.",
    heroActionGuest: "Bắt đầu học",
    heroActionAuth: "Vào phòng học",
    heroParagraph:
      "Focoya giúp bạn giữ mạch tập trung mỗi ngày với phòng học cộng đồng ấm cúng, nhịp Pomodoro và âm thanh nền dịu nhẹ.",
    modeLabel: "Tiếng mưa",
    modeOn: "Bật",
    modeOff: "Tắt",
    audioErrorLabel: "Trình duyệt chặn âm thanh",
    partnersTitle: "Không gian học",
    partnersParagraph:
      "Chọn một góc học hợp tâm trạng từ quán cà phê mưa rơi đến thư viện đêm tĩnh lặng. Mọi không gian đều sẵn sàng để bạn bắt đầu phiên học cùng cộng đồng.",
    partnersLinkGuest: "Khám phá phòng",
    partnersLinkAuth: "Khám phá phòng",
    servicesTitle: "Focoya giúp bạn ra sao?",
    servicesParagraph:
      "Từ phòng học thời gian thực đến đồng hồ Pomodoro và thống kê tiến độ, Focoya giúp bạn giữ sự tập trung bền bỉ mỗi ngày mà không bị xao nhãng.",
    servicesLinkGuest: "Tạo tài khoản",
    servicesLinkAuth: "Vào phòng học",
    cards: [
      {
        titleLines: ["Học cùng nhau"],
        description:
          "Thấy bạn học cùng bàn theo thời gian thực, không cần bật camera.",
        cta: "Tìm hiểu thêm",
      },
      {
        titleLines: ["Pomodoro &", "âm thanh nền"],
        description:
          "Nhịp Pomodoro 25/5 cùng tiếng mưa và gió thu dịu nhẹ mỗi ngày.",
        cta: "Tìm hiểu thêm",
      },
      {
        titleLines: ["Giữ chuỗi tập trung"],
        description:
          "Hoàn thành phiên học để tích lũy XP và theo dõi tiến độ mỗi tuần.",
        cta: "Tìm hiểu thêm",
      },
    ],
    preview: {
      title: "Thử ngồi vào bàn học",
      subtitle:
        "Chọn không gian, bật đồng hồ Pomodoro 25 phút và cảm nhận âm thanh nền trước khi tạo tài khoản.",
      demoBadge: "Bản xem trước minh họa",
      tablistAria: "Chọn không gian phòng học xem trước",
      modes: [
        { id: "focus", label: "Học 25p", seconds: 25 * 60 },
        { id: "short", label: "Nghỉ 5p", seconds: 5 * 60 },
        { id: "long", label: "Nghỉ 15p", seconds: 15 * 60 },
      ],
      startLabel: "Bắt đầu",
      pauseLabel: "Tạm dừng",
      resetLabel: "Đặt lại",
      soundOnLabel: "Đang bật âm nền",
      soundOffLabel: "Bật âm thanh nền",
      soundErrorLabel: "Trình duyệt chặn âm thanh",
      enterRoomGuest: "Vào phòng học miễn phí",
      enterRoomAuth: "Mở phòng học",
      privacyNote: "Không cần camera hay micro · Âm thanh chỉ phát khi bạn bật",
      finishedAnnouncement: "Đã hết giờ phiên xem trước.",
      rooms: {
        rainy: {
          subtitle: "Ánh đèn bàn ấm bên khung cửa kính nhòe mưa",
          ambienceLabel: "Tiếng mưa bên cửa sổ",
          seats: [
            { name: "Minh Quân", status: "Đang học", studying: true },
            { name: "Khánh Linh", status: "Đang học", studying: true },
            { name: "Gia Huy", status: "Nghỉ ngắn", studying: false },
          ],
        },
        library: {
          subtitle: "Góc thư viện tĩnh lặng nhìn ra ánh đèn thành phố",
          ambienceLabel: "Không gian thư viện đêm",
          seats: [
            { name: "Thanh Thảo", status: "Đang học", studying: true },
            { name: "Đức Anh", status: "Đang học", studying: true },
            { name: "Hoài Nam", status: "Đang học", studying: true },
          ],
        },
        autumn: {
          subtitle: "Nắng chiều vàng dịu và tiếng gió qua tán lá",
          ambienceLabel: "Gió thu qua tán lá",
          seats: [
            { name: "Ngọc Mai", status: "Đang học", studying: true },
            { name: "Tuấn Kiệt", status: "Nghỉ ngắn", studying: false },
            { name: "Phương Vy", status: "Đang học", studying: true },
          ],
        },
        sunset: {
          subtitle: "Chiều hoàng hôn thoáng đãng và tiếng sóng dịu êm",
          ambienceLabel: "Tiếng sóng hoàng hôn",
          seats: [
            { name: "Bảo Trâm", status: "Đang học", studying: true },
            { name: "Nhật Minh", status: "Đang học", studying: true },
            { name: "Hà My", status: "Nghỉ ngắn", studying: false },
          ],
        },
      },
    },
    faq: {
      title: "Sẵn sàng cho phiên học tiếp theo?",
      subtitle:
        "Mở một phòng công khai để học ngay hoặc tạo phòng riêng gửi mã mời cho nhóm bạn.",
      ctaGuest: "Tạo tài khoản miễn phí",
      ctaAuth: "Vào phòng học",
      trustNote: "Miễn phí hoàn toàn · Không yêu cầu camera hoặc micro",
      heading: "Câu hỏi thường gặp",
      items: [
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
          question: "Âm thanh nền có tự động phát khi mở trang không?",
          answer:
            "Không bao giờ. Âm thanh được tổng hợp trực tiếp trên trình duyệt mà không cần tải file ngoài, luôn tắt mặc định và chỉ phát khi bạn chủ động bấm bật.",
        },
        {
          question: "Tôi có thể tạo phòng học riêng cho nhóm bạn không?",
          answer:
            "Có. Mỗi tài khoản có thể tạo tối đa hai phòng riêng và gửi mã mời cho bạn bè nhập để xem trước không gian rồi cùng vào bàn học.",
        },
      ],
    },
    footer: {
      tagline:
        "Không gian phòng học trực tuyến ấm cúng để duy trì nhịp tập trung mỗi ngày cùng bạn bè.",
      exploreHeading: "Khám phá",
      appHeading: "Ứng dụng",
      backToTop: "Về đầu trang",
      exploreLinks: [
        { label: "Không gian", href: "#partners" },
        { label: "Thử phòng", href: "#preview" },
        { label: "Tính năng", href: "#services" },
        { label: "Hỏi đáp", href: "#faq" },
      ],
      appLinksGuest: [
        { label: "Tạo tài khoản", to: "/register" },
        { label: "Đăng nhập", to: "/login" },
        { label: "Khám phá phòng", to: "/rooms" },
      ],
      appLinksAuth: [
        { label: "Khám phá phòng", to: "/rooms" },
        { label: "Phòng riêng của tôi", to: "/my-rooms" },
        { label: "Hồ sơ học tập", to: "/profile" },
      ],
      copyright: "© 2026 Focoya · Học tập tĩnh lặng, không xao nhãng.",
    },
  },
  en: {
    skipToContent: "Skip to main content",
    langLabel: "English",
    langToggleAria: "Switch to Vietnamese",
    nav: [
      { type: "anchor", label: "Spaces", href: "#partners" },
      { type: "anchor", label: "Live demo", href: "#preview" },
      { type: "anchor", label: "Features", href: "#services" },
      {
        type: "auth",
        labelGuest: "Sign in",
        toGuest: "/login",
        labelAuth: "Profile",
        toAuth: "/profile",
      },
    ],
    ctaPillGuest: "Join Free",
    ctaPillAuth: "Open App",
    heroLine1: "Calm Focus",
    heroLine2: "for Study Days.",
    heroAriaLabel: "Calm Focus for Study Days.",
    heroActionGuest: "Start Studying",
    heroActionAuth: "Enter Rooms",
    heroParagraph:
      "Focoya helps you stay on track every day with cozy virtual study rooms, Pomodoro focus cycles and live peer presence.",
    modeLabel: "Rain sound",
    modeOn: "On",
    modeOff: "Off",
    audioErrorLabel: "Audio blocked by browser",
    partnersTitle: "Study Spaces",
    partnersParagraph:
      "Pick a study atmosphere that fits your mood, from a rainy café to a quiet midnight library. Every room is ready for focused sessions with peers.",
    partnersLinkGuest: "Explore Rooms",
    partnersLinkAuth: "Explore Rooms",
    servicesTitle: "How can Focoya help?",
    servicesParagraph:
      "From real-time study rooms to Pomodoro timers and progress tracking, Focoya gives you the calm structure to stay focused and build lasting habits.",
    servicesLinkGuest: "Get Started",
    servicesLinkAuth: "Enter Rooms",
    cards: [
      {
        titleLines: ["Live study presence"],
        description:
          "See peers studying or taking breaks in real time, with quiet company and no cameras.",
        cta: "Learn more",
      },
      {
        titleLines: ["Pomodoro &", "ambient sound"],
        description:
          "Flexible 25/5 focus cycles paired with browser-crafted rain, library and forest ambience.",
        cta: "Learn more",
      },
      {
        titleLines: ["Steady study habits"],
        description:
          "Finish each session to earn XP, level up your profile and track weekly focus time.",
        cta: "Learn more",
      },
    ],
    preview: {
      title: "Try a study desk",
      subtitle:
        "Pick a scene, start a 25-minute Pomodoro timer and test browser-crafted ambience before signing up.",
      demoBadge: "Interactive preview",
      tablistAria: "Choose study room preview scene",
      modes: [
        { id: "focus", label: "Focus 25m", seconds: 25 * 60 },
        { id: "short", label: "Break 5m", seconds: 5 * 60 },
        { id: "long", label: "Long 15m", seconds: 15 * 60 },
      ],
      startLabel: "Start",
      pauseLabel: "Pause",
      resetLabel: "Reset",
      soundOnLabel: "Ambience on",
      soundOffLabel: "Play ambience",
      soundErrorLabel: "Audio blocked by browser",
      enterRoomGuest: "Join free",
      enterRoomAuth: "Open rooms",
      privacyNote: "No camera or mic · Sound plays only when you enable it",
      finishedAnnouncement: "Preview timer completed.",
      rooms: {
        rainy: {
          subtitle: "Warm desk lamp beside rain-streaked glass",
          ambienceLabel: "Rain by the window",
          seats: [
            { name: "Minh Quân", status: "Studying", studying: true },
            { name: "Khánh Linh", status: "Studying", studying: true },
            { name: "Gia Huy", status: "Break", studying: false },
          ],
        },
        library: {
          subtitle: "Quiet late-night desk overlooking city lights",
          ambienceLabel: "Midnight library calm",
          seats: [
            { name: "Thanh Thảo", status: "Studying", studying: true },
            { name: "Đức Anh", status: "Studying", studying: true },
            { name: "Hoài Nam", status: "Studying", studying: true },
          ],
        },
        autumn: {
          subtitle: "Soft afternoon glow and breeze through leaves",
          ambienceLabel: "Autumn breeze",
          seats: [
            { name: "Ngọc Mai", status: "Studying", studying: true },
            { name: "Tuấn Kiệt", status: "Break", studying: false },
            { name: "Phương Vy", status: "Studying", studying: true },
          ],
        },
        sunset: {
          subtitle: "Open sunset sky and gentle ocean waves",
          ambienceLabel: "Sunset waves",
          seats: [
            { name: "Bảo Trâm", status: "Studying", studying: true },
            { name: "Nhật Minh", status: "Studying", studying: true },
            { name: "Hà My", status: "Break", studying: false },
          ],
        },
      },
    },
    faq: {
      title: "Ready for your next session?",
      subtitle:
        "Step into a public study room right away or create a private room with an invite code.",
      ctaGuest: "Create free account",
      ctaAuth: "Enter rooms",
      trustNote: "Completely free · No camera or microphone required",
      heading: "Frequently asked questions",
      items: [
        {
          question: "Is Focoya free to use?",
          answer:
            "Yes, completely free. You can join every public study room, create private rooms with invite codes, use the Pomodoro timer and play ambient sounds with no hidden tiers.",
        },
        {
          question: "Do I need to turn on a camera or microphone?",
          answer:
            "Never. Focoya shares only display names, avatars, study status and short text chat so you feel accompanied while keeping full privacy.",
        },
        {
          question: "Does ambient sound autoplay when opening a page?",
          answer:
            "Never. Audio is synthesized directly in the browser with no external media downloads, stays muted by default and starts only when you click play.",
        },
        {
          question: "Can I create a private room for friends?",
          answer:
            "Yes. Every account can create up to two private rooms and share an invite code so friends can preview the space and study together.",
        },
      ],
    },
    footer: {
      tagline:
        "Cozy virtual study rooms built to help you stay focused every day alongside peers.",
      exploreHeading: "Explore",
      appHeading: "Application",
      backToTop: "Back to top",
      exploreLinks: [
        { label: "Spaces", href: "#partners" },
        { label: "Live demo", href: "#preview" },
        { label: "Features", href: "#services" },
        { label: "FAQ", href: "#faq" },
      ],
      appLinksGuest: [
        { label: "Create account", to: "/register" },
        { label: "Sign in", to: "/login" },
        { label: "Explore rooms", to: "/rooms" },
      ],
      appLinksAuth: [
        { label: "Explore rooms", to: "/rooms" },
        { label: "My private rooms", to: "/my-rooms" },
        { label: "Study profile", to: "/profile" },
      ],
      copyright: "© 2026 Focoya · Calm study rooms without distractions.",
    },
  },
};
