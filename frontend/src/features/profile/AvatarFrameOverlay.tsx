import { useId } from "react";

export function AvatarFrameOverlay({ frameCode }: { frameCode: string }) {
  const uid = useId().replace(/:/g, "");

  switch (frameCode) {
    case "f1":
      // Viền xanh Focoya: vòng đôi xanh dương + 4 điểm kim cương sắc nét
      return (
        <svg className="avatar-framed__overlay" viewBox="0 0 120 120" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-g`} x1="14" y1="14" x2="106" y2="106" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#93c5fd" />
              <stop offset="50%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#60a5fa" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="60" r="49.5" stroke={`url(#${uid}-g)`} strokeWidth="3.2" />
          <circle cx="60" cy="60" r="53.5" stroke="#93c5fd" strokeOpacity="0.45" strokeWidth="1.2" strokeDasharray="6 6" />
          <path d="M60 4.5 L63.5 9.5 L60 14.5 L56.5 9.5 Z" fill="#dbeafe" stroke="#1d4ed8" strokeWidth="1.2" />
          <path d="M60 105.5 L63 110 L60 114.5 L57 110 Z" fill="#93c5fd" stroke="#1d4ed8" strokeWidth="1" />
          <circle cx="10" cy="60" r="2.4" fill="#bfdbfe" />
          <circle cx="110" cy="60" r="2.4" fill="#bfdbfe" />
        </svg>
      );

    case "f2":
      // Cà phê ấm: vòng caramel kem kép + hạt cà phê góc dưới + làn hơi ấm góc trên
      return (
        <svg className="avatar-framed__overlay" viewBox="0 0 120 120" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-g`} x1="12" y1="12" x2="108" y2="108" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="50%" stopColor="#b45309" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="60" r="49.5" stroke={`url(#${uid}-g)`} strokeWidth="3.6" />
          <circle cx="60" cy="60" r="53.5" stroke="#fef3c7" strokeOpacity="0.5" strokeWidth="1.2" />
          {/* Làn hơi cà phê góc trên trái */}
          <path d="M22 25 C19 20 23 16 20 11" stroke="#fef3c7" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.85" />
          <path d="M28 21 C26 17 29 14 27 10" stroke="#fde68a" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.7" />
          {/* Hạt cà phê đôi góc dưới phải */}
          <g transform="translate(94 93) rotate(-25)">
            <ellipse cx="0" cy="0" rx="6.5" ry="4.5" fill="#78350f" stroke="#fde68a" strokeWidth="1.3" />
            <path d="M-4.5 0 C-1.5 -1.4 1.5 1.4 4.5 0" stroke="#fef3c7" strokeWidth="1.1" strokeLinecap="round" />
          </g>
          <circle cx="24" cy="96" r="2.2" fill="#fde68a" />
          <circle cx="98" cy="24" r="2" fill="#fcd34d" />
        </svg>
      );

    case "f3":
      // Cánh hoa anh đào: vòng hồng phấn + cụm hoa anh đào 5 cánh góc trên phải & cánh rơi góc dưới trái
      return (
        <svg className="avatar-framed__overlay" viewBox="0 0 120 120" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-g`} x1="15" y1="15" x2="105" y2="105" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fbcfe8" />
              <stop offset="50%" stopColor="#f472b6" />
              <stop offset="100%" stopColor="#ec4899" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="60" r="49.5" stroke={`url(#${uid}-g)`} strokeWidth="3.4" />
          <circle cx="60" cy="60" r="53.5" stroke="#fbcfe8" strokeOpacity="0.45" strokeWidth="1.1" />
          {/* Bông hoa anh đào chính (góc trên phải) */}
          <g transform="translate(95 25)">
            <ellipse cx="0" cy="-7" rx="3.4" ry="5.5" fill="#fbcfe8" stroke="#ec4899" strokeWidth="0.9" />
            <ellipse cx="6.7" cy="-2.2" rx="3.4" ry="5.5" transform="rotate(72 6.7 -2.2)" fill="#f9a8d4" stroke="#ec4899" strokeWidth="0.9" />
            <ellipse cx="4.1" cy="5.7" rx="3.4" ry="5.5" transform="rotate(144 4.1 5.7)" fill="#fbcfe8" stroke="#ec4899" strokeWidth="0.9" />
            <ellipse cx="-4.1" cy="5.7" rx="3.4" ry="5.5" transform="rotate(216 -4.1 5.7)" fill="#f9a8d4" stroke="#ec4899" strokeWidth="0.9" />
            <ellipse cx="-6.7" cy="-2.2" rx="3.4" ry="5.5" transform="rotate(288 -6.7 -2.2)" fill="#fbcfe8" stroke="#ec4899" strokeWidth="0.9" />
            <circle cx="0" cy="0" r="2.6" fill="#fef08a" stroke="#f59e0b" strokeWidth="0.8" />
          </g>
          {/* Hoa nhỏ góc dưới trái */}
          <g transform="translate(23 93) scale(0.72)">
            <ellipse cx="0" cy="-7" rx="3.4" ry="5.5" fill="#fbcfe8" stroke="#ec4899" strokeWidth="1" />
            <ellipse cx="6.7" cy="-2.2" rx="3.4" ry="5.5" transform="rotate(72 6.7 -2.2)" fill="#f9a8d4" stroke="#ec4899" strokeWidth="1" />
            <ellipse cx="4.1" cy="5.7" rx="3.4" ry="5.5" transform="rotate(144 4.1 5.7)" fill="#fbcfe8" stroke="#ec4899" strokeWidth="1" />
            <ellipse cx="-4.1" cy="5.7" rx="3.4" ry="5.5" transform="rotate(216 -4.1 5.7)" fill="#f9a8d4" stroke="#ec4899" strokeWidth="1" />
            <ellipse cx="-6.7" cy="-2.2" rx="3.4" ry="5.5" transform="rotate(288 -6.7 -2.2)" fill="#fbcfe8" stroke="#ec4899" strokeWidth="1" />
            <circle cx="0" cy="0" r="2.6" fill="#fef08a" />
          </g>
          {/* Cánh hoa rơi nhẹ */}
          <path d="M18 32 C14 28 19 21 24 25 C25 29 21 33 18 32 Z" fill="#fbcfe8" />
          <path d="M101 88 C97 85 102 79 106 83 C107 86 104 89 101 88 Z" fill="#f9a8d4" />
        </svg>
      );

    case "f4":
      // Rừng thu lá đỏ: vòng hổ phách + lá phong mùa thu góc trên trái và dưới phải
      return (
        <svg className="avatar-framed__overlay" viewBox="0 0 120 120" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-g`} x1="14" y1="14" x2="106" y2="106" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="50%" stopColor="#ea580c" />
              <stop offset="100%" stopColor="#b91c1c" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="60" r="49.5" stroke={`url(#${uid}-g)`} strokeWidth="3.5" />
          <circle cx="60" cy="60" r="53.5" stroke="#fdba74" strokeOpacity="0.45" strokeWidth="1.2" />
          {/* Lá phong lớn góc trên trái */}
          <g transform="translate(24 24) rotate(-32)">
            <path
              d="M0 -11 L3 -4 L10 -5 L5 1 L8 7 L0 4 L-8 7 L-5 1 L-10 -5 L-3 -4 Z"
              fill="#ea580c"
              stroke="#fef08a"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
            <path d="M0 4 L0 10" stroke="#fde68a" strokeWidth="1.3" strokeLinecap="round" />
          </g>
          {/* Lá vàng nhỏ góc dưới phải */}
          <g transform="translate(96 95) rotate(145) scale(0.78)">
            <path
              d="M0 -11 L3 -4 L10 -5 L5 1 L8 7 L0 4 L-8 7 L-5 1 L-10 -5 L-3 -4 Z"
              fill="#f59e0b"
              stroke="#fffbeb"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
          </g>
          <circle cx="96" cy="24" r="2.4" fill="#fbbf24" />
          <circle cx="24" cy="96" r="2" fill="#fb923c" />
        </svg>
      );

    case "f5":
      // Đêm sao tĩnh lặng: vòng chàm tím + trăng khuyết góc trên trái + sao 4 cánh lấp lánh
      return (
        <svg className="avatar-framed__overlay" viewBox="0 0 120 120" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-g`} x1="12" y1="12" x2="108" y2="108" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#6366f1" />
              <stop offset="100%" stopColor="#312e81" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="60" r="49.5" stroke={`url(#${uid}-g)`} strokeWidth="3.5" />
          <circle cx="60" cy="60" r="53.5" stroke="#a5b4fc" strokeOpacity="0.45" strokeWidth="1.1" />
          {/* Trăng khuyết góc trên trái */}
          <path
            d="M27 14 A10 10 0 1 0 36 28 A7.5 7.5 0 1 1 27 14 Z"
            fill="#fef08a"
            stroke="#f59e0b"
            strokeWidth="0.9"
          />
          {/* Sao 4 cánh lớn góc dưới phải */}
          <path
            className="avatar-framed__twinkle"
            d="M96 86 L98.3 93.2 L105.5 95.5 L98.3 97.8 L96 105 L93.7 97.8 L86.5 95.5 L93.7 93.2 Z"
            fill="#e0f2fe"
          />
          {/* Sao nhỏ góc trên phải & dưới trái */}
          <path
            className="avatar-framed__twinkle avatar-framed__twinkle--delay"
            d="M98 20 L99.3 24.2 L103.5 25.5 L99.3 26.8 L98 31 L96.7 26.8 L92.5 25.5 L96.7 24.2 Z"
            fill="#c7d2fe"
          />
          <circle cx="20" cy="90" r="2.2" fill="#bae6fd" />
          <circle cx="108" cy="56" r="1.8" fill="#fef08a" />
        </svg>
      );

    case "f6":
      // Vầng hào quang vàng (Legendary): vòng nguyệt quế vàng kim + đỉnh sao vương miện
      return (
        <svg className="avatar-framed__overlay" viewBox="0 0 120 120" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-g`} x1="12" y1="8" x2="108" y2="112" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="45%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="60" r="49.5" stroke={`url(#${uid}-g)`} strokeWidth="3.8" />
          <circle cx="60" cy="60" r="54" stroke="#fef08a" strokeOpacity="0.55" strokeWidth="1.2" />
          {/* Cành nguyệt quế trái & phải */}
          <path d="M11 72 C6 58 8 42 16 30" stroke="#fde047" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M9 62 L3 58 M8 50 L2 47 M11 39 L6 35" stroke="#fef08a" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M109 72 C114 58 112 42 104 30" stroke="#fde047" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M111 62 L117 58 M112 50 L118 47 M109 39 L114 35" stroke="#fef08a" strokeWidth="1.9" strokeLinecap="round" />
          {/* Ngôi sao đỉnh trên */}
          <path
            className="avatar-framed__twinkle"
            d="M60 1.5 L62.8 8.5 L70 11 L62.8 13.5 L60 20.5 L57.2 13.5 L50 11 L57.2 8.5 Z"
            fill="#fef08a"
            stroke="#b45309"
            strokeWidth="0.9"
          />
          {/* Điểm ngọc dưới đáy */}
          <path d="M60 105 L64 110 L60 115 L56 110 Z" fill="#fde047" stroke="#b45309" strokeWidth="1" />
        </svg>
      );

    case "f7":
      // Tinh vân cực quang (Legendary): vòng cực quang + quỹ đạo hành tinh nghiêng + tinh tú phát sáng
      return (
        <svg className="avatar-framed__overlay" viewBox="0 0 120 120" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-g`} x1="10" y1="10" x2="110" y2="110" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#22d3ee" />
              <stop offset="35%" stopColor="#818cf8" />
              <stop offset="70%" stopColor="#c084fc" />
              <stop offset="100%" stopColor="#34d399" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="60" r="49.5" stroke={`url(#${uid}-g)`} strokeWidth="3.8" />
          {/* Vòng quỹ đạo nghiêng */}
          <ellipse
            cx="60"
            cy="60"
            rx="57"
            ry="20"
            transform="rotate(-24 60 60)"
            stroke={`url(#${uid}-g)`}
            strokeWidth="2.1"
            strokeOpacity="0.9"
          />
          {/* Các hành tinh / sao sáng trên quỹ đạo */}
          <circle cx="15" cy="79" r="4.2" fill="#34d399" stroke="#ecfdf5" strokeWidth="1.2" />
          <circle cx="105" cy="41" r="3.6" fill="#22d3ee" stroke="#ecfeff" strokeWidth="1.2" />
          <path
            className="avatar-framed__twinkle"
            d="M25 18 L27 23 L32 25 L27 27 L25 32 L23 27 L18 25 L23 23 Z"
            fill="#e0e7ff"
          />
          <path
            className="avatar-framed__twinkle avatar-framed__twinkle--delay"
            d="M95 88 L96.6 92 L100.5 93.5 L96.6 95 L95 99 L93.4 95 L89.5 93.5 L93.4 92 Z"
            fill="#a7f3d0"
          />
        </svg>
      );

    default:
      return null;
  }
}
