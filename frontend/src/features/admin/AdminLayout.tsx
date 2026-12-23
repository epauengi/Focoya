import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, NavLink, Outlet, useNavigate, useOutletContext } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Award,
  DoorOpen,
  Gamepad2,
  LayoutDashboard,
  LogOut,
  Music2,
  ScrollText,
  Shirt,
  Trees,
  Users,
} from "lucide-react";
import { getSession, logout, subscribeSession } from "@/auth/session";
import { FocoyaMark } from "@/components/home/FocoyaLogo";
import { adminOverviewQuery } from "./adminQueries";
import "./admin.css";

export type AdminOutletContext = {
  notify: (message: string, tone?: "ok" | "error") => void;
  currentUserId: string;
};

export function useAdminContext() {
  return useOutletContext<AdminOutletContext>();
}

export function AdminLayout() {
  const { user } = useSyncExternalStore(subscribeSession, getSession);
  const navigate = useNavigate();
  const [toast, setToast] = useState<{ message: string; tone: "ok" | "error" } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { data: overview } = useQuery(adminOverviewQuery(7));

  const notify = useCallback((message: string, tone: "ok" | "error" = "ok") => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast({ message, tone });
    timerRef.current = setTimeout(() => setToast(null), 3600);
  }, []);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const rejectedCount = overview?.alerts.rejectedWishesCount ?? 0;

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link to="/admin" className="admin-brand" aria-label="Focoya Quản trị">
          <FocoyaMark size={26} className="admin-brand-mark" />
          <div>
            <span>Focoya</span>
            <span className="admin-brand-sub">Quản trị hệ thống</span>
          </div>
        </Link>

        <nav className="admin-nav" aria-label="Điều hướng quản trị">
          <NavLink to="/admin" end className="admin-nav-link">
            <LayoutDashboard size={17} aria-hidden="true" />
            <span>Tổng quan</span>
          </NavLink>
          <NavLink to="/admin/users" className="admin-nav-link">
            <Users size={17} aria-hidden="true" />
            <span>Người dùng</span>
          </NavLink>
          <NavLink to="/admin/rooms" className="admin-nav-link">
            <DoorOpen size={17} aria-hidden="true" />
            <span>Phòng học</span>
          </NavLink>
          <NavLink to="/admin/wishes" className="admin-nav-link">
            <Trees size={17} aria-hidden="true" />
            <span>Cây điều ước</span>
            {rejectedCount > 0 && <span className="admin-nav-badge">{rejectedCount}</span>}
          </NavLink>
          <NavLink to="/admin/shop" className="admin-nav-link">
            <Shirt size={17} aria-hidden="true" />
            <span>Tủ đồ và Xu</span>
          </NavLink>
          <NavLink to="/admin/gamification" className="admin-nav-link">
            <Award size={17} aria-hidden="true" />
            <span>Huy hiệu và phiên</span>
          </NavLink>
          <NavLink to="/admin/games" className="admin-nav-link">
            <Gamepad2 size={17} aria-hidden="true" />
            <span>Giải trí trực tiếp</span>
          </NavLink>
          <NavLink to="/admin/media" className="admin-nav-link">
            <Music2 size={17} aria-hidden="true" />
            <span>Kho nhạc</span>
          </NavLink>
          <NavLink to="/admin/audit" className="admin-nav-link">
            <ScrollText size={17} aria-hidden="true" />
            <span>Nhật ký kiểm toán</span>
          </NavLink>
        </nav>

        <div className="admin-sidebar-footer">
          <div className="admin-actor">
            <strong>{user?.displayName ?? "Quản trị viên"}</strong>
            <small>{user?.email}</small>
          </div>
          <Link to="/rooms" className="admin-btn" style={{ justifyContent: "flex-start" }}>
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Quay lại Focoya</span>
          </Link>
          <button
            type="button"
            className="admin-btn admin-btn--danger"
            style={{ justifyContent: "flex-start" }}
            onClick={() => {
              logout();
              navigate("/login", { replace: true });
            }}
          >
            <LogOut size={15} aria-hidden="true" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <Outlet context={{ notify, currentUserId: user?.id ?? "" } satisfies AdminOutletContext} />
      </main>

      {toast && (
        <div
          role={toast.tone === "error" ? "alert" : "status"}
          className={`admin-toast${toast.tone === "error" ? " admin-toast--error" : ""}`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
