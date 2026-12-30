import { useMemo, useState } from 'react';
import { Check, Crown, Lock, Play, Shuffle, Sparkles } from 'lucide-react';
import { CharacterAvatarImage } from '../../../character/CharacterAvatarImage';
import { makePresetAppearance } from '../../../character/characterModel';
import { SoloArenaPreview3D, type PreviewMoveCommand } from './SoloArenaPreview3D';
import {
  ARCHETYPE_FILTERS,
  ARCHETYPE_LABELS,
  getFighterSpec,
  getStageSpec,
  type FighterArchetype,
  type SkillDelivery,
  type SoloArenaFighterRosterEntry,
  type SoloArenaStageSpec,
  type SoloArenaState,
} from './soloArenaTypes';

const DELIVERY_LABELS: Record<SkillDelivery, string> = {
  MELEE_STRIKE: 'Cận chiến 3 nhịp',
  DASH_STRIKE: 'Lướt đột kích',
  PROJECTILE: 'Đạn tầm xa',
  MULTI_SHOT: 'Chùm 3 đạn',
  AOE_BURST: 'Xung kích vùng',
  BEAM: 'Tia xuyên sân',
  METEOR: 'Giáng thiên thạch',
  HEAL_SHOCKWAVE: 'Hồi phục & xung kích',
};

type PreviewMoveKey = 'ATTACK' | 'SKILL_1' | 'SKILL_2' | 'ULTIMATE';
type PreviewMotionKey = 'IDLE' | 'RUN' | 'DASH' | 'JUMP' | 'CROUCH' | 'INTRO' | 'AIR_ATTACK' | 'VICTORY';

const PREVIEW_MOTION_TABS: readonly { key: PreviewMotionKey; label: string }[] = [
  { key: 'IDLE', label: 'Đứng' },
  { key: 'RUN', label: 'Chạy' },
  { key: 'DASH', label: 'Lướt' },
  { key: 'JUMP', label: 'Nhảy' },
  { key: 'CROUCH', label: 'Đỡ' },
  { key: 'INTRO', label: 'Chào sân' },
  { key: 'AIR_ATTACK', label: 'Không chiến' },
  { key: 'VICTORY', label: 'Thắng' },
];

interface SoloArenaFighterSelectProps {
  arenaState: SoloArenaState;
  roster: SoloArenaFighterRosterEntry[];
  stages: SoloArenaStageSpec[];
  mySlot: 'P1' | 'P2' | null;
  p1DisplayName: string;
  p2DisplayName: string;
  canAct: boolean;
  onSelectFighter: (fighterCode: string) => void;
  onLockFighter: (fighterCode: string) => void;
  onSelectStage: (stageKey: string) => void;
}

export function SoloArenaFighterSelect({
  arenaState,
  roster,
  stages,
  mySlot,
  p1DisplayName,
  p2DisplayName,
  canAct,
  onSelectFighter,
  onLockFighter,
  onSelectStage,
}: SoloArenaFighterSelectProps) {
  const [archetypeFilter, setArchetypeFilter] = useState<'ALL' | FighterArchetype>('ALL');
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [previewMove, setPreviewMove] = useState<PreviewMoveCommand | null>(null);
  const [previewedMoveKey, setPreviewedMoveKey] = useState<PreviewMoveKey>('ATTACK');
  const [activeMotion, setActiveMotion] = useState<PreviewMotionKey>('IDLE');
  const [slowMo, setSlowMo] = useState(false);
  const reducedMotion = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  const triggerPreview = (action: PreviewMoveKey) => {
    setPreviewedMoveKey(action);
    setActiveMotion('IDLE');
    setPreviewMove((prev) => ({ action, seq: (prev?.seq ?? 0) + 1 }));
  };

  const triggerMotion = (action: PreviewMotionKey) => {
    setActiveMotion(action);
    setPreviewMove((prev) => ({ action, seq: (prev?.seq ?? 0) + 1 }));
  };

  const myRuntime = mySlot ? arenaState.fighters[mySlot] : null;
  const p1Spec = getFighterSpec(arenaState.fighters.P1.fighterCode, roster);
  const p2Spec = getFighterSpec(arenaState.fighters.P2.fighterCode, roster);
  const activeCode = myRuntime?.fighterCode ?? p1Spec.code;
  const activeEntry = useMemo(
    () => roster.find((e) => e.spec.code === activeCode) ?? roster[0],
    [roster, activeCode],
  );
  const activeStage = getStageSpec(arenaState.stage);

  const filteredRoster = useMemo(() => {
    return roster.filter((entry) => {
      if (ownedOnly && !entry.owned) return false;
      if (archetypeFilter !== 'ALL' && entry.spec.archetype !== archetypeFilter) return false;
      return true;
    });
  }, [roster, archetypeFilter, ownedOnly]);

  const ownedCount = useMemo(() => roster.filter((e) => e.owned).length, [roster]);

  const handleRandom = () => {
    if (!mySlot || !canAct || myRuntime?.locked) return;
    const pool = filteredRoster.length > 0 ? filteredRoster : roster;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) onSelectFighter(pick.spec.code);
  };

  const moveEntries = useMemo(() => {
    if (!activeEntry) return [];
    const s = activeEntry.spec;
    return [
      {
        key: 'ATTACK' as const,
        kbd: 'J',
        name: s.normalCombo.name,
        meta: `${s.normalCombo.damage}×3`,
        deliveryLabel: DELIVERY_LABELS[s.normalCombo.delivery],
        description: s.normalCombo.description,
        isUlt: false,
      },
      {
        key: 'SKILL_1' as const,
        kbd: 'U',
        name: s.skill1.name,
        meta: `${(s.skill1.cooldownMs / 1000).toFixed(1)}s`,
        deliveryLabel: DELIVERY_LABELS[s.skill1.delivery],
        description: s.skill1.description,
        isUlt: false,
      },
      {
        key: 'SKILL_2' as const,
        kbd: 'I',
        name: s.skill2.name,
        meta: `${(s.skill2.cooldownMs / 1000).toFixed(1)}s`,
        deliveryLabel: DELIVERY_LABELS[s.skill2.delivery],
        description: s.skill2.description,
        isUlt: false,
      },
      {
        key: 'ULTIMATE' as const,
        kbd: 'L',
        name: s.ultimate.name,
        meta: '1–2 vạch',
        deliveryLabel: DELIVERY_LABELS[s.ultimate.delivery],
        description: s.ultimate.description,
        isUlt: true,
      },
    ];
  }, [activeEntry]);

  const activeMove = moveEntries.find((m) => m.key === previewedMoveKey) ?? moveEntries[0];

  return (
    <div
      className="sa-select-shell"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(10, 14, 26, 0.9), rgba(9, 13, 24, 0.96)), url(${activeStage.backdropUrl})`,
      }}
      aria-label="Chọn nhân vật cố định cho trận đối kháng 1v1"
    >
      {/* Slim flat matchup header */}
      <div className="sa-select-top">
        <div className={`sa-sel-preview is-p1${arenaState.fighters.P1.locked ? ' is-locked' : ''}`}>
          <div className="sa-sel-portrait" style={{ borderColor: p1Spec.accentHex }}>
            <CharacterAvatarImage
              appearance={makePresetAppearance(p1Spec.code)}
              variant="bust"
              pose={arenaState.fighters.P1.locked ? 'BREAK' : 'IDLE'}
              className="sa-sel-portrait-img"
              alt={p1Spec.name}
            />
          </div>
          <div className="sa-sel-meta">
            <strong>{p1Spec.name}</strong>
            <span>{p1DisplayName}</span>
          </div>
          <em className={`sa-sel-status${arenaState.fighters.P1.locked ? ' is-ready' : ''}`}>
            {arenaState.fighters.P1.locked ? <><Check size={12} aria-hidden="true" /> Đã khóa</> : 'Đang chọn'}
          </em>
        </div>

        <div className="sa-sel-center">
          <span className="sa-sel-vs">VS</span>
          <span className="sa-sel-format">
            {arenaState.roundsToWin === 1 ? 'BO1' : 'BO3'} · {activeStage.name}
          </span>
        </div>

        <div className={`sa-sel-preview is-p2${arenaState.fighters.P2.locked ? ' is-locked' : ''}`}>
          <em className={`sa-sel-status${arenaState.fighters.P2.locked ? ' is-ready' : ''}`}>
            {arenaState.fighters.P2.locked ? <><Check size={12} aria-hidden="true" /> Đã khóa</> : 'Đang chọn'}
          </em>
          <div className="sa-sel-meta">
            <strong>{p2Spec.name}</strong>
            <span>{p2DisplayName}</span>
          </div>
          <div className="sa-sel-portrait" style={{ borderColor: p2Spec.accentHex }}>
            <CharacterAvatarImage
              appearance={makePresetAppearance(p2Spec.code)}
              variant="bust"
              pose={arenaState.fighters.P2.locked ? 'BREAK' : 'IDLE'}
              className="sa-sel-portrait-img"
              alt={p2Spec.name}
            />
          </div>
        </div>
      </div>

      {/* Main 2-column layout: clean roster on left, open 3D showcase on right */}
      <div className="sa-select-body">
        <div className="sa-roster-col">
          <div className="sa-filter-bar">
            <div className="sa-arch-tabs" role="group" aria-label="Lọc theo hệ nhân vật">
              {ARCHETYPE_FILTERS.map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`sa-arch-tab${archetypeFilter === key ? ' is-active' : ''}`}
                  aria-pressed={archetypeFilter === key}
                  onClick={() => setArchetypeFilter(key)}
                >
                  {ARCHETYPE_LABELS[key]}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={`sa-owned-toggle${ownedOnly ? ' is-active' : ''}`}
              aria-pressed={ownedOnly}
              onClick={() => setOwnedOnly((v) => !v)}
            >
              <Crown size={13} aria-hidden="true" />
              <span>Sở hữu ({ownedCount})</span>
            </button>
          </div>

          <div className="sa-roster-grid" role="listbox" aria-label="Danh sách 24 nhân vật cố định">
            {filteredRoster.map((entry) => {
              const { spec, owned } = entry;
              const isSelected = activeCode === spec.code;
              const p1Picked = arenaState.fighters.P1.fighterCode === spec.code;
              const p2Picked = arenaState.fighters.P2.fighterCode === spec.code;
              return (
                <button
                  key={spec.code}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={!mySlot || !canAct || Boolean(myRuntime?.locked)}
                  className={`sa-roster-tile${isSelected ? ' is-selected' : ''}${owned ? ' is-owned' : ''}`}
                  style={{ '--fighter-accent': spec.accentHex } as React.CSSProperties}
                  onClick={() => onSelectFighter(spec.code)}
                >
                  <CharacterAvatarImage
                    appearance={makePresetAppearance(spec.code)}
                    variant="head"
                    size={104}
                    className="sa-tile-avatar"
                    alt={spec.name}
                  />
                  <span className="sa-tile-scrim" aria-hidden="true" />
                  <span className="sa-tile-name">{spec.name}</span>
                  {owned && (
                    <span className="sa-tile-crown" title="Đã sở hữu trong /character">
                      <Crown size={10} aria-hidden="true" />
                    </span>
                  )}
                  {p1Picked && <span className="sa-tile-pin is-p1">P1</span>}
                  {p2Picked && <span className="sa-tile-pin is-p2">P2</span>}
                </button>
              );
            })}
            {filteredRoster.length === 0 && (
              <div className="sa-roster-empty">
                Không có nhân vật nào khớp bộ lọc hiện tại.
              </div>
            )}
          </div>

          {/* Sleek stage thumbnail strip */}
          <div className="sa-stage-strip" role="group" aria-label="Chọn võ đài thi đấu">
            {stages.map((st) => (
              <button
                key={st.key}
                type="button"
                disabled={!mySlot || !canAct}
                className={`sa-stage-chip${arenaState.stage === st.key ? ' is-active' : ''}`}
                aria-pressed={arenaState.stage === st.key}
                style={{ backgroundImage: `url(${st.backdropUrl})` }}
                onClick={() => onSelectStage(st.key)}
              >
                <span className="sa-stage-chip-label">{st.name}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Open Unframed 3D Showcase */}
        {activeEntry && (
          <aside className="sa-inspector" style={{ '--fighter-accent': activeEntry.spec.accentHex } as React.CSSProperties}>
            <div className="sa-inspector-stage">
              <SoloArenaPreview3D
                fighterCode={activeEntry.spec.code}
                spec={activeEntry.spec}
                previewMove={previewMove}
                reducedMotion={reducedMotion}
                slowMo={slowMo}
              />
              {!reducedMotion && (
                <button
                  type="button"
                  className={`sa-slowmo-toggle${slowMo ? ' is-active' : ''}`}
                  aria-pressed={slowMo}
                  onClick={() => setSlowMo((v) => !v)}
                >
                  Chậm 0.35×
                </button>
              )}
              <span className="sa-preview-hint">Kéo để xoay 3D</span>
              {!reducedMotion && (
                <div className="sa-preview-motions" role="group" aria-label="Xem thử hoạt ảnh di chuyển">
                  {PREVIEW_MOTION_TABS.map((mt) => (
                    <button
                      key={mt.key}
                      type="button"
                      className={`sa-motion-pill${activeMotion === mt.key ? ' is-active' : ''}`}
                      aria-pressed={activeMotion === mt.key}
                      onClick={() => triggerMotion(mt.key)}
                    >
                      {mt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="sa-inspector-identity">
              <div className="sa-inspector-name-row">
                <h2>{activeEntry.spec.name}</h2>
                <span className="sa-inspector-arch">{activeEntry.spec.archetypeLabel}</span>
                {activeEntry.owned && (
                  <span className="sa-tag-owned">
                    <Crown size={11} aria-hidden="true" />
                    Đã sở hữu
                  </span>
                )}
              </div>
              <p className="sa-inspector-epithet">{activeEntry.spec.title}</p>
            </div>

            <dl className="sa-stat-strip" aria-label="Chỉ số nhân vật">
              <div className="sa-stat-cell">
                <dt>Máu</dt>
                <dd>{activeEntry.spec.maxHp}</dd>
              </div>
              <div className="sa-stat-cell">
                <dt>Tấn công</dt>
                <dd>{Math.round(activeEntry.spec.attackScale * 100)}%</dd>
              </div>
              <div className="sa-stat-cell">
                <dt>Tốc độ</dt>
                <dd>{Math.round(activeEntry.spec.moveSpeed * 100)}</dd>
              </div>
            </dl>

            <div className="sa-move-tabs" role="group" aria-label="Xem trước chiêu thức">
              {moveEntries.map((mv) => (
                <button
                  key={mv.key}
                  type="button"
                  className={`sa-move-tab${mv.isUlt ? ' is-ult' : ''}${previewedMoveKey === mv.key ? ' is-active' : ''}`}
                  aria-pressed={previewedMoveKey === mv.key}
                  onMouseEnter={() => setPreviewedMoveKey(mv.key)}
                  onFocus={() => setPreviewedMoveKey(mv.key)}
                  onClick={() => triggerPreview(mv.key)}
                >
                  <div className="sa-move-tab-top">
                    <kbd>{mv.kbd}</kbd>
                    <span className="sa-move-meta">
                      {mv.meta}
                      <Play size={9} aria-hidden="true" />
                    </span>
                  </div>
                  <strong className="sa-move-tab-name">
                    {mv.isUlt && <Sparkles size={11} aria-hidden="true" />}
                    <span>{mv.name}</span>
                  </strong>
                </button>
              ))}
            </div>

            {activeMove && (
              <p className="sa-move-detail" aria-live="polite">
                <span className="sa-move-delivery">{activeMove.deliveryLabel}</span>
                <span>{activeMove.description}</span>
              </p>
            )}

            <div className="sa-select-actions">
              {mySlot ? (
                <>
                  <button
                    type="button"
                    className="sa-btn-random"
                    disabled={!canAct || Boolean(myRuntime?.locked)}
                    onClick={handleRandom}
                  >
                    <Shuffle size={15} aria-hidden="true" />
                    <span>Ngẫu nhiên</span>
                  </button>
                  <button
                    type="button"
                    className={`sa-btn-lock${myRuntime?.locked ? ' is-locked' : ''}`}
                    disabled={!canAct || Boolean(myRuntime?.locked)}
                    onClick={() => onLockFighter(activeCode)}
                  >
                    {myRuntime?.locked ? (
                      <>
                        <Check size={16} aria-hidden="true" />
                        <span>Đã khóa — Chờ đối thủ…</span>
                      </>
                    ) : (
                      <>
                        <Lock size={16} aria-hidden="true" />
                        <span>Khóa nhân vật</span>
                      </>
                    )}
                  </button>
                </>
              ) : (
                <div className="sa-spec-banner">Đang xem với tư cách khán giả</div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
