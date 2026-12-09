import { Link } from 'react-router';
import { Clock, Users, Zap } from 'lucide-react';
import type { GameMeta } from '../engine/gameCatalog';
import { GameThumbnail } from './GameThumbnails';

export function GameCard({
  game,
  openTableCount,
}: {
  game: GameMeta;
  openTableCount: number;
}) {
  return (
    <Link to={`/games/${game.id}`} className="gcard">
      <div className="gcard-thumb">
        <GameThumbnail gameType={game.id} />
        <span className="gcard-category">{game.category}</span>
        {openTableCount > 0 && (
          <span className="gcard-live-pill">
            <i aria-hidden="true" />
            {openTableCount} bàn mở
          </span>
        )}
      </div>

      <div className="gcard-body">
        <div className="gcard-title-row">
          <h3>{game.name}</h3>
        </div>
        <p className="gcard-desc">{game.shortDescription}</p>
        <div className="gcard-meta">
          <span>
            {game.mode === 'SIMULTANEOUS' ? <Zap size={13} aria-hidden="true" /> : <Users size={13} aria-hidden="true" />}
            {game.mode === 'SIMULTANEOUS' ? 'Đấu đồng thời' : 'Theo lượt 1v1'}
          </span>
          <span>
            <Clock size={13} aria-hidden="true" />
            {game.estimatedDuration}
          </span>
        </div>
      </div>
    </Link>
  );
}
