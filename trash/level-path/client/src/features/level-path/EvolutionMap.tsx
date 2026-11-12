import type { CSSProperties } from 'react';
import { Check, Cloud, Flag, LockKeyhole, Play, Sparkles, Sprout, Star } from 'lucide-react';
import {
  isMegaPlantLevel,
  type LevelRewardTrackNode,
  type LevelRewardTrackResponse,
} from '@shared/progression/level-reward-types';
import { levelPathNormalGiftRollCount } from '@shared/progression/level-path-gifts';
import { RewardChest } from './EvolutionLandscape';
import { isRewardConcealed, regionAppearance, LEVELS_PER_REGION } from './evolution-map';

const NODE_X = [32, 66, 73, 45, 25, 49, 74, 58, 30, 52];
const ROW_HEIGHT = 140;

export function EvolutionMap({
  track,
  region,
  selectedLevel,
  disabled,
  onSelect,
}: {
  track: LevelRewardTrackResponse;
  region: number;
  selectedLevel: number | null;
  disabled: boolean;
  onSelect: (level: number) => void;
}) {
  const start = region * LEVELS_PER_REGION + 1;
  const nodes = track.nodes.filter(
    (node) => node.level >= start && node.level < start + LEVELS_PER_REGION,
  );
  const height = nodes.length * ROW_HEIGHT + 82;
  const points = nodes.map((_, index) => ({ x: NODE_X[index] * 4, y: index * ROW_HEIGHT + 86 }));
  const segments = points.slice(1).map((point, index) => {
    const previous = points[index];
    const middle = (previous.y + point.y) / 2;
    return `M ${previous.x} ${previous.y} C ${previous.x} ${middle}, ${point.x} ${middle}, ${point.x} ${point.y}`;
  });
  const appearance = regionAppearance(region);

  return (
    <section
      className="evolution-map"
      data-region={appearance.theme}
      aria-label={`Mapa: ${appearance.name}`}
    >
      <div className="evolution-map__intro">
        <span>
          <Sprout size={14} aria-hidden /> EXPLORE SUA JORNADA
        </span>
        <p>Toque nos baús para descobrir as recompensas.</p>
      </div>
      <div
        className="evolution-map__terrain"
        style={{ '--map-height': `${height}px` } as CSSProperties}
      >
        <svg
          className="evolution-map__trail"
          viewBox={`0 0 400 ${height}`}
          preserveAspectRatio="none"
          aria-hidden
        >
          {segments.map((path, index) => (
            <g key={nodes[index].level}>
              <path d={path} className="evolution-map__trail-shadow" />
              <path d={path} className="evolution-map__trail-bed" />
              <path
                d={path}
                className={`evolution-map__trail-line${nodes[index + 1].level <= track.currentLevel ? ' is-travelled' : ''}`}
              />
            </g>
          ))}
        </svg>
        <div className="evolution-map__scenery" aria-hidden>
          <span className="evolution-scenery evolution-scenery--tree evolution-scenery--one">
            <i />
            <i />
            <i />
          </span>
          <span className="evolution-scenery evolution-scenery--lake" />
          <span className="evolution-scenery evolution-scenery--tree evolution-scenery--two">
            <i />
            <i />
            <i />
          </span>
          <span className="evolution-scenery evolution-scenery--crystals">
            <i />
            <i />
            <i />
          </span>
          <span className="evolution-scenery evolution-scenery--flowers">
            <i />
            <i />
            <i />
          </span>
          <span className="evolution-scenery evolution-scenery--compass">
            <Star size={35} strokeWidth={1} />
          </span>
        </div>
        <ol className="evolution-map__nodes" aria-label="Etapas deste trecho">
          {nodes.map((node, index) => (
            <MapNode
              key={node.level}
              node={node}
              x={NODE_X[index]}
              concealed={isRewardConcealed(node, track)}
              selected={node.level === selectedLevel}
              disabled={disabled}
              onSelect={onSelect}
            />
          ))}
        </ol>
      </div>
      <footer className="evolution-map__horizon">
        {track.isMaxLevel && nodes.at(-1)?.level === track.currentLevel ? (
          <Star size={25} aria-hidden />
        ) : (
          <Cloud size={28} aria-hidden />
        )}
        <strong>
          {track.isMaxLevel && nodes.at(-1)?.level === track.currentLevel
            ? 'Uma jornada extraordinária!'
            : 'Sua jornada continua'}
        </strong>
        <p>
          {track.isMaxLevel && nodes.at(-1)?.level === track.currentLevel
            ? 'Você chegou ao último nível. Celebre cada passo até aqui.'
            : 'Ganhe XP para revelar os próximos tesouros.'}
        </p>
      </footer>
    </section>
  );
}

function MapNode({
  node,
  x,
  concealed,
  selected,
  disabled,
  onSelect,
}: {
  node: LevelRewardTrackNode;
  x: number;
  concealed: boolean;
  selected: boolean;
  disabled: boolean;
  onSelect: (level: number) => void;
}) {
  const bonus = node.reward.lane === 'premium';
  const mega = isMegaPlantLevel(node.level);
  const gifts = levelPathNormalGiftRollCount(node.level, node.reward.lane) + (mega ? 1 : 0);
  const lockedByAd = node.lockedByAd ?? node.lockedByPass;
  const state = node.claimed
    ? 'claimed'
    : node.canClaim
      ? 'ready'
      : concealed
        ? 'hidden'
        : lockedByAd
          ? 'ad'
          : 'locked';
  const status = node.claimed
    ? 'Coletado'
    : node.canClaim
      ? 'Disponível'
      : concealed
        ? 'A descobrir'
        : lockedByAd
          ? 'Anúncio'
          : 'Bloqueado';
  return (
    <li
      id={`level-path-node-${node.level}`}
      className="evolution-node"
      style={{ '--node-x': `${x}%` } as CSSProperties}
    >
      <button
        type="button"
        className={`evolution-node__button${selected ? ' is-selected' : ''}${node.isCurrent ? ' is-current' : ''}`}
        data-state={state}
        data-mega={mega && !concealed}
        disabled={disabled}
        aria-current={node.isCurrent ? 'step' : undefined}
        aria-label={`Nível ${node.level}. ${status}.${!concealed && mega ? ' Mega Plant.' : ''} Ver recompensas.`}
        aria-haspopup="dialog"
        onClick={() => onSelect(node.level)}
      >
        {node.isCurrent ? (
          <span className="evolution-node__you">
            <Flag size={10} aria-hidden /> VOCÊ ESTÁ AQUI
          </span>
        ) : null}
        <span className="evolution-node__pedestal" aria-hidden>
          {concealed ? (
            <Cloud className="evolution-node__mystery" size={42} />
          ) : (
            <RewardChest mega={mega} bonus={bonus} className="evolution-node__chest" />
          )}
          <span className="evolution-node__state-icon">
            {node.claimed ? (
              <Check size={14} />
            ) : node.canClaim ? (
              <Sparkles size={14} />
            ) : !concealed && lockedByAd ? (
              <Play size={12} />
            ) : (
              <LockKeyhole size={12} />
            )}
          </span>
          {!concealed && gifts > 1 ? (
            <span className="evolution-node__quantity">×{gifts}</span>
          ) : null}
        </span>
        <span className="evolution-node__level">Nível {node.level}</span>
        <span className="evolution-node__status">
          {!concealed && mega && !node.claimed && !node.canClaim ? 'Mega Plant' : status}
        </span>
      </button>
    </li>
  );
}
