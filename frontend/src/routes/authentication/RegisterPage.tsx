import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { useBackendReadiness } from '@/api/useBackendReadiness';
import { ensureBackendReady, isBackendReadinessFresh } from '@/api/backendReadiness';
import { BackendReadinessNotice } from '@/components/auth/BackendReadinessNotice';
import { Link, useNavigate } from 'react-router';
import { register } from '@/auth/session';
import { AuthLayout } from '@/components/auth/authlayout';
import { InputField } from '@/components/auth/inputfield';
import { Checkbox } from '@/components/auth/checkbox';
import { PrimaryButton } from '@/components/auth/primarybutton';
import '@/styles/auth.css';

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    agreeTerms: false,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const readiness = useBackendReadiness();
  const submitting = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [id]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting.current || readiness.status !== 'ready') return;
    if (!isBackendReadinessFresh()) {
      void ensureBackendReady();
      return;
    }
    setError('');

    if (formData.name.trim().length < 2 || formData.name.trim().length > 50) {
      setError('Họ và tên phải từ 2 đến 50 ký tự.');
      return;
    }
    if (formData.password.length < 8 || formData.password.length > 72 || !/[A-Za-z]/.test(formData.password) || !/[0-9]/.test(formData.password)) {
      setError('Mật khẩu phải từ 8 đến 72 ký tự, gồm ít nhất một chữ cái và một chữ số.');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    if (!formData.agreeTerms) {
      setError('Vui lòng đồng ý với điều khoản dịch vụ.');
      return;
    }

    submitting.current = true;
    setIsLoading(true);
    try {
      if (!await ensureBackendReady() || !mounted.current) return;
      await register(formData.name, formData.email, formData.password);
      if (!mounted.current) return;
      navigate('/login', { replace: true, state: { registered: true, email: formData.email.trim() } });
    } catch (error) {
      if (mounted.current) setError(error instanceof Error ? error.message : 'Đăng ký thất bại. Vui lòng thử lại.');
    } finally {
      submitting.current = false;
      if (mounted.current) setIsLoading(false);
    }
  };

  const hasLength = formData.password.length >= 8 && formData.password.length <= 72;
  const hasLetter = /[A-Za-z]/.test(formData.password);
  const hasDigit = /[0-9]/.test(formData.password);
  const passwordScore = (hasLength ? 1 : 0) + (hasLetter ? 1 : 0) + (hasDigit ? 1 : 0);

  return (
    <AuthLayout title="Tạo tài khoản" subtitle="Tạo tài khoản mới và nhận ngay 20.000 xu tân thủ để mở khóa nhân vật.">
      {error && <div className="auth-error-alert" role="alert">{error}</div>}

      <BackendReadinessNotice readiness={readiness} />
      <form onSubmit={handleSubmit} aria-busy={isLoading}>
        <InputField
          label="Họ và tên"
          id="name"
          type="text"
          placeholder="Nguyễn Văn A"
          value={formData.name}
          onChange={handleChange}
          disabled={isLoading}
          required
        />

        <InputField
          label="Email"
          id="email"
          type="email"
          placeholder="example@gmail.com"
          value={formData.email}
          onChange={handleChange}
          disabled={isLoading}
          required
        />

        <InputField
          label="Mật khẩu"
          id="password"
          type="password"
          placeholder="••••••••••••"
          value={formData.password}
          onChange={handleChange}
          disabled={isLoading}
          required
        />

        {formData.password.length > 0 && (
          <div className="auth-strength" aria-live="polite">
            <div className="auth-strength-bars" aria-hidden="true">
              {[0, 1, 2].map((idx) => (
                <span
                  key={idx}
                  className="auth-strength-seg"
                  data-level={idx < passwordScore ? passwordScore : 0}
                />
              ))}
            </div>
            <div className="auth-strength-checks">
              <span className="auth-strength-item" data-ok={hasLength}>
                <Check size={13} strokeWidth={2.4} aria-hidden="true" />
                <span>8–72 ký tự</span>
              </span>
              <span className="auth-strength-item" data-ok={hasLetter && hasDigit}>
                <Check size={13} strokeWidth={2.4} aria-hidden="true" />
                <span>Gồm chữ cái &amp; chữ số</span>
              </span>
            </div>
          </div>
        )}

        <InputField
          label="Xác nhận mật khẩu"
          id="confirmPassword"
          type="password"
          placeholder="••••••••••••"
          value={formData.confirmPassword}
          onChange={handleChange}
          disabled={isLoading}
          required
        />

        <div className="auth-form-spacing">
          <Checkbox
            label="Tôi đồng ý với Điều khoản dịch vụ và Chính sách bảo mật"
            id="agreeTerms"
            checked={formData.agreeTerms}
            onChange={handleChange}
            disabled={isLoading}
          />
        </div>

        <PrimaryButton type="submit" disabled={isLoading || readiness.status !== 'ready'}>
          {isLoading ? 'Đang tạo tài khoản…' : 'Đăng ký'}
        </PrimaryButton>
      </form>

      <div className="auth-footer-text">
        Đã có tài khoản?{' '}
        <Link to="/login" className="auth-link">
          Đăng nhập
        </Link>
      </div>
    </AuthLayout>
  );
};

export default RegisterPage;