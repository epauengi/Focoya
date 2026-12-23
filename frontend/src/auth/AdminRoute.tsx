import { useSyncExternalStore } from "react";
import { Link, Outlet } from "react-router";
import { ShieldAlert } from "lucide-react";
import { getSession, subscribeSession } from "./session";

export function AdminRoute() {
  const session = useSyncExternalStore(subscribeSession, getSession);
  if (session.user?.role !== "ADMIN") {
    return (
      <main
        style={{
          minHeight: "100svh",
          display: "grid",
          placeItems: "center",
          padding: "24px",
          background: "#f4f6fa",
          color: "#111c2e",
          fontFamily: "var(--font-manrope)",
        }}
      >
        <section
          role="alert"
          style={{
            maxWidth: "460px",
            width: "100%",
            background: "#ffffff",
            border: "1px solid #dce3ee",
            borderRadius: "14px",
            padding: "28px",
          }}
        >
          <ShieldAlert size={28} strokeWidth={1.8} color="#b91c1c" aria-hidden="true" />
          <h1
            style={{
              margin: "14px 0 8px",
              fontFamily: '"Newsreader", Georgia, serif',
              fontSize: "28px",
              fontWeight: 500,
              letterSpacing: "-0.02em",
            }}
          >
            Không có quyền truy cập
          </h1>
          <p style={{ margin: "0 0 20px", color: "#52627a", fontSize: "14px", lineHeight: 1.6 }}>
            Khu vực này chỉ dành cho tài khoản quản trị viên Focoya. Nếu bạn cần cấp quyền, hãy liên hệ trưởng nhóm phụ trách hệ thống.
          </p>
          <Link
            to="/dashboard"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              minHeight: "42px",
              padding: "0 18px",
              borderRadius: "10px",
              background: "#1d4ed8",
              color: "#ffffff",
              textDecoration: "none",
              fontWeight: 700,
              fontSize: "14px",
            }}
          >
            Quay về Dashboard
          </Link>
        </section>
      </main>
    );
  }
  return <Outlet />;
}
