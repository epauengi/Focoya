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

    case 'mancala':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <linearGradient id="gt-mancala-wood" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6b4423" />
              <stop offset="55%" stopColor="#4a2c14" />
              <stop offset="100%" stopColor="#2c180a" />
            </linearGradient>
            <radialGradient id="gt-mancala-bowl" cx="50%" cy="55%" r="65%">
              <stop offset="0%" stopColor="#1e1107" />
              <stop offset="100%" stopColor="#3c220e" />
            </radialGradient>
          </defs>
          <rect width="320" height="200" fill="#17100c" />
          <rect x="16" y="28" width="288" height="144" rx="28" fill="url(#gt-mancala-wood)" stroke="#b47a44" strokeOpacity="0.45" strokeWidth="2" />
          <rect x="28" y="44" width="38" height="112" rx="19" fill="url(#gt-mancala-bowl)" stroke="#7c4e28" strokeWidth="1.5" />
          <rect x="254" y="44" width="38" height="112" rx="19" fill="url(#gt-mancala-bowl)" stroke="#7c4e28" strokeWidth="1.5" />
          {[0, 1, 2, 3, 4].map((c) => {
            const cx = 88 + c * 36;
            return (
              <g key={c}>
                <circle cx={cx} cy="72" r="15" fill="url(#gt-mancala-bowl)" stroke="#7c4e28" strokeWidth="1.2" />
                <circle cx={cx} cy="128" r="15" fill="url(#gt-mancala-bowl)" stroke="#7c4e28" strokeWidth="1.2" />
                <circle cx={cx - 4} cy="70" r="4" fill="#38bdf8" />
                <circle cx={cx + 4} cy="74" r="4" fill="#fbbf24" />
                <circle cx={cx + 2} cy="67" r="3.5" fill="#fb7185" />
                <circle cx={cx - 4} cy="126" r="4" fill="#34d399" />
                <circle cx={cx + 4} cy="130" r="4" fill="#f59e0b" />
                <circle cx={cx - 1} cy="133" r="3.5" fill="#a78bfa" />
              </g>
            );
          })}
          <circle cx="273" cy="92" r="5.5" fill="#fbbf24" />
          <circle cx="268" cy="105" r="5" fill="#38bdf8" />
          <circle cx="277" cy="112" r="5" fill="#34d399" />
          <circle cx="47" cy="104" r="5.5" fill="#fb7185" />
          <circle cx="44" cy="91" r="5" fill="#a78bfa" />
        </svg>
      );

    case 'ultimate-ttt':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <linearGradient id="gt-uttt-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#12172b" />
              <stop offset="100%" stopColor="#090c18" />
            </linearGradient>
            <linearGradient id="gt-uttt-active" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="rgba(99, 102, 241, 0.34)" />
              <stop offset="100%" stopColor="rgba(59, 130, 246, 0.2)" />
            </linearGradient>
          </defs>
          <rect width="320" height="200" fill="url(#gt-uttt-bg)" />
          {[0, 1, 2].map((mr) =>
            [0, 1, 2].map((mc) => {
              const bx = 68 + mc * 62;
              const by = 14 + mr * 58;
              const isWinX = mr === 0 && mc === 0;
              const isWinO = mr === 1 && mc === 2;
              const isActive = mr === 1 && mc === 1;
              return (
                <g key={`${mr}-${mc}`}>
                  <rect
                    x={bx}
                    y={by}
                    width="54"
                    height="50"
                    rx="8"
                    fill={isActive ? 'url(#gt-uttt-active)' : isWinX ? 'rgba(59,130,246,0.18)' : isWinO ? 'rgba(244,63,94,0.18)' : '#171d36'}
                    stroke={isActive ? '#818cf8' : '#2d375e'}
                    strokeWidth={isActive ? '2.2' : '1.2'}
                  />
                  {isWinX && (
                    <g stroke="#60a5fa" strokeWidth="5.5" strokeLinecap="round">
                      <line x1={bx + 15} y1={by + 13} x2={bx + 39} y2={by + 37} />
                      <line x1={bx + 39} y1={by + 13} x2={bx + 15} y2={by + 37} />
                    </g>
                  )}
                  {isWinO && (
                    <circle cx={bx + 27} cy={by + 25} r="13" fill="none" stroke="#fb7185" strokeWidth="5.5" />
                  )}
                  {!isWinX && !isWinO && (
                    <g stroke="#334155" strokeWidth="1">
                      <line x1={bx + 18} y1={by + 6} x2={bx + 18} y2={by + 44} />
                      <line x1={bx + 36} y1={by + 6} x2={bx + 36} y2={by + 44} />
                      <line x1={bx + 6} y1={by + 17} x2={bx + 48} y2={by + 17} />
                      <line x1={bx + 6} y1={by + 33} x2={bx + 48} y2={by + 33} />
                    </g>
                  )}
                </g>
              );
            }),
          )}
          <g stroke="#60a5fa" strokeWidth="2.8" strokeLinecap="round">
            <line x1="136" y1="78" x2="144" y2="86" />
            <line x1="144" y1="78" x2="136" y2="86" />
          </g>
          <circle cx="176" cy="97" r="4.5" fill="none" stroke="#fb7185" strokeWidth="2.6" />
        </svg>
      );

    case 'checkers':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <linearGradient id="gt-checkers-dark" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#3b2316" />
              <stop offset="100%" stopColor="#1d100a" />
            </linearGradient>
            <linearGradient id="gt-checkers-light" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f5e3c6" />
              <stop offset="100%" stopColor="#d9bd93" />
            </linearGradient>
            <radialGradient id="gt-checkers-red" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#fb7185" />
              <stop offset="55%" stopColor="#e11d48" />
              <stop offset="100%" stopColor="#881337" />
            </radialGradient>
            <radialGradient id="gt-checkers-ivory" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="65%" stopColor="#e2e8f0" />
              <stop offset="100%" stopColor="#94a3b8" />
            </radialGradient>
          </defs>
          <rect width="320" height="200" fill="#17100b" />
          <rect x="44" y="14" width="232" height="172" rx="12" fill="#2a1910" stroke="#a67c52" strokeOpacity="0.45" strokeWidth="2" />
          {[0, 1, 2, 3].map((r) =>
            [0, 1, 2, 3, 4].map((c) => {
              const x = 58 + c * 41;
              const y = 22 + r * 39;
              const isDark = (r + c) % 2 === 1;
              return (
                <rect
                  key={`${r}-${c}`}
                  x={x}
                  y={y}
                  width="41"
                  height="39"
                  fill={isDark ? 'url(#gt-checkers-dark)' : 'url(#gt-checkers-light)'}
                />
              );
            }),
          )}
          <g>
            <circle cx="119.5" cy="80.5" r="14" fill="url(#gt-checkers-ivory)" stroke="#cbd5e1" strokeWidth="1.5" />
            <circle cx="119.5" cy="80.5" r="9.5" fill="none" stroke="#94a3b8" strokeWidth="1.4" />
            <circle cx="201.5" cy="80.5" r="14" fill="url(#gt-checkers-ivory)" stroke="#cbd5e1" strokeWidth="1.5" />
            <circle cx="160.5" cy="119.5" r="14.5" fill="url(#gt-checkers-red)" stroke="#fda4af" strokeOpacity="0.5" strokeWidth="1.5" />
            <circle cx="160.5" cy="119.5" r="9.5" fill="none" stroke="#fecdd3" strokeOpacity="0.55" strokeWidth="1.5" />
            <polygon points="154,123 156,115 160.5,119 165,115 167,123" fill="#fde047" />
            <circle cx="242.5" cy="158.5" r="14" fill="url(#gt-checkers-red)" />
          </g>
        </svg>
      );

    case 'hex':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <linearGradient id="gt-hex-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="100%" stopColor="#09111f" />
            </linearGradient>
            <radialGradient id="gt-hex-p1" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#fda4af" />
              <stop offset="100%" stopColor="#e11d48" />
            </radialGradient>
            <radialGradient id="gt-hex-p2" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#7dd3fc" />
              <stop offset="100%" stopColor="#0284c7" />
            </radialGradient>
          </defs>
          <rect width="320" height="200" fill="url(#gt-hex-bg)" />
          <line x1="78" y1="24" x2="220" y2="24" stroke="#f43f5e" strokeWidth="5" strokeLinecap="round" />
          <line x1="100" y1="176" x2="242" y2="176" stroke="#f43f5e" strokeWidth="5" strokeLinecap="round" />
          <line x1="68" y1="32" x2="94" y2="168" stroke="#38bdf8" strokeWidth="5" strokeLinecap="round" />
          <line x1="226" y1="32" x2="252" y2="168" stroke="#38bdf8" strokeWidth="5" strokeLinecap="round" />
          {[0, 1, 2, 3].map((r) =>
            [0, 1, 2, 3].map((c) => {
              const cx = 92 + c * 36 + r * 18;
              const cy = 50 + r * 32;
              const pts = [0, 1, 2, 3, 4, 5]
                .map((k) => {
                  const a = (Math.PI / 3) * k - Math.PI / 6;
                  return `${(cx + 16 * Math.cos(a)).toFixed(1)},${(cy + 16 * Math.sin(a)).toFixed(1)}`;
                })
                .join(' ');
              const isP1 = (r === 0 && c === 1) || (r === 1 && c === 1) || (r === 2 && c === 1) || (r === 3 && c === 1);
              const isP2 = (r === 1 && c === 2) || (r === 1 && c === 3) || (r === 2 && c === 0);
              return (
                <polygon
                  key={`${r}-${c}`}
                  points={pts}
                  fill={isP1 ? 'url(#gt-hex-p1)' : isP2 ? 'url(#gt-hex-p2)' : '#1e293b'}
                  stroke={isP1 ? '#fecdd3' : isP2 ? '#bae6fd' : '#334155'}
                  strokeWidth="1.5"
                />
              );
            }),
          )}
        </svg>
      );

    case 'word-duel':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <linearGradient id="gt-word-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0e1b18" />
              <stop offset="100%" stopColor="#09111d" />
            </linearGradient>
          </defs>
          <rect width="320" height="200" fill="url(#gt-word-bg)" />
          {[
            { ch: 'S', bg: '#334155' },
            { ch: 'T', bg: '#334155' },
            { ch: 'U', bg: '#d97706' },
            { ch: 'D', bg: '#334155' },
            { ch: 'Y', bg: '#334155' },
          ].map((tile, i) => (
            <g key={`r0-${i}`}>
              <rect x={38 + i * 44} y="32" width="38" height="38" rx="8" fill={tile.bg} />
              <text x={57 + i * 44} y="58" textAnchor="middle" fontSize="18" fontWeight="800" fill="#ffffff">{tile.ch}</text>
            </g>
          ))}
          {[
            { ch: 'C', bg: '#d97706' },
            { ch: 'L', bg: '#334155' },
            { ch: 'O', bg: '#059669' },
            { ch: 'U', bg: '#d97706' },
            { ch: 'D', bg: '#334155' },
          ].map((tile, i) => (
            <g key={`r1-${i}`}>
              <rect x={38 + i * 44} y="78" width="38" height="38" rx="8" fill={tile.bg} />
              <text x={57 + i * 44} y="104" textAnchor="middle" fontSize="18" fontWeight="800" fill="#ffffff">{tile.ch}</text>
            </g>
          ))}
          {['F', 'O', 'C', 'U', 'S'].map((ch, i) => (
            <g key={`r2-${i}`}>
              <rect x={38 + i * 44} y="124" width="38" height="38" rx="8" fill="#10b981" stroke="#6ee7b7" strokeWidth="1.5" />
              <text x={57 + i * 44} y="150" textAnchor="middle" fontSize="18" fontWeight="800" fill="#ffffff">{ch}</text>
            </g>
          ))}
          <rect x="264" y="42" width="38" height="104" rx="10" fill="#111827" stroke="#334155" />
          {[0, 1, 2].map((r) =>
            [0, 1, 2, 3, 4].map((c) => (
              <rect
                key={`opp-${r}-${c}`}
                x={270 + c * 5.5}
                y={52 + r * 12}
                width="4"
                height="7"
                rx="1.5"
                fill={r === 2 && c < 3 ? '#10b981' : (r === 1 && c === 2 ? '#f59e0b' : '#475569')}
              />
            )),
          )}
        </svg>
      );

    case 'monopoly':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <linearGradient id="gt-mono-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1a120d" />
              <stop offset="55%" stopColor="#141923" />
              <stop offset="100%" stopColor="#0a1f28" />
            </linearGradient>
            <linearGradient id="gt-mono-sea" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#156173" />
              <stop offset="100%" stopColor="#0a3240" />
            </linearGradient>
            <linearGradient id="gt-mono-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f6d57a" />
              <stop offset="100%" stopColor="#b88424" />
            </linearGradient>
          </defs>
          <rect width="320" height="200" fill="url(#gt-mono-bg)" />
          <g transform="translate(160 106) scale(1 0.6) rotate(45)">
            <rect x="-92" y="-92" width="184" height="184" rx="12" fill="#3d2618" stroke="url(#gt-mono-gold)" strokeWidth="4" />
            <rect x="-82" y="-82" width="164" height="164" rx="6" fill="#f7f2e7" />
            <rect x="-56" y="-56" width="112" height="112" rx="4" fill="url(#gt-mono-sea)" stroke="#d49b35" strokeWidth="2" />
            {/* Regional color bands */}
            <rect x="-56" y="56" width="28" height="9" fill="#9a5c3a" />
            <rect x="-28" y="56" width="28" height="9" fill="#38bdf8" />
            <rect x="0" y="56" width="28" height="9" fill="#38bdf8" />
            <rect x="28" y="56" width="28" height="9" fill="#f59e0b" />
            <rect x="-65" y="-28" width="9" height="28" fill="#fb7185" />
            <rect x="-65" y="0" width="9" height="28" fill="#fb923c" />
            <rect x="-65" y="28" width="9" height="28" fill="#f59e0b" />
            <rect x="-56" y="-65" width="28" height="9" fill="#ef4444" />
            <rect x="-28" y="-65" width="28" height="9" fill="#ef4444" />
            <rect x="0" y="-65" width="28" height="9" fill="#eab308" />
            <rect x="28" y="-65" width="28" height="9" fill="#eab308" />
            <rect x="56" y="-56" width="9" height="28" fill="#10b981" />
            <rect x="56" y="-28" width="9" height="28" fill="#10b981" />
            <rect x="56" y="0" width="9" height="28" fill="#4f46e5" />
            <rect x="56" y="28" width="9" height="28" fill="#4f46e5" />
            {/* Golden S-shaped Vietnam silhouette */}
            <path
              d="M-6,-38 C8,-32 14,-20 2,-8 C-4,-2 12,10 18,22 C22,30 12,42 -4,40 C-8,34 6,28 2,16 C-2,4 -18,-8 -14,-22 C-12,-30 -18,-36 -6,-38 Z"
              fill="url(#gt-mono-gold)"
              opacity="0.92"
            />
          </g>
          {/* Twin ivory dice */}
          <g transform="translate(232 128) rotate(-14)">
            <rect width="26" height="26" rx="6" fill="#fff8eb" stroke="#cbb89a" strokeWidth="1.2" />
            <circle cx="13" cy="13" r="3.4" fill="#c81e1e" />
          </g>
          <g transform="translate(260 116) rotate(18)">
            <rect width="24" height="24" rx="5.5" fill="#fff8eb" stroke="#cbb89a" strokeWidth="1.2" />
            <circle cx="7" cy="7" r="2.2" fill="#1e293b" />
            <circle cx="17" cy="7" r="2.2" fill="#1e293b" />
            <circle cx="12" cy="12" r="2.2" fill="#1e293b" />
            <circle cx="7" cy="17" r="2.2" fill="#1e293b" />
            <circle cx="17" cy="17" r="2.2" fill="#1e293b" />
          </g>
          {/* Subtle Landmark 81 silhouette */}
          <path d="M166 56 L170 40 L172 54 L175 46 L177 58 L163 60 Z" fill="#fef3c7" opacity="0.92" />
        </svg>
      );

    case 'ludo':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <linearGradient id="gt-ludo-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1e1b33" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
          </defs>
          <rect width="320" height="200" fill="url(#gt-ludo-bg)" />
          <g transform="translate(160 102) scale(1 0.62) rotate(45)">
            <rect x="-82" y="-82" width="164" height="164" rx="14" fill="#f5efe2" stroke="#b45309" strokeWidth="6" />
            <rect x="-76" y="-76" width="58" height="58" rx="8" fill="#3b82f6" />
            <rect x="18" y="-76" width="58" height="58" rx="8" fill="#f59e0b" />
            <rect x="-76" y="18" width="58" height="58" rx="8" fill="#ef4444" />
            <rect x="18" y="18" width="58" height="58" rx="8" fill="#10b981" />
            <circle cx="-47" cy="-47" r="10" fill="#fff" opacity="0.9" />
            <circle cx="47" cy="-47" r="10" fill="#fff" opacity="0.9" />
            <circle cx="-47" cy="47" r="10" fill="#fff" opacity="0.9" />
            <circle cx="47" cy="47" r="10" fill="#fff" opacity="0.9" />
            <rect x="-14" y="-76" width="28" height="152" fill="#fde68a" opacity="0.35" />
            <rect x="-76" y="-14" width="152" height="28" fill="#fde68a" opacity="0.35" />
            <circle cx="0" cy="0" r="18" fill="#d97706" stroke="#fef3c7" strokeWidth="3" />
          </g>
          {/* Floating red horse pawn silhouette */}
          <g transform="translate(114 78)">
            <ellipse cx="0" cy="28" rx="13" ry="6" fill="#991b1b" />
            <path d="M-9 26 L-5 4 C-3 -4 7 -7 12 2 L4 8 L7 26 Z" fill="#ef4444" stroke="#fecaca" strokeWidth="1.2" />
          </g>
          {/* Glossy die */}
          <g transform="translate(220 112) rotate(12)">
            <rect width="34" height="34" rx="7" fill="#fff8eb" stroke="#d97706" strokeWidth="1.8" />
            <circle cx="10" cy="10" r="3" fill="#dc2626" />
            <circle cx="24" cy="10" r="3" fill="#dc2626" />
            <circle cx="10" cy="17" r="3" fill="#dc2626" />
            <circle cx="24" cy="17" r="3" fill="#dc2626" />
            <circle cx="10" cy="24" r="3" fill="#dc2626" />
            <circle cx="24" cy="24" r="3" fill="#dc2626" />
          </g>
        </svg>
      );

    case 'werewolf':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <linearGradient id="gt-ww-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="65%" stopColor="#1e1b4b" />
              <stop offset="100%" stopColor="#0c1921" />
            </linearGradient>
            <radialGradient id="gt-ww-fire" cx="50%" cy="55%" r="48%">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="45%" stopColor="#f97316" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="320" height="200" fill="url(#gt-ww-bg)" />
          {/* Full moon */}
          <circle cx="244" cy="48" r="28" fill="#fef3c7" opacity="0.92" />
          <circle cx="244" cy="48" r="44" fill="#fef3c7" opacity="0.12" />
          {/* Pine silhouettes */}
          <polygon points="32,160 56,88 80,160" fill="#0f2926" />
          <polygon points="62,165 88,98 114,165" fill="#13332f" />
          <polygon points="222,162 248,92 274,162" fill="#0f2926" />
          <polygon points="256,166 282,104 308,166" fill="#13332f" />
          {/* Campfire glow */}
          <circle cx="160" cy="144" r="56" fill="url(#gt-ww-fire)" />
          <rect x="140" y="156" width="40" height="8" rx="4" fill="#4a2e1a" transform="rotate(-14 160 160)" />
          <rect x="140" y="156" width="40" height="8" rx="4" fill="#5c3820" transform="rotate(14 160 160)" />
          <path d="M160 106 C174 126 178 144 160 156 C142 144 146 126 160 106 Z" fill="#f97316" />
          <path d="M160 122 C168 134 170 144 160 152 C150 144 152 134 160 122 Z" fill="#fde047" />
          {/* Glowing wolf eyes */}
          <ellipse cx="144" cy="70" rx="5" ry="2.6" fill="#ef4444" transform="rotate(14 144 70)" />
          <ellipse cx="176" cy="70" rx="5" ry="2.6" fill="#ef4444" transform="rotate(-14 176 70)" />
        </svg>
      );

    case 'solo-arena':
      return (
        <svg viewBox="0 0 320 200" className="gcard-svg" aria-hidden="true">
          <defs>
            <linearGradient id="gt-sa-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#172554" />
              <stop offset="55%" stopColor="#312e81" />
              <stop offset="100%" stopColor="#7c2d12" />
            </linearGradient>
            <linearGradient id="gt-sa-floor" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b2618" />
              <stop offset="100%" stopColor="#140c08" />
            </linearGradient>
            <linearGradient id="gt-sa-hp-l" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#fde047" />
            </linearGradient>
            <linearGradient id="gt-sa-hp-r" x1="1" y1="0" x2="0" y2="0">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#fde047" />
            </linearGradient>
            <linearGradient id="gt-sa-en" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#0284c7" />
              <stop offset="100%" stopColor="#7dd3fc" />
            </linearGradient>
            <radialGradient id="gt-sa-clash" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="35%" stopColor="#fde047" stopOpacity="0.9" />
              <stop offset="70%" stopColor="#f97316" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="320" height="200" fill="url(#gt-sa-sky)" />
          <rect x="0" y="140" width="320" height="60" fill="url(#gt-sa-floor)" />
          <line x1="0" y1="140" x2="320" y2="140" stroke="#fbbf24" strokeOpacity="0.55" strokeWidth="2" />
          {/* Top Arcade HP HUD */}
          <rect x="14" y="14" width="26" height="26" rx="6" fill="#0f172a" stroke="#60a5fa" strokeWidth="2" />
          <circle cx="27" cy="27" r="7" fill="#38bdf8" />
          <rect x="44" y="19" width="96" height="12" rx="4" fill="#0f172a" stroke="#94a3b8" strokeOpacity="0.4" />
          <rect x="46" y="21" width="76" height="8" rx="3" fill="url(#gt-sa-hp-l)" />
          <rect x="144" y="13" width="32" height="24" rx="6" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.5" />
          <text x="160" y="30" textAnchor="middle" fontSize="13" fontWeight="800" fill="#fef3c7">52</text>
          <rect x="180" y="19" width="96" height="12" rx="4" fill="#0f172a" stroke="#94a3b8" strokeOpacity="0.4" />
          <rect x="206" y="21" width="68" height="8" rx="3" fill="url(#gt-sa-hp-r)" />
          <rect x="280" y="14" width="26" height="26" rx="6" fill="#0f172a" stroke="#fb7185" strokeWidth="2" />
          <circle cx="293" cy="27" r="7" fill="#fb7185" />
          {/* Central energy clash geometry */}
          <line x1="68" y1="108" x2="160" y2="102" stroke="#38bdf8" strokeWidth="6" strokeLinecap="round" opacity="0.85" />
          <line x1="252" y1="108" x2="160" y2="102" stroke="#fb7185" strokeWidth="6" strokeLinecap="round" opacity="0.85" />
          <circle cx="160" cy="102" r="38" fill="url(#gt-sa-clash)" />
          <polygon points="160,68 168,94 194,102 168,110 160,136 152,110 126,102 152,94" fill="#ffffff" opacity="0.92" />
          <circle cx="76" cy="112" r="20" fill="#1e3a8a" stroke="#7dd3fc" strokeWidth="2.5" />
          <circle cx="244" cy="112" r="20" fill="#881337" stroke="#fda4af" strokeWidth="2.5" />
          {/* Bottom 3-Segment Energy Bars */}
          <rect x="16" y="170" width="22" height="18" rx="4" fill="#0c4a6e" stroke="#38bdf8" strokeWidth="1.5" />
          <text x="27" y="183" textAnchor="middle" fontSize="11" fontWeight="800" fill="#e0f2fe">2</text>
          <rect x="42" y="173" width="84" height="11" rx="3" fill="#0f172a" stroke="#38bdf8" strokeOpacity="0.45" />
          <rect x="44" y="175" width="60" height="7" rx="2" fill="url(#gt-sa-en)" />
          <rect x="282" y="170" width="22" height="18" rx="4" fill="#0c4a6e" stroke="#38bdf8" strokeWidth="1.5" />
          <text x="293" y="183" textAnchor="middle" fontSize="11" fontWeight="800" fill="#e0f2fe">1</text>
          <rect x="194" y="173" width="84" height="11" rx="3" fill="#0f172a" stroke="#38bdf8" strokeOpacity="0.45" />
          <rect x="234" y="175" width="42" height="7" rx="2" fill="url(#gt-sa-en)" />
        </svg>
      );
  }
}
