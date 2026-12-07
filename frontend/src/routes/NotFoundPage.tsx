import { Link } from "react-router";
import { Compass, Home } from "lucide-react";
import { motion } from "motion/react";
import { FocoyaMark } from "@/components/home/FocoyaLogo";

export function NotFoundPage() {
  return (
    <main
      className="min-h-[100svh] flex flex-col items-center justify-center p-6 text-center"
      style={{
        background: "#eef0fb url('/room-assets/bg.png') center / cover fixed",
        color: "#151b29",
        fontFamily: "var(--font-manrope)",
        colorScheme: "light",
      }}
    >
      <Link
        to="/"
        className="inline-flex items-center gap-2.5 text-[24px] font-extrabold tracking-tight text-[#151b29] no-underline mb-6"
      >
        <FocoyaMark size={28} className="text-[#1d4ed8]" />
        <span>Focoya</span>
      </Link>

      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-[440px] rounded-[22px] p-8 sm:p-10 border border-white/90 bg-white/88 backdrop-blur-xl shadow-[0_18px_48px_rgba(21,27,41,0.08)]"
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-4 grid place-items-center w-14 h-14 rounded-2xl bg-[#e5ecfc] text-[#1d4ed8]"
        >
          <Compass size={28} strokeWidth={1.75} />
        </div>
        <p className="text-sm font-semibold text-[#1d4ed8] mb-1">404</p>
        <h1
          className="text-[30px] font-medium leading-tight tracking-tight text-[#151b29] m-0"
          style={{ fontFamily: '"Newsreader", Georgia, serif' }}
        >
          Trang không tồn tại
        </h1>
        <p className="text-[14px] leading-relaxed text-[#4c566c] mt-3 mb-7">
          Đường dẫn có thể đã thay đổi hoặc không còn khả dụng. Bạn có thể quay về trang chủ hoặc tìm một phòng học mới.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-sm font-bold no-underline transition-colors"
          >
            <Home size={16} strokeWidth={2} aria-hidden="true" />
            <span>Về trang chủ</span>
          </Link>
          <Link
            to="/rooms"
            className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl border border-[#c4cfe3] bg-white hover:bg-[#eef3ff] text-[#151b29] text-sm font-bold no-underline transition-colors"
          >
            <Compass size={16} strokeWidth={2} aria-hidden="true" />
            <span>Khám phá phòng</span>
          </Link>
        </div>
      </motion.section>
    </main>
  );
}
