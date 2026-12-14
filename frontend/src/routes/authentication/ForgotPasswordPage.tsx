import React, { useState } from 'react';
import { Link } from 'react-router';
import { CheckCircle2 } from 'lucide-react';
import { motion } from 'motion/react';
import { AuthLayout } from '@/components/auth/authlayout';
import { InputField } from '@/components/auth/inputfield';
import { PrimaryButton } from '@/components/auth/primarybutton';
import '@/styles/auth.css';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email) {
      setError('Vui lòng nhập địa chỉ email của bạn.');
      return;
    }

    setIsLoading(true);
    setTimeout(() => {
      setIsLoading(false);
      setIsSubmitted(true);
    }, 1000);
  };

  return (
    <AuthLayout 
      title="Quên mật khẩu?" 
      subtitle="Nhập email đã đăng ký để nhận hướng dẫn đặt lại mật khẩu."
    >
      {error && <div className="auth-error-alert">{error}</div>}

      {isSubmitted ? (
        <div className="auth-success-container">
          <motion.div
            className="auth-success-icon"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 360, damping: 22 }}
            aria-hidden="true"
          >
            <CheckCircle2 size={26} strokeWidth={2} />
          </motion.div>
          <div className="auth-success-message">
            Hướng dẫn đặt lại mật khẩu đã được gửi tới <strong>{email}</strong>. Vui lòng kiểm tra hộp thư của bạn.
          </div>
          <Link to="/login" style={{ textDecoration: 'none' }}>
            <PrimaryButton type="button">
              Quay lại đăng nhập
            </PrimaryButton>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="auth-form-spacing">
            <InputField
              label="Email"
              id="email"
              type="email"
              placeholder="example@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <PrimaryButton type="submit" disabled={isLoading}>
            {isLoading ? 'Đang gửi...' : 'Gửi yêu cầu'}
          </PrimaryButton>

          <div className="auth-footer-text">
            Đã nhớ mật khẩu?{' '}
            <Link to="/login" className="auth-link">
              Đăng nhập
            </Link>
          </div>
        </form>
      )}
    </AuthLayout>
  );
};

export default ForgotPasswordPage;