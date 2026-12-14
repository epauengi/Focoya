import React, { useEffect, useRef, useState } from "react";
import { useBackendReadiness } from "@/api/useBackendReadiness";
import { ensureBackendReady, isBackendReadinessFresh } from "@/api/backendReadiness";
import { BackendReadinessNotice } from "@/components/auth/BackendReadinessNotice";
import { useLocation, useNavigate } from "react-router";
import { login } from "@/auth/session";
import { AuthLayout } from "../../components/auth/authlayout";
import { InputField } from "../../components/auth/inputfield";
import { PrimaryButton } from "../../components/auth/primarybutton";
import { Checkbox } from "../../components/auth/checkbox";

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email ?? "");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const readiness = useBackendReadiness();
  const submitting = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting.current || readiness.status !== "ready") return;
    if (!isBackendReadinessFresh()) {
      void ensureBackendReady();
      return;
    }
    setErrorMessage("");

    // Kiểm tra trạng thái Empty state
    if (!email.trim() || !password.trim()) {
      setErrorMessage("Vui lòng nhập email và mật khẩu.");
      return;
    }

    // Trạng thái Loading state
    submitting.current = true;
    setIsLoading(true);
    try {
      if (!await ensureBackendReady() || !mounted.current) return;
      await login(email, password, rememberMe);
      if (!mounted.current) return;
      const from = location.state?.from;
      const target = typeof from === "string" && /^\/(rooms(?:\/|\?|$)|(?:my-rooms|profile)(?:\?|$)|dashboard$)/.test(from) ? from : "/rooms";
      navigate(target, { replace: true });
    } catch (error) {
      if (mounted.current) setErrorMessage(error instanceof Error ? error.message : "Đăng nhập thất bại. Vui lòng thử lại.");
    } finally {
      submitting.current = false;
      if (mounted.current) setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Đăng nhập"
      subtitle="Tiếp tục buổi học của bạn trên Focoya."
    >
      {/* Trạng thái Error state */}
      {location.state?.registered && <p className="auth-status-banner" role="status">Đăng ký thành công. Bạn có thể đăng nhập ngay.</p>}
      {errorMessage && <div className="auth-error-alert" role="alert">{errorMessage}</div>}

      <BackendReadinessNotice readiness={readiness} />
      <form onSubmit={handleSubmit} aria-busy={isLoading}>
        <InputField
          label="Email"
          id="email"
          type="email"
          placeholder="example@gmail.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={isLoading}
        />

        <InputField
          label="Mật khẩu"
          id="password"
          type="password"
          placeholder="••••••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={isLoading}
        />

        <div className="auth-row-between">
          <Checkbox
            label="Ghi nhớ đăng nhập"
            id="remember"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            disabled={isLoading}
          />
          <a href="/forgot-password" className="auth-link">
            Quên mật khẩu?
          </a>
        </div>

        <PrimaryButton type="submit" disabled={isLoading || readiness.status !== "ready"}>
          {isLoading ? "Đang đăng nhập…" : "Đăng nhập"}
        </PrimaryButton>

        <p className="auth-footer-text">
          Chưa có tài khoản?{" "}
          <a href="/register" className="auth-link">
            Đăng ký
          </a>
        </p>
      </form>
    </AuthLayout>
  );
};

export default LoginPage;
