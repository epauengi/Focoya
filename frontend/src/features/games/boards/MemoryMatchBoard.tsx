import { useEffect, useRef } from 'react';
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
import { playFlip, playSuccess } from '../engine/gameSound';
import type { GameBoardProps } from './boardTypes';

type MemoryCardDto = {
  index: number;
  matchedBy: number;
  revealed: boolean;
  symbolId: number | null;
};

const SYMBOLS = [
  { Icon: Sun, color: '#d97706', tint: 'rgba(245, 158, 11, 0.14)', label: 'Mặt trời' },
  { Icon: Moon, color: '#2563eb', tint: 'rgba(59, 130, 246, 0.14)', label: 'Mặt trăng' },
  { Icon: Flame, color: '#e11d48', tint: 'rgba(244, 63, 94, 0.14)', label: 'Ngọn lửa' },
  { Icon: Leaf, color: '#059669', tint: 'rgba(16, 185, 129, 0.14)', label: 'Lá cây' },
  { Icon: Gem, color: '#0284c7', tint: 'rgba(14, 165, 233, 0.14)', label: 'Kim cương' },
  { Icon: Compass, color: '#7c3aed', tint: 'rgba(139, 92, 246, 0.14)', label: 'La bàn' },
  { Icon: Feather, color: '#db2777', tint: 'rgba(236, 72, 153, 0.14)', label: 'Lông vũ' },
  { Icon: Sparkles, color: '#ca8a04', tint: 'rgba(234, 179, 8, 0.16)', label: 'Ngôi sao' },
];

export function MemoryMatchBoard({ gameState, canAct, soundEnabled, onAction }: GameBoardProps) {
  const state = gameState.state;
  const cards = Array.isArray(state.cards) ? (state.cards as MemoryCardDto[]) : [];
  const resolving = Boolean(state.resolving);

  const openCount = cards.filter((c) => c.revealed || c.symbolId !== null || c.matchedBy !== 0).length;
  const matchedPairs = gameState.inMatchScoreP1 + gameState.inMatchScoreP2;
  const prevCountsRef = useRef<{ open: number; matched: number } | null>(null);

  useEffect(() => {
    const prev = prevCountsRef.current;
    if (prev !== null) {
      if (matchedPairs > prev.matched) {
        playSuccess(soundEnabled);
      } else if (openCount > prev.open) {
        playFlip(soundEnabled);
      }
    }
    prevCountsRef.current = { open: openCount, matched: matchedPairs };
  }, [openCount, matchedPairs, soundEnabled]);

  return (
    <div className="mem-wrap">
      <div className="mem-score-strip">
        <span className="mem-score-pill mem-score-pill--p1">
          {gameState.player1?.displayName ?? 'P1'}: {gameState.inMatchScoreP1} cặp
        </span>
        <span className="mem-score-pill mem-score-pill--p2">
          {gameState.player2?.displayName ?? 'P2'}: {gameState.inMatchScoreP2} cặp
        </span>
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
                animate={{
                  rotateY: isFaceUp ? 180 : 0,
                  scale: card.matchedBy !== 0 ? [1, 1.07, 1] : 1,
                }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              >
                <span className="mem-card-back" aria-hidden="true">
                  <span className="mem-foil-frame">
                    <i />
                  </span>
                </span>
                <span className="mem-card-front" aria-hidden="true">
                  {IconComp && symbol && (
                    <>
                      <span className="mem-medallion" style={{ background: symbol.tint }}>
                        <IconComp size={26} strokeWidth={2.1} color={symbol.color} />
                      </span>
                      <span className="mem-card-label">{symbol.label}</span>
                    </>
                  )}
                </span>
              </motion.div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
