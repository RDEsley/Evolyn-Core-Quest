/**
 * Patch mínimo de áudio para PATCH /users/me.
 * Nunca incluir outras preferências — o backend mergePreferencias preserva o resto.
 * Volumes extras vivem no JSON de preferencias (sem migration).
 */

export type AudioVolumesPatch = {
  sfx_volume: number;
  click_volume: number;
  music_volume: number;
  notification_volume: number;
};

export type AudioPreferenciasPatch = {
  som_habilitado: boolean;
} & AudioVolumesPatch;

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0.7;
  return Math.max(0, Math.min(1, value));
}

/** Resolve volumes independentes a partir de preferencias (com fallbacks). */
export function resolveAudioVolumes(prefs: {
  sfx_volume?: number | null;
  click_volume?: number | null;
  music_volume?: number | null;
  notification_volume?: number | null;
} | null | undefined): AudioVolumesPatch {
  const sfx = clampVolume(prefs?.sfx_volume ?? 0.7);
  return {
    sfx_volume: sfx,
    click_volume: clampVolume(prefs?.click_volume ?? sfx),
    music_volume: clampVolume(prefs?.music_volume ?? sfx),
    notification_volume: clampVolume(prefs?.notification_volume ?? sfx),
  };
}

export function buildAudioPreferenciasPatch(
  somHabilitado: boolean,
  volumes: number | Partial<AudioVolumesPatch>,
): AudioPreferenciasPatch {
  if (typeof volumes === 'number') {
    const sfx = clampVolume(volumes);
    return {
      som_habilitado: somHabilitado,
      sfx_volume: sfx,
      click_volume: sfx,
      music_volume: sfx,
      notification_volume: sfx,
    };
  }
  const resolved = resolveAudioVolumes(volumes);
  return {
    som_habilitado: somHabilitado,
    ...resolved,
  };
}

type AudioWrite = (som: boolean, volumes: AudioVolumesPatch) => Promise<void>;

/**
 * Persistência serial com coalesce: enquanto um write roda, novos valores
 * só atualizam o pending; ao terminar, grava de novo se houver pending.
 * Last-write-wins real no banco sem framework.
 */
export function createCoalescingAudioPersister(write: AudioWrite) {
  let inFlight = false;
  let pending: { som: boolean; volumes: AudioVolumesPatch } | null = null;
  let chain: Promise<void> = Promise.resolve();

  async function drain(): Promise<void> {
    if (inFlight) return;
    inFlight = true;
    try {
      while (pending) {
        const next = pending;
        pending = null;
        await write(next.som, next.volumes);
      }
    } finally {
      inFlight = false;
      if (pending) {
        await drain();
      }
    }
  }

  return {
    /** Agenda o valor mais recente; UI pode refletir na hora. */
    persist(som: boolean, volumes: AudioVolumesPatch | number): Promise<void> {
      pending = {
        som,
        volumes: typeof volumes === 'number' ? resolveAudioVolumes({ sfx_volume: volumes }) : volumes,
      };
      chain = chain.then(drain).catch(() => {
        /* mantém a cadeia viva */
      });
      return chain;
    },
  };
}
