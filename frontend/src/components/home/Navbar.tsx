import { useEffect, useRef, useState, useSyncExternalStore, type FocusEvent, type MouseEvent } from "react";
import { Link } from "react-router";
import { getSession, subscribeSession } from "@/auth/session";
import { ROOM_SHOWCASE_ITEMS } from "@/data/homeData";
import { FocoyaLogo } from "./FocoyaLogo";
import { MagneticButton } from "./MagneticButton";

interface NavbarProps {
  activeRoomId: string;
  onSelectRoomAndScroll: (roomId: string) => void;
  onScrollToSection: (hash: string) => void;
  onDrawerOpenChange: (open: boolean) => void;
}

const NAV_ITEMS = [
  { href: "#spaces", id: "spaces", label: "Không gian", hasPreview: true },
  { href: "#workbench", id: "workbench", label: "Bàn thử", hasPreview: false },
  { href: "#features", id: "features", label: "Trải nghiệm", hasPreview: false },
  { href: "#how-it-works", id: "how-it-works", label: "Cách học", hasPreview: false },
];

export function Navbar({
  activeRoomId,
  onSelectRoomAndScroll,
  onScrollToSection,
  onDrawerOpenChange,
}: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string>("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [isDark, setIsDark] = useState(() =>
    typeof document !== "undefined"
      ? document.documentElement.getAttribute("data-theme") === "dark"
      : true,
  );

  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const session = useSyncExternalStore(subscribeSession, getSession);
  const isAuthenticated = session.status === "authenticated";
  const primaryTo = isAuthenticated ? "/rooms" : "/register";
  const primaryLabel = isAuthenticated ? "Vào phòng học" : "Bắt đầu học";

  useEffect(() => {
    const updateScroll = () => setScrolled(window.scrollY > 40);
    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    return () => window.removeEventListener("scroll", updateScroll);
  }, []);

  useEffect(() => {
    const sectionIds = NAV_ITEMS.map((item) => item.id);
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length > 0) {
          setActiveSectionId(visible[0].target.id);
        } else if (window.scrollY < 320) {
          setActiveSectionId("");
        }
      },
      { rootMargin: "-30% 0px -45% 0px", threshold: [0.1, 0.35, 0.6] },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    onDrawerOpenChange(menuOpen);
    document.body.classList.toggle("menu-open", menuOpen);
    if (menuOpen) {
      drawerCloseRef.current?.focus();
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (previewOpen) setPreviewOpen(false);
        if (menuOpen) {
          setMenuOpen(false);
          menuButtonRef.current?.focus();
        }
        return;
      }

      if (menuOpen && event.key === "Tab" && drawerRef.current) {
        const focusables = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.classList.remove("menu-open");
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen, onDrawerOpenChange, previewOpen]);

  function closeMenu(restoreFocus = true) {
    setMenuOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => menuButtonRef.current?.focus());
    }
  }

  function handleAnchorClick(event: MouseEvent<HTMLAnchorElement>, href: string, fromDrawer = false) {
    event.preventDefault();
    setPreviewOpen(false);
    if (fromDrawer) {
      setMenuOpen(false);
    }
    onScrollToSection(href);
  }

  function handlePreviewBlur(event: FocusEvent<HTMLLIElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setPreviewOpen(false);
    }
  }

  function toggleTheme() {
    const root = document.documentElement;
    const nextDark = root.getAttribute("data-theme") !== "dark";
    if (nextDark) {
      root.setAttribute("data-theme", "dark");
      localStorage.setItem("theme", "dark");
    } else {
      root.removeAttribute("data-theme");
      localStorage.setItem("theme", "light");
    }
    setIsDark(nextDark);
  }

  const themeLabel = isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối";

  return (
    <>
      <header className={`landing-header${scrolled ? " landing-header--scrolled" : ""}`}>
        <nav className="landing-nav landing-shell" aria-label="Điều hướng chính">
          <Link to="/" className="landing-logo-link" aria-label="Focoya, về đầu trang">
            <FocoyaLogo />
          </Link>

          <ul className="landing-nav-links">
            {NAV_ITEMS.map((item) => {
              const isCurrent = activeSectionId === item.id;
              return item.hasPreview ? (
                <li
                  key={item.href}
                  className="landing-nav-preview-wrap"
                  onMouseEnter={() => setPreviewOpen(true)}
                  onMouseLeave={() => setPreviewOpen(false)}
                  onBlur={handlePreviewBlur}
                >
                  <a
                    href={item.href}
                    aria-expanded={previewOpen}
                    aria-current={isCurrent ? "location" : undefined}
                    onFocus={() => setPreviewOpen(true)}
                    onClick={(event) => handleAnchorClick(event, item.href)}
                  >
                    {item.label}
                  </a>

                  {previewOpen ? (
                    <div
                      className="landing-nav-mega"
                      role="region"
                      aria-label="Mở nhanh bốn phòng học trên bàn thử"
                    >
                      <div className="landing-nav-mega-grid">
                        {ROOM_SHOWCASE_ITEMS.map((room) => (
                          <button
                            key={room.id}
                            type="button"
                            className={`landing-nav-mega-item${room.id === activeRoomId ? " landing-nav-mega-item--active" : ""}`}
                            onClick={() => {
                              setPreviewOpen(false);
                              onSelectRoomAndScroll(room.id);
                            }}
                          >
                            <img
                              src={room.image}
                              alt=""
                              width={256}
                              height={160}
                              className="landing-nav-mega-thumb"
                              decoding="async"
                            />
                            <span className="landing-nav-mega-name">{room.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </li>
              ) : (
                <li key={item.href}>
                  <a
                    href={item.href}
                    aria-current={isCurrent ? "location" : undefined}
                    onClick={(event) => handleAnchorClick(event, item.href)}
                  >
                    {item.label}
                  </a>
                </li>
              );
            })}
          </ul>

          <div className="landing-nav-actions">
            {!isAuthenticated ? (
              <Link to="/login" className="landing-nav-mobile-login">
                Đăng nhập
              </Link>
            ) : null}

            <button
              type="button"
              className="landing-theme-btn"
              onClick={toggleTheme}
              aria-pressed={isDark}
              aria-label={themeLabel}
              title={themeLabel}
            >
              {isDark ? (
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364-.707-.707M6.343 6.343l-.707-.707m12.728 0-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" />
                </svg>
              ) : (
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 0 1 8.646 3.646 9.003 9.003 0 1 0 20.354 15.354Z" />
                </svg>
              )}
            </button>

            {!isAuthenticated ? (
              <Link to="/login" className="landing-nav-login">
                Đăng nhập
              </Link>
            ) : null}

            <MagneticButton to={primaryTo} className="landing-nav-cta" strength={0.22}>
              {primaryLabel}
            </MagneticButton>

            <button
              ref={menuButtonRef}
              type="button"
              className="landing-menu-btn"
              aria-label="Mở menu điều hướng"
              aria-expanded={menuOpen}
              aria-controls="landingMobileDrawer"
              onClick={() => setMenuOpen(true)}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <line x1="4" y1="7" x2="20" y2="7" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="17" x2="20" y2="17" />
              </svg>
            </button>
          </div>
        </nav>
      </header>

      <div
        ref={drawerRef}
        id="landingMobileDrawer"
        className="landing-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Menu điều hướng"
        hidden={!menuOpen}
      >
        <div>
          <div className="landing-drawer-top">
            <Link to="/" className="landing-logo-link" onClick={() => closeMenu(false)} aria-label="Focoya, về đầu trang">
              <FocoyaLogo />
            </Link>
            <button
              ref={drawerCloseRef}
              type="button"
              className="landing-drawer-close"
              aria-label="Đóng menu điều hướng"
              onClick={() => closeMenu(true)}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <ul className="landing-drawer-links">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  onClick={(event) => handleAnchorClick(event, item.href, true)}
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div className="landing-drawer-actions">
          {!isAuthenticated ? (
            <Link to="/login" className="landing-drawer-secondary" onClick={() => closeMenu(false)}>
              Đăng nhập
            </Link>
          ) : null}
          <Link to={primaryTo} className="landing-cta-primary" onClick={() => closeMenu(false)}>
            {primaryLabel}
          </Link>
        </div>
      </div>
    </>
  );
}
