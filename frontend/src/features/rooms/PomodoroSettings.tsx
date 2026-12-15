import { useId, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  DEFAULT_DURATIONS,
  DURATION_RANGES,
  parseDurationInput,
  type PomodoroDurations,
  type PomodoroMode,
} from './pomodoroPreferences';

const MODE_LABELS: Array<{ key: PomodoroMode; label: string }> = [
  { key: 'focus', label: 'Tập trung' },
  { key: 'short', label: 'Nghỉ ngắn' },
  { key: 'long', label: 'Nghỉ dài' },
];

const TIMER_PRESETS: Array<{ id: string; label: string; durations: PomodoroDurations }> = [
  { id: 'standard', label: 'Tiêu chuẩn (25/5/15)', durations: { focus: 25, short: 5, long: 15 } },
  { id: 'deep', label: 'Chuyên sâu (50/10/20)', durations: { focus: 50, short: 10, long: 20 } },
  { id: 'sprint', label: 'Nhanh (15/3/10)', durations: { focus: 15, short: 3, long: 10 } },
];

function toDrafts(durations: PomodoroDurations): Record<PomodoroMode, string> {
  return {
    focus: String(durations.focus),
    short: String(durations.short),
    long: String(durations.long),
  };
}

function matchesPreset(current: PomodoroDurations, preset: PomodoroDurations) {
  return (
    current.focus === preset.focus &&
    current.short === preset.short &&
    current.long === preset.long
  );
}

export function PomodoroSettings(props: {
  durations: PomodoroDurations;
  onDurationsChange: (next: PomodoroDurations) => boolean | void;
  disabled?: boolean;
  onStatus?: (message: string) => void;
}) {
  const { durations, onDurationsChange, disabled = false, onStatus } = props;
  const baseId = useId();
  const [drafts, setDrafts] = useState<Record<PomodoroMode, string>>(() => toDrafts(durations));
  const [errors, setErrors] = useState<Partial<Record<PomodoroMode, string>>>({});
  const [prevDurations, setPrevDurations] = useState(durations);

  if (
    prevDurations.focus !== durations.focus ||
    prevDurations.short !== durations.short ||
    prevDurations.long !== durations.long
  ) {
    const changed = (['focus', 'short', 'long'] as const).filter(
      (mode) => prevDurations[mode] !== durations[mode],
    );
    setPrevDurations(durations);
    setDrafts((current) => {
      const next = { ...current };
      for (const mode of changed) {
        next[mode] = String(durations[mode]);
      }
      return next;
    });
    setErrors((current) => {
      let mutated = false;
      const next = { ...current };
      for (const mode of changed) {
        if (next[mode]) {
          delete next[mode];
          mutated = true;
        }
      }
      return mutated ? next : current;
    });
  }

  const hasErrors = Object.values(errors).some(Boolean);
  const isAtDefault =
    !hasErrors &&
    drafts.focus === String(DEFAULT_DURATIONS.focus) &&
    drafts.short === String(DEFAULT_DURATIONS.short) &&
    drafts.long === String(DEFAULT_DURATIONS.long) &&
    matchesPreset(durations, DEFAULT_DURATIONS);

  function handleChange(mode: PomodoroMode, rawValue: string, badInput: boolean) {
    setDrafts((prev) => ({ ...prev, [mode]: rawValue }));
    if (badInput) {
      const { min, max } = DURATION_RANGES[mode];
      setErrors((prev) => ({ ...prev, [mode]: `Nhập số nguyên từ ${min} đến ${max} phút.` }));
      return;
    }
    const result = parseDurationInput(mode, rawValue);
    if (result.error !== null) {
      setErrors((prev) => ({ ...prev, [mode]: result.error }));
      return;
    }
    setErrors((prev) => {
      if (!prev[mode]) return prev;
      const next = { ...prev };
      delete next[mode];
      return next;
    });
    if (result.value !== durations[mode]) {
      const persisted = onDurationsChange({ ...durations, [mode]: result.value });
      if (persisted === false) {
        onStatus?.('Đã cập nhật thời lượng cho phiên hiện tại — không thể lưu cục bộ');
      }
    }
  }

  function applyPreset(preset: { label: string; durations: PomodoroDurations }) {
    if (disabled) return;
    const next = { ...preset.durations };
    const persisted = onDurationsChange(next);
    setDrafts(toDrafts(next));
    setErrors({});
    if (persisted === false) {
      onStatus?.(`Đã chọn ${preset.label} cho phiên hiện tại — không thể lưu cục bộ`);
      return;
    }
    onStatus?.(`Đã áp dụng nhịp ${preset.label}`);
  }

  function handleReset() {
    const defaults = { ...DEFAULT_DURATIONS };
    const persisted = onDurationsChange(defaults);
    setDrafts(toDrafts(defaults));
    setErrors({});
    if (persisted === false) {
      onStatus?.('Đã khôi phục thời lượng mặc định (25 / 5 / 15 phút) cho phiên hiện tại — không thể lưu cục bộ');
      return;
    }
    onStatus?.('Đã khôi phục thời lượng mặc định (25 / 5 / 15 phút)');
  }

  return (
    <section aria-label="Cài đặt hẹn giờ Pomodoro">
      {disabled && (
        <p className="room-settings-truth-note" role="status">
          Kết thúc phiên hiện tại để thay đổi thời lượng.
        </p>
      )}

      <div className="room-settings-section">
        <h4 className="room-settings-section-title">Nhịp gợi ý</h4>
        <div className="room-settings-preset-bar" role="group" aria-label="Nhịp Pomodoro gợi ý">
          {TIMER_PRESETS.map((preset) => {
            const active = !hasErrors && matchesPreset(durations, preset.durations);
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                className={`room-settings-preset-btn${active ? ' is-active' : ''}`}
                onClick={() => applyPreset(preset)}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="room-settings-section">
        <h4 className="room-settings-section-title">Tùy chỉnh thời lượng</h4>
        <div className="room-settings-timer-grid">
          {MODE_LABELS.map(({ key, label }) => {
            const inputId = `${baseId}-${key}`;
            const hintId = `${inputId}-hint`;
            const errorId = `${inputId}-error`;
            const { min, max } = DURATION_RANGES[key];
            const error = errors[key];

            return (
              <div key={key} className="room-settings-timer-field">
                <label htmlFor={inputId} className="room-settings-input-label">
                  {label}
                </label>
                <div className={`room-settings-input-wrap${error ? ' is-error' : ''}`}>
                  <input
                    id={inputId}
                    type="number"
                    inputMode="numeric"
                    min={min}
                    max={max}
                    step={1}
                    disabled={disabled}
                    value={drafts[key]}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `${hintId} ${errorId}` : hintId}
                    className="room-settings-input room-settings-input--tabular"
                    onChange={(e) =>
                      handleChange(key, e.target.value, Boolean(e.target.validity?.badInput))
                    }
                  />
                  <span className="room-settings-input-unit" aria-hidden="true">
                    phút
                  </span>
                </div>
                <p id={hintId} className="room-settings-field-hint">
                  Giới hạn {min}–{max} phút
                </p>
                {error && (
                  <p id={errorId} className="room-settings-field-error" role="alert">
                    {error}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="room-settings-timer-actions">
        <span className="room-settings-field-hint">
          Thay đổi áp dụng cho phiên tiếp theo và tự động lưu trên trình duyệt này.
        </span>
        <button
          type="button"
          className="room-settings-timer-reset"
          disabled={disabled || isAtDefault}
          onClick={handleReset}
        >
          <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
          <span>Khôi phục mặc định</span>
        </button>
      </div>
    </section>
  );
}
