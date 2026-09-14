/**
 * SFX/música de eventos Evolyn (não substituem o sound pack configurável).
 * Assets em `client/public/media/sounds/events/`.
 */
export const EVOLYN_EVENT_SOUNDS = {
  levelUp: {
    path: '/media/sounds/events/levelup.mp3',
    channel: 'sfx' as const,
    /** Ganho local moderado sobre sfx_volume. */
    gain: 0.92,
  },
  streakUp: {
    path: '/media/sounds/events/streakup.mp3',
    channel: 'sfx' as const,
    gain: 0.82,
  },
  frozenStreak: {
    path: '/media/sounds/events/frozen-streak-sound.mp3',
    channel: 'sfx' as const,
    gain: 0.8,
  },
  giftOpening: {
    path: '/media/sounds/events/opening-gift.mp3',
    channel: 'sfx' as const,
    gain: 0.78,
  },
  plantGrownUp: {
    path: '/media/sounds/events/plant-grown-up.mp3',
    channel: 'sfx' as const,
    gain: 0.88,
  },
  plantWatering: {
    path: '/media/sounds/events/water-sound-regar-planta.mp3',
    channel: 'sfx' as const,
    /** Mais baixo para conviver com música ambiente do MyPlant. */
    gain: 0.52,
  },
  /** Staged — sem hook (boot é gate curto; autoplay bloqueado). */
  appOpening: {
    path: '/media/sounds/events/opening.mp3',
    channel: 'music' as const,
    gain: 0.65,
  },
  /** Staged — sem correspondência inequívoca de sequência animada. */
  animatedMusic: {
    path: '/media/sounds/events/animated-music.mp3',
    channel: 'music' as const,
    gain: 0.65,
  },
} as const;

export type EvolynEventSoundKey = keyof typeof EVOLYN_EVENT_SOUNDS;

/** Eventos com playback ativo no app. */
export const EVOLYN_EVENT_SOUNDS_WIRED = [
  'levelUp',
  'streakUp',
  'frozenStreak',
  'giftOpening',
  'plantGrownUp',
  'plantWatering',
] as const satisfies readonly EvolynEventSoundKey[];

/** Assets versionados mas ainda sem fluxo de produto. */
export const EVOLYN_EVENT_SOUNDS_STAGED = ['appOpening', 'animatedMusic'] as const satisfies readonly EvolynEventSoundKey[];

export type EventSoundSlot =
  | 'levelUp'
  | 'streakUp'
  | 'frozen'
  | 'giftOpening'
  | 'plantGrowth'
  | 'plantWater';
