import type { GameType } from '../engine/gameTypes';

export function GameThumbnail({ gameType }: { gameType: GameType }) {
  switch (gameType) {
    case 'gomoku':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <linearGradient id="gt-gomoku-walnut" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#3b281c" />
              <stop offset="100%" stopColor="#1e130c" />
            </linearGradient>
            <radialGradient id="gt-gomoku-wood" cx="38%" cy="32%" r="72%">
              <stop offset="0%" stopColor="#f9edd3" />
              <stop offset="60%" stopColor="#ecd5ad" />
              <stop offset="100%" stopColor="#d9b988" />
            </radialGradient>
            <linearGradient id="gt-gomoku-x" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#3b82f6" />
              <stop offset="100%" stopColor="#1e40af" />
            </linearGradient>
            <linearGradient id="gt-gomoku-o" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fb7185" />
              <stop offset="100%" stopColor="#be123c" />
            </linearGradient>
          </defs>
          <rect width="320" height="200" fill="url(#gt-gomoku-walnut)" />
          <rect x="14" y="12" width="292" height="176" rx="12" fill="url(#gt-gomoku-wood)" stroke="#a68456" strokeWidth="2" />
          <g stroke="#b8986b" strokeWidth="1.2" opacity="0.85">
            {[40, 70, 100, 130, 160].map((y) => (
              <line key={`h-${y}`} x1="28" y1={y} x2="292" y2={y} />
            ))}
            {[60, 100, 140, 180, 220, 260].map((x) => (
              <line key={`v-${x}`} x1={x} y1="22" x2={x} y2="178" />
            ))}
          </g>
          <circle cx="100" cy="70" r="3" fill="#8b6940" />
          <circle cx="220" cy="70" r="3" fill="#8b6940" />
          <circle cx="160" cy="100" r="3.5" fill="#8b6940" />
          <circle cx="100" cy="130" r="3" fill="#8b6940" />
          <circle cx="220" cy="130" r="3" fill="#8b6940" />
          <line x1="80" y1="55" x2="200" y2="145" stroke="#2563eb" strokeOpacity="0.22" strokeWidth="14" strokeLinecap="round" />
          {[
            { cx: 80, cy: 55 },
            { cx: 120, cy: 85 },
            { cx: 160, cy: 115 },
            { cx: 200, cy: 145 },
          ].map((pt) => (
            <g key={`${pt.cx}-${pt.cy}`}>
              <g stroke="#0f172a" strokeOpacity="0.22" strokeWidth="6.5" strokeLinecap="round" transform="translate(0,2.5)">
                <line x1={pt.cx - 10} y1={pt.cy - 10} x2={pt.cx + 10} y2={pt.cy + 10} />
                <line x1={pt.cx + 10} y1={pt.cy - 10} x2={pt.cx - 10} y2={pt.cy + 10} />
              </g>
              <g stroke="url(#gt-gomoku-x)" strokeWidth="6.5" strokeLinecap="round">
                <line x1={pt.cx - 10} y1={pt.cy - 10} x2={pt.cx + 10} y2={pt.cy + 10} />
                <line x1={pt.cx + 10} y1={pt.cy - 10} x2={pt.cx - 10} y2={pt.cy + 10} />
              </g>
            </g>
          ))}
          {[
            { cx: 160, cy: 55 },
            { cx: 200, cy: 85 },
            { cx: 120, cy: 145 },
          ].map((pt) => (
            <g key={`o-${pt.cx}-${pt.cy}`}>
              <circle cx={pt.cx} cy={pt.cy + 2.5} r="11" fill="none" stroke="#0f172a" strokeOpacity="0.2" strokeWidth="6" />
              <circle cx={pt.cx} cy={pt.cy} r="11" fill="none" stroke="url(#gt-gomoku-o)" strokeWidth="6" />
            </g>
          ))}
        </svg>
      );

    case 'connect-four':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <linearGradient id="gt-c4-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
            <linearGradient id="gt-c4-rack" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2563eb" />
              <stop offset="55%" stopColor="#1d4ed8" />
              <stop offset="100%" stopColor="#172554" />
            </linearGradient>
            <radialGradient id="gt-c4-red" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#fda4af" />
              <stop offset="45%" stopColor="#e11d48" />
              <stop offset="100%" stopColor="#881337" />
            </radialGradient>
            <radialGradient id="gt-c4-gold" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#854d0e" />
            </radialGradient>
          </defs>
          <rect width="320" height="200" fill="url(#gt-c4-bg)" />
          <g>
            <circle cx="182" cy="22" r="14" fill="url(#gt-c4-red)" opacity="0.95" />
            <circle cx="182" cy="22" r="9.5" fill="none" stroke="#ffe4e6" strokeOpacity="0.45" strokeWidth="1.5" />
          </g>
          <rect x="34" y="42" width="252" height="142" rx="14" fill="url(#gt-c4-rack)" stroke="#60a5fa" strokeOpacity="0.35" strokeWidth="1.5" />
          <rect x="26" y="178" width="268" height="10" rx="5" fill="#172554" />
          {[0, 1, 2, 3, 4, 5].map((c) =>
            [0, 1, 2].map((r) => {
              const cx = 64 + c * 38.4;
              const cy = 72 + r * 41;
              let disc: 'red' | 'gold' | null = null;
              if (r === 2 && (c === 1 || c === 2 || c === 3)) disc = 'red';
              else if (r === 1 && c === 3) disc = 'red';
              else if ((r === 2 && c === 0) || (r === 1 && c === 1) || (r === 1 && c === 2) || (r === 2 && c === 4)) disc = 'gold';
              return (
                <g key={`${r}-${c}`}>
                  <circle cx={cx} cy={cy} r="15.5" fill="#090d16" />
                  {disc && (
                    <>
                      <circle cx={cx} cy={cy} r="14.2" fill={disc === 'red' ? 'url(#gt-c4-red)' : 'url(#gt-c4-gold)'} />
                      <circle cx={cx} cy={cy} r="9.5" fill="none" stroke="#ffffff" strokeOpacity="0.28" strokeWidth="1.5" />
                    </>
                  )}
                </g>
              );
            }),
          )}
        </svg>
      );

    case 'dots-and-boxes':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <linearGradient id="gt-dab-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="100%" stopColor="#162033" />
            </linearGradient>
            <radialGradient id="gt-dab-peg" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="100%" stopColor="#64748b" />
            </radialGradient>
          </defs>
          <rect width="320" height="200" fill="url(#gt-dab-bg)" />
          <g stroke="#1e293b" strokeWidth="1" opacity="0.7">
            {[40, 80, 120, 160].map((y) => (
              <line key={`g-y-${y}`} x1="0" y1={y} x2="320" y2={y} />
            ))}
            {[60, 110, 160, 210, 260].map((x) => (
              <line key={`g-x-${x}`} x1={x} y1="0" x2={x} y2="200" />
            ))}
          </g>
          <rect x="86" y="42" width="74" height="58" rx="8" fill="#38bdf8" fillOpacity="0.24" />
          <rect x="160" y="100" width="74" height="58" rx="8" fill="#fb7185" fillOpacity="0.24" />
          <g stroke="rgba(255,255,255,0.1)" strokeWidth="5" strokeLinecap="round">
            <line x1="160" y1="42" x2="234" y2="42" />
            <line x1="234" y1="42" x2="234" y2="100" />
            <line x1="86" y1="100" x2="86" y2="158" />
            <line x1="86" y1="158" x2="160" y2="158" />
          </g>
          <g stroke="#38bdf8" strokeWidth="6" strokeLinecap="round">
            <line x1="86" y1="42" x2="160" y2="42" />
            <line x1="86" y1="42" x2="86" y2="100" />
            <line x1="160" y1="42" x2="160" y2="100" />
            <line x1="86" y1="100" x2="160" y2="100" />
          </g>
          <g stroke="#fb7185" strokeWidth="6" strokeLinecap="round">
            <line x1="160" y1="100" x2="234" y2="100" />
            <line x1="160" y1="100" x2="160" y2="158" />
            <line x1="234" y1="100" x2="234" y2="158" />
            <line x1="160" y1="158" x2="234" y2="158" />
          </g>
          <text x="123" y="77" textAnchor="middle" fontSize="15" fontWeight="800" fill="#bae6fd">P1</text>
          <text x="197" y="135" textAnchor="middle" fontSize="15" fontWeight="800" fill="#fecdd3">P2</text>
          {[86, 160, 234].map((x) =>
            [42, 100, 158].map((y) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="7" fill="url(#gt-dab-peg)" />
            )),
          )}
        </svg>
      );

    case 'reversi':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <linearGradient id="gt-rev-frame" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#3b2316" />
              <stop offset="100%" stopColor="#1b0f09" />
            </linearGradient>
            <radialGradient id="gt-rev-felt" cx="45%" cy="40%" r="70%">
              <stop offset="0%" stopColor="#196b3b" />
              <stop offset="100%" stopColor="#0e4425" />
            </radialGradient>
            <radialGradient id="gt-rev-dark" cx="32%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="55%" stopColor="#0f172a" />
              <stop offset="100%" stopColor="#020617" />
            </radialGradient>
            <radialGradient id="gt-rev-light" cx="32%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="70%" stopColor="#e2e8f0" />
              <stop offset="100%" stopColor="#94a3b8" />
            </radialGradient>
          </defs>
          <rect width="320" height="200" fill="url(#gt-rev-frame)" />
          <rect x="20" y="14" width="280" height="172" rx="10" fill="url(#gt-rev-felt)" stroke="#16a34a" strokeOpacity="0.4" strokeWidth="2" />
          <g stroke="rgba(255,255,255,0.16)" strokeWidth="1.2">
            {[57, 100, 143].map((y) => (
              <line key={`ry-${y}`} x1="20" y1={y} x2="300" y2={y} />
            ))}
            {[90, 160, 230].map((x) => (
              <line key={`rx-${x}`} x1={x} y1="14" x2={x} y2="186" />
            ))}
          </g>
          <g>
            <circle cx="125" cy="80" r="18" fill="rgba(0,0,0,0.35)" transform="translate(0,2)" />
            <circle cx="125" cy="78" r="18" fill="url(#gt-rev-dark)" stroke="#475569" strokeWidth="1.5" />
            <circle cx="195" cy="80" r="18" fill="rgba(0,0,0,0.35)" transform="translate(0,2)" />
            <circle cx="195" cy="78" r="18" fill="url(#gt-rev-light)" />
            <circle cx="125" cy="124" r="18" fill="rgba(0,0,0,0.35)" transform="translate(0,2)" />
            <circle cx="125" cy="122" r="18" fill="url(#gt-rev-light)" />
            <ellipse cx="195" cy="122" rx="9" ry="18" fill="url(#gt-rev-dark)" stroke="#94a3b8" strokeWidth="2" />
          </g>
          <circle cx="55" cy="78" r="7" fill="none" stroke="#86efac" strokeWidth="2" opacity="0.85" />
          <circle cx="265" cy="122" r="7" fill="none" stroke="#86efac" strokeWidth="2" opacity="0.85" />
        </svg>
      );

    case 'battleship':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <radialGradient id="gt-bs-sea" cx="50%" cy="50%" r="70%">
              <stop offset="0%" stopColor="#0f294a" />
              <stop offset="100%" stopColor="#061224" />
            </radialGradient>
            <linearGradient id="gt-bs-hull" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="50%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
            <radialGradient id="gt-bs-blast" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#e11d48" />
            </radialGradient>
          </defs>
          <rect width="320" height="200" fill="url(#gt-bs-sea)" />
          <g stroke="#1e3a5f" strokeWidth="1">
            {[40, 80, 120, 160].map((y) => (
              <line key={`by-${y}`} x1="16" y1={y} x2="304" y2={y} />
            ))}
            {[56, 108, 160, 212, 264].map((x) => (
              <line key={`bx-${x}`} x1={x} y1="12" x2={x} y2="188" />
            ))}
          </g>
          <circle cx="160" cy="100" r="68" fill="none" stroke="#38bdf8" strokeOpacity="0.2" strokeDasharray="4 4" />
          <circle cx="160" cy="100" r="38" fill="none" stroke="#38bdf8" strokeOpacity="0.24" />
          <path d="M160 100 L238 42 A95 95 0 0 1 255 100 Z" fill="#38bdf8" fillOpacity="0.1" />
          <path d="M68 100 L92 84 L228 84 L254 100 L228 116 L92 116 Z" fill="url(#gt-bs-hull)" stroke="#bae6fd" strokeOpacity="0.45" strokeWidth="1.5" />
          <rect x="134" y="91" width="44" height="18" rx="4" fill="#1e293b" stroke="#64748b" />
          <circle cx="110" cy="100" r="10" fill="url(#gt-bs-blast)" />
          <circle cx="196" cy="100" r="10" fill="url(#gt-bs-blast)" />
          <circle cx="236" cy="56" r="7" fill="none" stroke="#94a3b8" strokeWidth="2.5" opacity="0.75" />
          <circle cx="96" cy="148" r="7" fill="none" stroke="#94a3b8" strokeWidth="2.5" opacity="0.75" />
        </svg>
      );

    case 'number-race':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <linearGradient id="gt-nr-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1a1635" />
              <stop offset="100%" stopColor="#0f1224" />
            </linearGradient>
            <linearGradient id="gt-nr-done" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8b5cf6" />
              <stop offset="100%" stopColor="#6d28d9" />
            </linearGradient>
          </defs>
          <rect width="320" height="200" fill="url(#gt-nr-bg)" />
          {[
            { x: 32, y: 22, num: '1', done: true },
            { x: 98, y: 22, num: '14', done: false },
            { x: 164, y: 22, num: '3', done: true },
            { x: 230, y: 22, num: '22', done: false },
            { x: 32, y: 76, num: '8', done: false },
            { x: 98, y: 76, num: '2', done: true },
            { x: 164, y: 76, num: '4', next: true },
            { x: 230, y: 76, num: '19', done: false },
            { x: 32, y: 130, num: '11', done: false },
            { x: 98, y: 130, num: '25', done: false },
            { x: 164, y: 130, num: '7', done: false },
            { x: 230, y: 130, num: '16', done: false },
          ].map((cell) => (
            <g key={cell.num}>
              <rect
                x={cell.x}
                y={cell.y + 4}
                width="56"
                height="44"
                rx="9"
                fill={cell.done ? '#4c1d95' : '#090d16'}
              />
              <rect
                x={cell.x}
                y={cell.y}
                width="56"
                height="44"
                rx="9"
                fill={cell.done ? 'url(#gt-nr-done)' : '#252c47'}
                stroke={cell.next ? '#c4b5fd' : cell.done ? '#a78bfa' : '#3b4469'}
                strokeWidth={cell.next ? '2.5' : '1.4'}
              />
              <text
                x={cell.x + 28}
                y={cell.y + 28}
                textAnchor="middle"
                fontSize="18"
                fontWeight="800"
                fill={cell.done ? '#ffffff' : cell.next ? '#ddd6fe' : '#e2e8f0'}
              >
                {cell.num}
              </text>
            </g>
          ))}
        </svg>
      );

    case 'reaction-battle':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <linearGradient id="gt-rx-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#041d17" />
              <stop offset="100%" stopColor="#09111e" />
            </linearGradient>
            <radialGradient id="gt-rx-pad" cx="38%" cy="32%" r="72%">
              <stop offset="0%" stopColor="#6ee7b7" />
              <stop offset="55%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#047857" />
            </radialGradient>
          </defs>
          <rect width="320" height="200" fill="url(#gt-rx-bg)" />
          <rect x="64" y="18" width="192" height="28" rx="9" fill="#0f172a" stroke="#334155" strokeWidth="1.5" />
          {[0, 1, 2, 3, 4].map((i) => (
            <circle key={i} cx={92 + i * 34} cy="32" r="7.5" fill="#10b981" />
          ))}
          <circle cx="160" cy="116" r="56" fill="#10b981" fillOpacity="0.16" />
          <circle cx="160" cy="116" r="42" fill="url(#gt-rx-pad)" stroke="#a7f3d0" strokeWidth="2.5" />
          <path d="M166 93 L147 118 H161 L154 139 L175 113 H161 Z" fill="#ffffff" />
          <text x="160" y="184" textAnchor="middle" fontSize="13" fontWeight="800" fill="#6ee7b7">
            184 ms
          </text>
        </svg>
      );

    case 'math-duel':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <linearGradient id="gt-md-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#261808" />
              <stop offset="100%" stopColor="#13101d" />
            </linearGradient>
            <linearGradient id="gt-md-win" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          <rect width="320" height="200" fill="url(#gt-md-bg)" />
          <rect x="36" y="20" width="248" height="68" rx="14" fill="#1c1928" stroke="#f59e0b" strokeOpacity="0.45" strokeWidth="1.8" />
          <rect x="52" y="30" width="216" height="5" rx="2.5" fill="#334155" />
          <rect x="52" y="30" width="142" height="5" rx="2.5" fill="#f59e0b" />
          <text x="160" y="69" textAnchor="middle" fontSize="28" fontWeight="800" fill="#fef3c7">
            18 × 7 = ?
          </text>
          <rect x="36" y="104" width="118" height="36" rx="10" fill="url(#gt-md-win)" />
          <text x="95" y="128" textAnchor="middle" fontSize="17" fontWeight="800" fill="#0f172a">126</text>
          <rect x="166" y="104" width="118" height="36" rx="10" fill="#23293d" stroke="#3b4463" />
          <text x="225" y="128" textAnchor="middle" fontSize="17" fontWeight="700" fill="#cbd5e1">118</text>
          <rect x="36" y="148" width="118" height="34" rx="10" fill="#23293d" stroke="#3b4463" />
          <text x="95" y="170" textAnchor="middle" fontSize="17" fontWeight="700" fill="#cbd5e1">132</text>
          <rect x="166" y="148" width="118" height="34" rx="10" fill="#23293d" stroke="#3b4463" />
          <text x="225" y="170" textAnchor="middle" fontSize="17" fontWeight="700" fill="#cbd5e1">124</text>
        </svg>
      );

    case 'memory-match':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <radialGradient id="gt-mem-bg" cx="50%" cy="45%" r="70%">
              <stop offset="0%" stopColor="#261f54" />
              <stop offset="100%" stopColor="#120f2b" />
            </radialGradient>
            <linearGradient id="gt-mem-back" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#3b3678" />
              <stop offset="100%" stopColor="#1e1b4b" />
            </linearGradient>
          </defs>
          <rect width="320" height="200" fill="url(#gt-mem-bg)" />
          {[
            { x: 34, y: 20, open: false },
            { x: 126, y: 20, open: true },
            { x: 218, y: 20, open: false },
            { x: 34, y: 108, open: true },
            { x: 126, y: 108, open: false },
            { x: 218, y: 108, open: false },
          ].map((card, idx) =>
            card.open ? (
              <g key={idx}>
                <rect x={card.x} y={card.y} width="68" height="72" rx="12" fill="#f8fafc" stroke="#a78bfa" strokeWidth="2.5" />
                <polygon
                  points={`${card.x + 34},${card.y + 18} ${card.x + 50},${card.y + 36} ${card.x + 34},${card.y + 54} ${card.x + 18},${card.y + 36}`}
                  fill="#8b5cf6"
                />
              </g>
            ) : (
              <g key={idx}>
                <rect x={card.x} y={card.y} width="68" height="72" rx="12" fill="url(#gt-mem-back)" stroke="#f59e0b" strokeOpacity="0.5" strokeWidth="1.5" />
                <rect
                  x={card.x + 25}
                  y={card.y + 27}
                  width="18"
                  height="18"
                  rx="3"
                  transform={`rotate(45 ${card.x + 34} ${card.y + 36})`}
                  fill="none"
                  stroke="#fbbf24"
                  strokeOpacity="0.65"
                  strokeWidth="2"
                />
              </g>
            ),
          )}
        </svg>
      );

    case 'bulls-and-cows':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <linearGradient id="gt-bc-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1e1c24" />
              <stop offset="100%" stopColor="#0f1118" />
            </linearGradient>
            <linearGradient id="gt-bc-drum" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#27272a" />
              <stop offset="50%" stopColor="#18181b" />
              <stop offset="100%" stopColor="#09090b" />
            </linearGradient>
          </defs>
          <rect width="320" height="200" fill="url(#gt-bc-bg)" />
          <rect x="28" y="24" width="264" height="152" rx="16" fill="#18181b" stroke="#3f3f46" strokeWidth="1.8" />
          {['4', '9', '2', '7'].map((digit, i) => (
            <g key={digit}>
              <rect x={46 + i * 58} y="42" width="46" height="66" rx="10" fill="url(#gt-bc-drum)" stroke="#f59e0b" strokeOpacity="0.55" strokeWidth="1.8" />
              <text x={69 + i * 58} y="86" textAnchor="middle" fontSize="30" fontWeight="800" fill="#fef3c7">
                {digit}
              </text>
            </g>
          ))}
          <circle cx="110" cy="142" r="11" fill="#10b981" />
          <circle cx="144" cy="142" r="11" fill="#10b981" />
          <circle cx="178" cy="142" r="9.5" fill="none" stroke="#f59e0b" strokeWidth="4" />
          <circle cx="212" cy="142" r="10" fill="#27272a" stroke="#52525b" strokeWidth="1.5" />
        </svg>
      );
  }
}
