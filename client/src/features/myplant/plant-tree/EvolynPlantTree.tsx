import { useId, type CSSProperties } from 'react';
import { EVOLYN_PLANT_THEMES } from './plant-tree-themes';
import { resolvePlantTreeGrowth, seededTreeOffset } from './plant-tree-growth';
import type {
  EvolynGrassVariant,
  EvolynPlantPaletteOverrides,
  EvolynPlantQuality,
  EvolynPlantStage,
  EvolynPlantTheme,
} from './plant-tree.types';
import './evolyn-plant-tree.css';

export interface EvolynPlantTreeProps {
  stage?: EvolynPlantStage;
  theme?: EvolynPlantTheme;
  size?: number | string;
  growthDay?: number;
  seed?: string;
  animated?: boolean;
  quality?: EvolynPlantQuality;
  health?: number;
  grassVariant?: EvolynGrassVariant;
  palette?: EvolynPlantPaletteOverrides;
  className?: string;
}

const canopyClusters = [
  { x: 207, y: 91, scale: 0.72, sway: 'evolyn-plant-tree__cluster--crown' },
  { x: 155, y: 126, scale: 0.71, sway: 'evolyn-plant-tree__cluster--left' },
  { x: 209, y: 137, scale: 0.79, sway: 'evolyn-plant-tree__cluster--center' },
  { x: 260, y: 128, scale: 0.72, sway: 'evolyn-plant-tree__cluster--right' },
  { x: 121, y: 174, scale: 0.75, sway: 'evolyn-plant-tree__cluster--left' },
  { x: 174, y: 186, scale: 0.73, sway: 'evolyn-plant-tree__cluster--center' },
  { x: 235, y: 183, scale: 0.76, sway: 'evolyn-plant-tree__cluster--right' },
  { x: 296, y: 170, scale: 0.68, sway: 'evolyn-plant-tree__cluster--right' },
  { x: 148, y: 222, scale: 0.63, sway: 'evolyn-plant-tree__cluster--left' },
  { x: 258, y: 221, scale: 0.65, sway: 'evolyn-plant-tree__cluster--right' },
] as const;

const grassTufts = [
  { x: 103, y: 329, angle: -30, scale: 1.1 }, { x: 126, y: 340, angle: 18, scale: 0.8 },
  { x: 151, y: 330, angle: -12, scale: 0.9 }, { x: 177, y: 343, angle: 24, scale: 0.72 },
  { x: 244, y: 341, angle: -20, scale: 0.82 }, { x: 273, y: 329, angle: 19, scale: 1 },
  { x: 300, y: 340, angle: -26, scale: 0.82 }, { x: 322, y: 328, angle: 17, scale: 0.9 },
] as const;

const stageTitle: Record<EvolynPlantStage, string> = {
  seedling: 'broto',
  young: 'jovem',
  mature: 'madura',
  evolved: 'evoluída',
};

export function EvolynPlantTree({
  stage = 'mature',
  theme = 'default',
  size,
  growthDay,
  seed = 'evolyn',
  animated = true,
  quality = 'auto',
  health = 1,
  grassVariant = 'meadow',
  palette,
  className,
}: EvolynPlantTreeProps) {
  const id = useId().replace(/:/g, '');
  const growth = resolvePlantTreeGrowth(growthDay, stage);
  const base = EVOLYN_PLANT_THEMES[theme];
  const leaf = { ...base.leaf, ...palette?.leaf };
  const trunk = { ...base.trunk, ...palette?.trunk };
  const ground = { ...base.ground, ...palette?.ground };
  const accent = palette?.accent ?? base.accent;
  const aura = palette?.aura ?? base.aura;
  const normalizedHealth = Number.isFinite(health) ? Math.max(0, Math.min(1, health)) : 1;
  const showDetails = quality === 'high' || (quality === 'auto' && growth.canopyCount >= 8);
  const classes = [
    'evolyn-plant-tree',
    `evolyn-plant-tree--${theme}`,
    `evolyn-plant-tree--${stage}`,
    `evolyn-plant-tree--grass-${grassVariant}`,
    animated ? 'is-animated' : 'is-static',
    className,
  ].filter(Boolean).join(' ');
  const cssVariables = {
    '--tree-leaf-deep': leaf.deep,
    '--tree-leaf-mid': leaf.mid,
    '--tree-leaf-light': leaf.light,
    '--tree-leaf-vein': leaf.vein,
    '--tree-trunk-deep': trunk.deep,
    '--tree-trunk-mid': trunk.mid,
    '--tree-trunk-light': trunk.light,
    '--tree-grass': ground.grass,
    '--tree-grass-light': ground.grassLight,
    '--tree-soil': ground.soil,
    '--tree-soil-light': ground.soilLight,
    '--tree-accent': accent,
    '--tree-aura': aura,
    '--tree-health': normalizedHealth,
    ...(size !== undefined ? { '--tree-size': typeof size === 'number' ? `${size}px` : size } : {}),
  } as CSSProperties;

  return (
    <div
      className={classes}
      style={cssVariables}
      data-quality={quality}
      data-stage={stage}
      data-growth-day={growth.day}
      data-growth-phase={`d${growth.phase}`}
      data-grass={grassVariant}
    >
      <span className="evolyn-plant-tree__aura" aria-hidden="true" />
      <svg
        className="evolyn-plant-tree__art"
        style={cssVariables}
        viewBox="0 0 420 410"
        role="img"
        aria-labelledby={`${id}-title`}
        focusable="false"
      >
        <title id={`${id}-title`}>{`MyPlant Evolyn, árvore ${stageTitle[stage]}`}</title>
        <defs>
          <linearGradient id={`${id}-trunk`} x1="0" y1="0" x2="1" y2="0.2">
            <stop offset="0" stopColor="var(--tree-trunk-deep)" />
            <stop offset="0.48" stopColor="var(--tree-trunk-mid)" />
            <stop offset="1" stopColor="var(--tree-trunk-light)" />
          </linearGradient>
          <radialGradient id={`${id}-leaf`} cx="33%" cy="20%" r="86%">
            <stop offset="0" stopColor="var(--tree-leaf-light)" />
            <stop offset="0.54" stopColor="var(--tree-leaf-mid)" />
            <stop offset="1" stopColor="var(--tree-leaf-deep)" />
          </radialGradient>
          <linearGradient id={`${id}-grass`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--tree-grass-light)" />
            <stop offset="1" stopColor="var(--tree-grass)" />
          </linearGradient>
          <linearGradient id={`${id}-soil`} x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0" stopColor="var(--tree-soil-light)" />
            <stop offset="1" stopColor="var(--tree-soil)" />
          </linearGradient>
          <filter id={`${id}-shadow`} x="-25%" y="-60%" width="150%" height="220%">
            <feGaussianBlur stdDeviation="8" />
          </filter>
        </defs>

        <ellipse cx="210" cy="345" rx="130" ry="20" fill="#183b2d" opacity=".2" filter={`url(#${id}-shadow)`} />

        <g className="evolyn-plant-tree__terrain">
          <path d="M78 321C84 337 138 354 210 354S336 337 342 321L334 335C316 350 268 360 210 360S104 350 86 335Z" fill={`url(#${id}-soil)`} />
          <path d="M78 321C83 304 136 291 210 291S337 304 342 321C336 338 282 349 210 349S84 338 78 321Z" fill={`url(#${id}-grass)`} stroke="var(--tree-grass-light)" strokeWidth="3" />
          <path d="M92 319C102 307 149 299 210 299S318 307 328 319C318 331 269 339 210 339S102 331 92 319Z" fill="none" stroke="#d8f3ac" strokeWidth="2" opacity=".56" />
          <ellipse cx="210" cy="326" rx="70" ry="17" fill="#255a3a" opacity=".16" />
          <path d="M81 320 94 326 99 318 106 329 116 322 121 331 133 325 140 334 151 328 158 337 171 331 180 339 192 333 201 340 211 334 221 340 231 332 243 338 252 329 264 334 273 324 285 329 293 319 305 324 315 317 328 321" fill="none" stroke="var(--tree-grass-light)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" opacity=".86" />
          {grassTufts.map(({ x, y, angle, scale }) => (
            <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`} className="evolyn-plant-tree__grass-tuft">
              <path d="M0 0C-3-10-2-17 1-23M1 0C5-11 9-15 12-18M0 0C-7-7-11-10-15-11" fill="none" stroke="var(--tree-grass-light)" strokeWidth="3" strokeLinecap="round" />
            </g>
          ))}
          <circle cx="105" cy="321" r="3.5" fill="var(--tree-accent)" opacity=".85" />
          <circle cx="306" cy="322" r="2.5" fill="var(--tree-accent)" opacity=".78" />
        </g>

        <g
          className="evolyn-plant-tree__growth"
            transform={`translate(210 331) scale(${growth.scale}) translate(-210 -331)`}
        >
          <g className="evolyn-plant-tree__branches" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M210 334C198 299 204 268 211 239 218 212 210 181 213 145" stroke={`url(#${id}-trunk)`} strokeWidth="24" />
            <path opacity={growth.branchCount >= 1 ? 1 : 0} d="M204 297C181 274 152 251 124 222" stroke={`url(#${id}-trunk)`} strokeWidth="15" />
            <path opacity={growth.branchCount >= 2 ? 1 : 0} d="M207 282C232 257 270 240 306 208" stroke={`url(#${id}-trunk)`} strokeWidth="15" />
            <path opacity={growth.branchCount >= 3 ? 1 : 0} d="M210 242C185 218 171 191 169 161" stroke={`url(#${id}-trunk)`} strokeWidth="12" />
            <path opacity={growth.branchCount >= 4 ? 1 : 0} d="M214 231C244 211 261 186 267 157" stroke={`url(#${id}-trunk)`} strokeWidth="12" />
            <path opacity={growth.branchCount >= 5 ? 1 : 0} d="M210 190C198 168 197 145 205 125" stroke={`url(#${id}-trunk)`} strokeWidth="10" />
            <path opacity={growth.branchCount >= 3 ? .72 : 0} d="M203 298C186 285 166 274 148 270M233 262C254 252 274 245 291 232M177 211C163 199 151 185 145 172M249 207C263 195 278 184 288 169" stroke="var(--tree-trunk-light)" strokeWidth="3.5" />
            <path d="M196 320C181 329 170 331 154 328M217 326C234 331 247 330 260 325" stroke={`url(#${id}-trunk)`} strokeWidth="9" />
            <path d="M208 306C205 283 209 267 213 250" stroke="var(--tree-trunk-light)" strokeWidth="3" opacity=".66" />
          </g>

          <g className="evolyn-plant-tree__canopy">
            {canopyClusters.slice(0, growth.canopyCount).map(({ x, y, scale, sway }, index) => {
              const offset = seededTreeOffset(seed, index);
              return (
              <g
                key={`${x}-${y}`}
                className={`evolyn-plant-tree__cluster ${sway}`}
                transform={`translate(${x + offset * 3} ${y + offset * 2}) scale(${scale * (1 + offset * 0.025)})`}
                style={{ '--cluster-delay': `${(index % 5) * -0.38}s` } as CSSProperties}
              >
                <path d="M-42 10C-51 2-48-12-37-19-35-32-20-39-8-31 1-46 20-42 25-29 42-31 52-14 43-1 53 11 43 28 27 27 20 42 1 43-9 31-21 39-37 31-36 19-47 18-49 13-42 10Z" fill={`url(#${id}-leaf)`} stroke="var(--tree-leaf-deep)" strokeWidth="2" />
                <path d="M-32 8C-23-1-17-8-7-17M-5 23C2 9 7-2 10-22M13 18C20 8 29 3 39 1" fill="none" stroke="var(--tree-leaf-vein)" strokeWidth="2.15" strokeLinecap="round" opacity=".7" />
                <path d="M-29-12C-20-24-9-28 1-25M13-29C22-31 31-24 34-17" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity=".28" />
                <circle cx="-23" cy="8" r="2.3" fill="var(--tree-leaf-light)" opacity=".85" />
                <circle cx="23" cy="-12" r="1.8" fill="var(--tree-leaf-light)" opacity=".82" />
              </g>
              );
            })}
          </g>
        </g>

        {showDetails ? (
          <g className="evolyn-plant-tree__fireflies" aria-hidden="true">
            <circle cx="111" cy="246" r="3" fill="var(--tree-accent)" />
            <circle cx="314" cy="243" r="2.5" fill="var(--tree-accent)" />
            <circle cx="286" cy="104" r="2" fill="var(--tree-accent)" />
          </g>
        ) : null}
      </svg>
    </div>
  );
}
