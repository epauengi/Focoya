import type { GameType } from '../engine/gameTypes';

export function GameThumbnail({ gameType }: { gameType: GameType }) {
  switch (gameType) {
    case 'gomoku':
      return (
        <svg viewBox="0 0 160 100" className="gcard-svg" aria-hidden="true">
          <rect width="160" height="100" rx="10" fill="#f3e3c3" />
          <g stroke="#c6ab81" strokeWidth="1.2">
            {[20, 40, 60, 80].map((y) => (
              <line key={`h-${y}`} x1="16" y1={y} x2="144" y2={y} />
            ))}
            {[32, 56, 80, 104, 128].map((x) => (
              <line key={`v-${x}`} x1={x} y1="10" x2={x} y2="90" />
            ))}
          </g>
          <g stroke="#1d4ed8" strokeWidth="4.2" strokeLinecap="round">
            <line x1="49" y1="33" x2="63" y2="47" />
            <line x1="63" y1="33" x2="49" y2="47" />
            <line x1="73" y1="53" x2="87" y2="67" />
            <line x1="87" y1="53" x2="73" y2="67" />
            <line x1="97" y1="33" x2="111" y2="47" />
            <line x1="111" y1="33" x2="97" y2="47" />
          </g>
          <circle cx="80" cy="40" r="8" fill="none" stroke="#d93848" strokeWidth="4" />
          <circle cx="104" cy="60" r="8" fill="none" stroke="#d93848" strokeWidth="4" />
        </svg>
      );

    case 'connect-four':
      return (
        <svg viewBox="0 0 160 100" className="gcard-svg" aria-hidden="true">
          <rect width="160" height="100" rx="10" fill="#1e3a8a" />
          {[0, 1, 2, 3, 4].map((c) =>
            [0, 1, 2].map((r) => {
              const cx = 32 + c * 24;
              const cy = 24 + r * 26;
              let fill = '#0f172a';
              if (r === 2 && (c === 1 || c === 2 || c === 3)) fill = '#f43f5e';
              else if (r === 1 && c === 3) fill = '#f43f5e';
              else if ((r === 2 && c === 0) || (r === 1 && c === 1) || (r === 1 && c === 2)) fill = '#facc15';
              return <circle key={`${r}-${c}`} cx={cx} cy={cy} r="9" fill={fill} />;
            }),
          )}
        </svg>
      );

    case 'dots-and-boxes':
      return (
        <svg viewBox="0 0 160 100" className="gcard-svg" aria-hidden="true">
          <rect width="160" height="100" rx="10" fill="#f8fafc" />
          <rect x="40" y="20" width="38" height="30" fill="#dbeafe" rx="3" />
          <rect x="78" y="50" width="38" height="30" fill="#ffe4e6" rx="3" />
          <g stroke="#2563eb" strokeWidth="4" strokeLinecap="round">
            <line x1="40" y1="20" x2="78" y2="20" />
            <line x1="40" y1="20" x2="40" y2="50" />
            <line x1="78" y1="20" x2="78" y2="50" />
            <line x1="40" y1="50" x2="78" y2="50" />
          </g>
          <g stroke="#e11d48" strokeWidth="4" strokeLinecap="round">
            <line x1="78" y1="50" x2="116" y2="50" />
            <line x1="78" y1="50" x2="78" y2="80" />
            <line x1="116" y1="50" x2="116" y2="80" />
            <line x1="78" y1="80" x2="116" y2="80" />
          </g>
          {[40, 78, 116].map((x) =>
            [20, 50, 80].map((y) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="4.5" fill="#1e293b" />
            )),
          )}
        </svg>
      );

    case 'reversi':
      return (
        <svg viewBox="0 0 160 100" className="gcard-svg" aria-hidden="true">
          <rect width="160" height="100" rx="10" fill="#14532d" />
          <g stroke="#166534" strokeWidth="1.5">
            <line x1="20" y1="50" x2="140" y2="50" />
            <line x1="50" y1="12" x2="50" y2="88" />
            <line x1="80" y1="12" x2="80" y2="88" />
            <line x1="110" y1="12" x2="110" y2="88" />
          </g>
          <circle cx="65" cy="34" r="11" fill="#0f172a" stroke="#334155" strokeWidth="1.5" />
          <circle cx="95" cy="34" r="11" fill="#f8fafc" />
          <circle cx="65" cy="66" r="11" fill="#f8fafc" />
          <circle cx="95" cy="66" r="11" fill="#0f172a" stroke="#334155" strokeWidth="1.5" />
          <circle cx="35" cy="34" r="4" fill="#86efac" opacity="0.7" />
          <circle cx="125" cy="66" r="4" fill="#86efac" opacity="0.7" />
        </svg>
      );

    case 'battleship':
      return (
        <svg viewBox="0 0 160 100" className="gcard-svg" aria-hidden="true">
          <rect width="160" height="100" rx="10" fill="#0c1b33" />
          <g stroke="#1e3a5f" strokeWidth="1">
            {[20, 40, 60, 80].map((y) => (
              <line key={y} x1="12" y1={y} x2="148" y2={y} />
            ))}
            {[36, 65, 94, 123].map((x) => (
              <line key={x} x1={x} y1="10" x2={x} y2="90" />
            ))}
          </g>
          <rect x="38" y="43" width="84" height="14" rx="7" fill="#38bdf8" fillOpacity="0.28" stroke="#38bdf8" strokeWidth="1.8" />
          <circle cx="51" cy="50" r="5" fill="#fb7185" />
          <circle cx="80" cy="50" r="5" fill="#fb7185" />
          <circle cx="108" cy="30" r="4" fill="#94a3b8" opacity="0.65" />
          <circle cx="51" cy="72" r="4" fill="#94a3b8" opacity="0.65" />
        </svg>
      );

    case 'number-race':
      return (
        <svg viewBox="0 0 160 100" className="gcard-svg" aria-hidden="true">
          <rect width="160" height="100" rx="10" fill="#f5f3ff" />
          {[
            { x: 20, y: 14, num: '1', done: true },
            { x: 52, y: 14, num: '14', done: false },
            { x: 84, y: 14, num: '3', done: true },
            { x: 116, y: 14, num: '22', done: false },
            { x: 20, y: 40, num: '8', done: false },
            { x: 52, y: 40, num: '2', done: true },
            { x: 84, y: 40, num: '19', done: false },
            { x: 116, y: 40, num: '4', done: false },
            { x: 20, y: 66, num: '11', done: false },
            { x: 52, y: 66, num: '25', done: false },
            { x: 84, y: 66, num: '7', done: false },
            { x: 116, y: 66, num: '16', done: false },
          ].map((cell) => (
            <g key={cell.num}>
              <rect
                x={cell.x}
                y={cell.y}
                width="26"
                height="20"
                rx="5"
                fill={cell.done ? '#7c3aed' : '#ffffff'}
                stroke="#ddd6fe"
                strokeWidth="1.2"
              />
              <text
                x={cell.x + 13}
                y={cell.y + 14}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill={cell.done ? '#ffffff' : '#312e81'}
              >
                {cell.num}
              </text>
            </g>
          ))}
        </svg>
      );

    case 'reaction-battle':
      return (
        <svg viewBox="0 0 160 100" className="gcard-svg" aria-hidden="true">
          <rect width="160" height="100" rx="10" fill="#064e3b" />
          <circle cx="80" cy="50" r="30" fill="#10b981" fillOpacity="0.24" />
          <circle cx="80" cy="50" r="22" fill="#10b981" />
          <path d="M83 37 L73 52 H81 L77 63 L89 48 H81 Z" fill="#ffffff" />
        </svg>
      );

    case 'math-duel':
      return (
        <svg viewBox="0 0 160 100" className="gcard-svg" aria-hidden="true">
          <rect width="160" height="100" rx="10" fill="#fffbeb" />
          <rect x="22" y="14" width="116" height="32" rx="8" fill="#ffffff" stroke="#fde68a" strokeWidth="1.5" />
          <text x="80" y="35" textAnchor="middle" fontSize="14" fontWeight="800" fill="#92400e">
            18 × 7 = ?
          </text>
          <rect x="22" y="54" width="54" height="28" rx="7" fill="#f59e0b" />
          <text x="49" y="72" textAnchor="middle" fontSize="12" fontWeight="700" fill="#ffffff">126</text>
          <rect x="84" y="54" width="54" height="28" rx="7" fill="#ffffff" stroke="#fde68a" strokeWidth="1.5" />
          <text x="111" y="72" textAnchor="middle" fontSize="12" fontWeight="700" fill="#78350f">118</text>
        </svg>
      );

    case 'memory-match':
      return (
        <svg viewBox="0 0 160 100" className="gcard-svg" aria-hidden="true">
          <rect width="160" height="100" rx="10" fill="#1e1b4b" />
          <rect x="26" y="16" width="32" height="30" rx="6" fill="#312e81" stroke="#6366f1" strokeWidth="1.2" />
          <rect x="64" y="16" width="32" height="30" rx="6" fill="#f8fafc" />
          <polygon points="80,23 87,37 73,37" fill="#7c3aed" />
          <rect x="102" y="16" width="32" height="30" rx="6" fill="#312e81" stroke="#6366f1" strokeWidth="1.2" />
          <rect x="26" y="54" width="32" height="30" rx="6" fill="#f8fafc" />
          <polygon points="42,61 49,75 35,75" fill="#7c3aed" />
          <rect x="64" y="54" width="32" height="30" rx="6" fill="#312e81" stroke="#6366f1" strokeWidth="1.2" />
          <rect x="102" y="54" width="32" height="30" rx="6" fill="#312e81" stroke="#6366f1" strokeWidth="1.2" />
        </svg>
      );

    case 'bulls-and-cows':
      return (
        <svg viewBox="0 0 160 100" className="gcard-svg" aria-hidden="true">
          <rect width="160" height="100" rx="10" fill="#18181b" />
          {['4', '9', '2', '7'].map((digit, i) => (
            <g key={digit}>
              <rect x={22 + i * 30} y="20" width="24" height="32" rx="6" fill="#27272a" stroke="#52525b" />
              <text x={34 + i * 30} y="41" textAnchor="middle" fontSize="14" fontWeight="800" fill="#f8fafc">
                {digit}
              </text>
            </g>
          ))}
          <circle cx="44" cy="72" r="6" fill="#10b981" />
          <circle cx="64" cy="72" r="6" fill="#10b981" />
          <circle cx="84" cy="72" r="6" fill="none" stroke="#f59e0b" strokeWidth="3" />
          <circle cx="104" cy="72" r="6" fill="#3f3f46" />
        </svg>
      );
  }
}
