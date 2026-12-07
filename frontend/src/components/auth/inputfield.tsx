import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import "@/styles/auth.css";

interface InputFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  id: string;
}

export const InputField: React.FC<InputFieldProps> = ({
  label,
  id,
  type = "text",
  ...props
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";

  return (
    <div className="auth-form-group">
      <label className="auth-label" htmlFor={id}>
        {label}
      </label>
      <div className={isPassword ? "auth-password-wrapper" : ""}>
        <input
          id={id}
          type={isPassword && showPassword ? "text" : type}
          className="auth-input"
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            className="auth-eye-btn"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          >
            {showPassword ? (
              <Eye size={18} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        )}
      </div>
    </div>
  );
};

export default InputField;
