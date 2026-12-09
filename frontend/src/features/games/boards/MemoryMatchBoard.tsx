import { motion } from 'motion/react';
import {
  Compass,
  Feather,
  Flame,
  Gem,
  Leaf,
  Moon,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { GameBoardProps } from './boardTypes';

type MemoryCardDto = {
  index: number;
  matchedBy: number;
  revealed: boolean;
  symbolId: number | null;
};

const SYMBOLS = [
  { Icon: Sun, color: '#f59e0b', label: 'Mặt trời' },
  { Icon: Moon, color: '#60a5fa', label: 'Mặt trăng' },
  { Icon: Flame, color: '#fb7185', label: 'Ngọn lửa' },
  { Icon: Leaf, color: '#34d399', label: 'Lá cây' },
  { Icon: Gem, color: '#38bdf8', label: 'Kim cương' },
  { Icon: Compass, color: '#a78bfa', label: 'La bàn' },
  { Icon: Feather, color: '#f472b6', label: 'Lông vũ' },
  { Icon: Sparkles, color: '#facc15', label: 'Ngôi sao' },
];

export function MemoryMatchBoard({ gameState, canAct, onAction }: GameBoardProps) {
  const state = gameState.state;
  const cards = Array.isArray(state.cards) ? (state.cards as MemoryCardDto[]) : [];
  const resolving = Boolean(state.resolving);

  return (
    <div className="mem-wrap">
      <div className="mem-score-strip">
        <span className="mem-score-pill mem-score-pill--p1">P1: {gameState.inMatchScoreP1} cặp</span>
        <span className="mem-score-pill mem-score-pill--p2">P2: {gameState.inMatchScoreP2} cặp</span>
      </div>

      <div className="mem-grid" role="grid" aria-label="Bảng lật thẻ 4 nhân 4">
        {cards.map((card) => {
          const isFaceUp = card.matchedBy !== 0 || card.revealed || card.symbolId !== null;
          const symbol = card.symbolId !== null ? SYMBOLS[card.symbolId % SYMBOLS.length] : null;
          const clickable = canAct && !resolving && !isFaceUp && card.matchedBy === 0;
          const IconComp = symbol?.Icon;

          return (
            <button
              key={card.index}
              type="button"
              role="gridcell"
              className={`mem-card${isFaceUp ? ' is-open' : ''}${card.matchedBy === 1 ? ' is-p1' : card.matchedBy === 2 ? ' is-p2' : ''}${clickable ? ' is-clickable' : ''}`}
              disabled={!clickable}
              aria-label={isFaceUp && symbol ? `Thẻ ${card.index + 1}: ${symbol.label}` : `Thẻ úp ${card.index + 1}`}
              onClick={() => {
                if (clickable) onAction('FLIP', { index: card.index });
              }}
            >
              <motion.div
                className="mem-card-inner"
                animate={{ rotateY: isFaceUp ? 180 : 0 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                <span className="mem-card-back" aria-hidden="true">
                  <i />
                </span>
                <span className="mem-card-front" aria-hidden="true">
                  {IconComp && symbol && <IconComp size={28} strokeWidth={2.1} color={symbol.color} />}
                </span>
              </motion.div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
