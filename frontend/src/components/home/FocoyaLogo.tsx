interface FocoyaMarkProps {
  className?: string;
  size?: number;
}

interface FocoyaLogoProps {
  className?: string;
  size?: number;
}

const POMODORO_ARC_PATH =
  "M 219.8 75 A 106 106 0 1 1 75 36.2 A 15 15 0 0 1 90 62.2 A 76 76 0 1 0 193.8 90 A 15 15 0 0 1 219.8 75 Z M 133.6 40.1 A 18 18 0 1 1 169.6 40.1 A 18 18 0 1 1 133.6 40.1 Z M 102 128 A 26 26 0 1 1 154 128 A 26 26 0 1 1 102 128 Z";

export function FocoyaMark({ className = "", size = 28 }: FocoyaMarkProps) {
  return (
    <svg
      className={className ? `focoya-brand-mark ${className}` : "focoya-brand-mark"}
      width={size}
      height={size}
      viewBox="0 0 256 256"
      fill="none"
      aria-hidden="true"
    >
      <path fill="currentColor" d={POMODORO_ARC_PATH} />
    </svg>
  );
}

export function FocoyaLogo({ className = "", size = 28 }: FocoyaLogoProps) {
  return (
    <span className={`focoya-brand ${className}`.trim()}>
      <FocoyaMark size={size} />
      <span className="focoya-brand-word">Focoya</span>
    </span>
  );
}
