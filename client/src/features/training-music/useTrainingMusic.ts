import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TRAINING_MUSIC_TRACKS, shuffleTrainingTracks } from './training-music-tracks';
import {
  readBlockedTrainingTrackIds,
  TRAINING_MUSIC_PREFERENCES_EVENT,
} from './training-track-preferences';

/** Ausente ou `1` = mutado (padrão). Só toca quando o user desmuta no player. */
const MUTE_KEY = 'evolyn:training-music-muted';
const CROSSFADE_MS = 2_400;
const FADE_IN_MS = 1_100;
const FADE_OUT_MS = 620;
const CROSSFADE_LEAD_SECONDS = CROSSFADE_MS / 1_000 + 0.35;

function readMutedDefault(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) !== '0';
  } catch {
    return true;
  }
}

type VolumeTarget = { audio: HTMLAudioElement; from: number; to: number };

/**
 * Música de fundo do treino. Começa mutada; o botão 🎵 do player liga/desliga.
 * Usa o volume de música do usuário e respeita o mute geral junto do mute local.
 */
export function useTrainingMusic(active: boolean, musicVolume: number, soundEnabled = true) {
  const [blockedTrackIds, setBlockedTrackIds] = useState(readBlockedTrainingTrackIds);
  const blockedTrackKey = blockedTrackIds.join('|');
  const blockedTrackSet = useMemo(() => new Set(blockedTrackIds), [blockedTrackIds]);
  const allowedTracks = useMemo(
    () => TRAINING_MUSIC_TRACKS.filter((track) => !blockedTrackSet.has(track.id)),
    [blockedTrackSet],
  );
  const allowedSources = useMemo(() => allowedTracks.map((track) => track.src), [allowedTracks]);
  const available = allowedSources.length > 0;
  const [locallyMuted, setLocallyMuted] = useState(readMutedDefault);
  const [blocked, setBlocked] = useState(false);
  const [currentLabel, setCurrentLabel] = useState<string | null>(null);
  const players = useRef<HTMLAudioElement[]>([]);
  const activeIndex = useRef(0);
  const queue = useRef<string[]>([]);
  const currentTrack = useRef<string | undefined>(undefined);
  const transitionRunning = useRef(false);
  const animationFrame = useRef<number | undefined>(undefined);
  const animationGeneration = useRef(0);

  const targetVolume = Math.min(0.55, Math.max(0, musicVolume * 0.72));
  const effectiveEnabled = available && active && !locallyMuted && soundEnabled && targetVolume > 0;
  const targetVolumeRef = useRef(targetVolume);
  const effectiveEnabledRef = useRef(effectiveEnabled);

  useEffect(() => {
    targetVolumeRef.current = targetVolume;
    effectiveEnabledRef.current = effectiveEnabled;
  }, [effectiveEnabled, targetVolume]);

  const nextTrack = useCallback(() => {
    if (!available) return undefined;
    if (queue.current.length === 0) {
      queue.current = shuffleTrainingTracks(allowedSources, currentTrack.current);
    }
    const next = queue.current.shift() ?? allowedSources[0];
    if (!next) return undefined;
    currentTrack.current = next;
    const match = allowedTracks.find((track) => track.src === next);
    setCurrentLabel(match?.label ?? 'Playlist');
    return next;
  }, [available, allowedSources, allowedTracks]);

  useEffect(() => {
    const updateBlockedTracks = (event: Event) => {
      const detail = event instanceof CustomEvent && Array.isArray(event.detail)
        ? event.detail.filter((id): id is string => typeof id === 'string')
        : readBlockedTrainingTrackIds();
      setBlockedTrackIds(detail);
    };
    window.addEventListener(TRAINING_MUSIC_PREFERENCES_EVENT, updateBlockedTracks);
    window.addEventListener('storage', updateBlockedTracks);
    return () => {
      window.removeEventListener(TRAINING_MUSIC_PREFERENCES_EVENT, updateBlockedTracks);
      window.removeEventListener('storage', updateBlockedTracks);
    };
  }, []);

  const animateVolumes = useCallback((targets: VolumeTarget[], duration: number, complete?: () => void) => {
    const generation = ++animationGeneration.current;
    if (animationFrame.current !== undefined) cancelAnimationFrame(animationFrame.current);
    const started = performance.now();
    const step = (now: number) => {
      if (generation !== animationGeneration.current) return;
      const linear = Math.min(1, (now - started) / duration);
      const progress = linear * linear * (3 - 2 * linear);
      targets.forEach(({ audio, from, to }) => {
        audio.volume = Math.min(1, Math.max(0, from + (to - from) * progress));
      });
      if (linear < 1) animationFrame.current = requestAnimationFrame(step);
      else {
        animationFrame.current = undefined;
        complete?.();
      }
    };
    animationFrame.current = requestAnimationFrame(step);
  }, []);

  const playActive = useCallback(async (fadeIn = true) => {
    const current = players.current[activeIndex.current];
    if (!current || !effectiveEnabledRef.current || document.hidden) return;
    try {
      if (!current.src) {
        const next = nextTrack();
        if (!next) return;
        current.src = next;
      }
      if (fadeIn) current.volume = 0;
      await current.play();
      setBlocked(false);
      animateVolumes(
        [{ audio: current, from: current.volume, to: targetVolumeRef.current }],
        fadeIn ? FADE_IN_MS : 240,
      );
    } catch {
      setBlocked(true);
    }
  }, [animateVolumes, nextTrack]);

  useEffect(() => {
    queue.current = [];
    const currentIsBlocked = currentTrack.current
      ? !allowedSources.includes(currentTrack.current)
      : false;
    if (!currentIsBlocked) return;
    players.current.forEach((audio) => {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    });
    currentTrack.current = undefined;
    activeIndex.current = 0;
    transitionRunning.current = false;
    setCurrentLabel(null);
    if (effectiveEnabledRef.current) void playActive(true);
  }, [blockedTrackKey, allowedSources, playActive]);

  const advance = useCallback(async () => {
    if (transitionRunning.current || players.current.length < 2 || !effectiveEnabledRef.current) return;
    transitionRunning.current = true;
    const fromIndex = activeIndex.current;
    const from = players.current[fromIndex]!;
    const toIndex = fromIndex === 0 ? 1 : 0;
    const to = players.current[toIndex]!;
    const next = nextTrack();
    if (!next) {
      transitionRunning.current = false;
      return;
    }
    to.src = next;
    to.currentTime = 0;
    to.volume = 0;
    try {
      await to.play();
      setBlocked(false);
    } catch {
      setBlocked(true);
      transitionRunning.current = false;
      return;
    }
    animateVolumes(
      [
        { audio: from, from: from.volume, to: 0 },
        { audio: to, from: 0, to: targetVolumeRef.current },
      ],
      CROSSFADE_MS,
      () => {
        from.pause();
        from.removeAttribute('src');
        activeIndex.current = toIndex;
        transitionRunning.current = false;
      },
    );
  }, [animateVolumes, nextTrack]);

  useEffect(() => {
    if (!available) return undefined;
    const first = new Audio();
    const second = new Audio();
    first.preload = 'auto';
    second.preload = 'none';
    first.volume = 0;
    players.current = [first, second];

    const nearingEnd = (event: Event) => {
      const audio = event.currentTarget as HTMLAudioElement;
      if (audio !== players.current[activeIndex.current]) return;
      if (Number.isFinite(audio.duration) && audio.duration - audio.currentTime <= CROSSFADE_LEAD_SECONDS) {
        void advance();
      }
    };
    const ended = (event: Event) => {
      if (event.currentTarget === players.current[activeIndex.current]) void advance();
    };
    players.current.forEach((audio) => {
      audio.addEventListener('timeupdate', nearingEnd);
      audio.addEventListener('ended', ended);
    });

    return () => {
      animationGeneration.current += 1;
      if (animationFrame.current !== undefined) cancelAnimationFrame(animationFrame.current);
      players.current.forEach((audio) => {
        audio.removeEventListener('timeupdate', nearingEnd);
        audio.removeEventListener('ended', ended);
        audio.pause();
        audio.removeAttribute('src');
      });
      players.current = [];
    };
  }, [advance, available]);

  useEffect(() => {
    const current = players.current[activeIndex.current];
    if (!current) return;
    if (!effectiveEnabled) {
      animateVolumes(
        players.current.map((audio) => ({ audio, from: audio.volume, to: 0 })),
        FADE_OUT_MS,
        () => {
          players.current.forEach((audio) => audio.pause());
          transitionRunning.current = false;
        },
      );
      return;
    }

    void playActive(current.currentTime === 0 || current.paused);
    const unlock = () => void playActive(true);
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [animateVolumes, effectiveEnabled, playActive]);

  useEffect(() => {
    if (!effectiveEnabled || transitionRunning.current) return;
    const current = players.current[activeIndex.current];
    if (!current || current.paused) return;
    animateVolumes([{ audio: current, from: current.volume, to: targetVolume }], 280);
  }, [animateVolumes, effectiveEnabled, targetVolume]);

  useEffect(() => {
    const onVisibility = () => {
      const current = players.current[activeIndex.current];
      if (!current) return;
      if (document.hidden) current.pause();
      else if (effectiveEnabled) void playActive(true);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [effectiveEnabled, playActive]);

  const toggle = useCallback(() => {
    if (!available) return;
    if (blocked && !locallyMuted) {
      void playActive(true);
      return;
    }
    setLocallyMuted((current) => {
      const next = !current;
      try {
        localStorage.setItem(MUTE_KEY, next ? '1' : '0');
      } catch {
        /* ignore quota */
      }
      return next;
    });
  }, [available, blocked, locallyMuted, playActive]);

  return {
    available,
    muted: locallyMuted || !available || !soundEnabled || targetVolume === 0,
    blocked,
    currentLabel,
    toggle,
  };
}
