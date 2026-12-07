import React from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import { FocoyaMark } from "@/components/home/FocoyaLogo";
import "@/styles/auth.css";

interface AuthLayoutProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

const SHOWCASE_SCENES = [
  { src: "/room-assets/rainy.jpg", label: "Cửa sổ mưa" },
  { src: "/room-assets/midnight.png", label: "Thư viện đêm" },
  { src: "/room-assets/autumn.png", label: "Rừng thu" },
];

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  title,
  subtitle,
  children,
}) => {
  return (
    <main className="auth-container">
      <div className="auth-shell">
        <aside className="auth-showcase" aria-hidden="true">
          <img
            src="/room-assets/midnight.png"
            alt=""
            className="auth-showcase-bg"
          />
          <div className="auth-showcase-scrim" />
          <div className="auth-showcase-inner">
            <Link to="/" className="auth-showcase-brand" tabIndex={-1}>
              <FocoyaMark size={28} className="auth-showcase-mark" />
              <span>Focoya</span>
            </Link>

            <div className="auth-showcase-body">
              <p className="auth-showcase-quote">
                Một góc yên tĩnh cho từng giờ tập trung.
              </p>
              <p className="auth-showcase-desc">
                Phòng học trực tuyến ấm cúng với đồng hồ Pomodoro, âm thanh nền dịu nhẹ và bạn học đồng hành mỗi ngày.
              </p>
              <div className="auth-showcase-scenes">
                {SHOWCASE_SCENES.map((scene) => (
                  <div key={scene.src} className="auth-showcase-thumb">
                    <img src={scene.src} alt="" loading="lazy" />
                    <span>{scene.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </aside>

        <section className="auth-form-col">
          <Link to="/" className="auth-logo">
            <FocoyaMark size={28} className="auth-logo-mark" />
            <span>Focoya</span>
          </Link>

          <motion.div
            className="auth-card"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="auth-header">
              <h1 className="auth-title">{title}</h1>
              {subtitle && <p className="auth-subtitle">{subtitle}</p>}
            </div>
            {children}
          </motion.div>
        </section>
      </div>
    </main>
  );
};

export default AuthLayout;
