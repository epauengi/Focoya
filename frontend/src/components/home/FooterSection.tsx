import { useSyncExternalStore, type MouseEvent } from "react";
import { Link } from "react-router";
import { getSession, subscribeSession } from "@/auth/session";
import { FocoyaLogo } from "./FocoyaLogo";

interface FooterSectionProps {
  onScrollToSection: (hash: string) => void;
}

export function FooterSection({ onScrollToSection }: FooterSectionProps) {
  const session = useSyncExternalStore(subscribeSession, getSession);
  const isAuthenticated = session.status === "authenticated";

  function handleAnchor(event: MouseEvent<HTMLAnchorElement>, hash: string) {
    event.preventDefault();
    onScrollToSection(hash);
  }

  return (
    <footer className="landing-footer">
      <div className="landing-shell">
        <div className="landing-footer-grid">
          <div>
            <FocoyaLogo />
            <p className="landing-footer-tagline">
              Không gian phòng học trực tuyến ấm cúng để giữ nhịp tập trung mỗi ngày cùng bạn bè.
            </p>
          </div>

          <div>
            <h3 className="landing-footer-heading">Khám phá</h3>
            <ul className="landing-footer-links">
              <li>
                <a href="#spaces" onClick={(e) => handleAnchor(e, "#spaces")}>
                  Không gian phòng học
                </a>
              </li>
              <li>
                <a href="#workbench" onClick={(e) => handleAnchor(e, "#workbench")}>
                  Bàn học thử
                </a>
              </li>
              <li>
                <a href="#features" onClick={(e) => handleAnchor(e, "#features")}>
                  Trải nghiệm tập trung
                </a>
              </li>
              <li>
                <a href="#how-it-works" onClick={(e) => handleAnchor(e, "#how-it-works")}>
                  Cách học và hỏi đáp
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="landing-footer-heading">Ứng dụng</h3>
            <ul className="landing-footer-links">
              <li>
                <Link to={isAuthenticated ? "/rooms" : "/register"}>
                  {isAuthenticated ? "Vào phòng học trực tuyến" : "Mở phòng học miễn phí"}
                </Link>
              </li>
              {!isAuthenticated ? (
                <>
                  <li>
                    <Link to="/register">Tạo tài khoản mới</Link>
                  </li>
                  <li>
                    <Link to="/login">Đăng nhập tài khoản</Link>
                  </li>
                </>
              ) : (
                <li>
                  <Link to="/profile">Hồ sơ học tập</Link>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="landing-footer-bottom">
          <span>© {new Date().getFullYear()} Focoya.</span>
          <span>Miễn phí · Không yêu cầu camera hoặc micro.</span>
        </div>
      </div>
    </footer>
  );
}
