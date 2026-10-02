import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TRAINING_MUSIC_TRACKS, shuffleTrainingTracks } from './training-music-tracks';
import {
  readBlockedTrainingTrackIds,
  TRAINING_MUSIC_PREFERENCES_EVENT,
} from './training-track-preferences';

const MUTE_KEY = 'evolyn:training-music-muted';
const CROSSFADE_MS = 2_400;
const FADE_IN_MS = 1_100;
const FADE_OUT_MS = 620;
const CROSSFADE_LEAD_SECONDS = CROSSFADE_MS / 1_000 + 0.35;
const HISTORY_LIMIT = 10;

function readMutedDefault(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) !== '0';
  } catch {
    return true;
  }
}

type VolumeTarget = { audio: HTMLAudioElement; from: number; to: number };

export interface TrainingMusicPlaybackController {
  available: boolean;
  muted: boolean;
  playing: boolean;
  currentTrackId: string | null;
  blockedTrackIds: string[];
  toggleMute: () => void;
  togglePlayback: () => void;
  next: () => void;
  previous: () => void;
  selectTrack: (trackId: string) => void;
}

/** Música do treino em duas decks, com controles de reprodução compartilhados pela mini player e playlist. */
export function useTrainingMusic(active: boolean, musicVolume: number, soundEnabled = true) {
  const [blockedTrackIds, setBlockedTrackIds] = useState(readBlockedTrainingTrackIds);
  const blockedTrackKey = blockedTrackIds.join('|');
  const blockedTrackSet = useMemo(() => new Set(blockedTrackIds), [blockedTrackIds]);
  const allowedTracks = useMemo(
    () => TRAINING_MUSIC_TRACKS.filter((track) => !blockedTrackSet.has(track.id)),
    [blockedTrackSet],
  );
  const available = allowedTracks.length > 0;
  const [locallyMuted, setLocallyMuted] = useState(readMutedDefault);
  const [blocked, setBlocked] = useState(false);
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const players = useRef<HTMLAudioElement[]>([]);
  const activeIndex = useRef(0);
  const queue = useRef<string[]>([]);
  const currentTrackIdRef = useRef<string | null>(null);
  const transitionRunning = useRef(false);
  const animationFrame = useRef<number | undefined>(undefined);
  const animationGeneration = useRef(0);
  const selectionGeneration = useRef(0);
  const history = useRef<string[]>([]);
  const future = useRef<string[]>([]);
  const manuallyPaused = useRef(false);
  const resumeOnVisible = useRef(false);
  const playingRef = useRef(false);
  const locallyMutedRef = useRef(locallyMuted);
  const activeRef = useRef(active);
  const soundEnabledRef = useRef(soundEnabled);
  const targetVolume = Math.min(0.55, Math.max(0, musicVolume * 0.72));
  const targetVolumeRef = useRef(targetVolume);
  const effectiveEnabled = available && active && !locallyMuted && soundEnabled && targetVolume > 0;
  const effectiveEnabledRef = useRef(effectiveEnabled);
  const allowedTracksRef = useRef(allowedTracks);

  useEffect(() => {
    locallyMutedRef.current = locallyMuted;
    activeRef.current = active;
    soundEnabledRef.current = soundEnabled;
    targetVolumeRef.current = targetVolume;
    effectiveEnabledRef.current = effectiveEnabled;
    allowedTracksRef.current = allowedTracks;
  }, [active, allowedTracks, effectiveEnabled, locallyMuted, soundEnabled, targetVolume]);

  const setCurrentTrack = useCallback((trackId: string | null) => {
    currentTrackIdRef.current = trackId;
    setCurrentTrackId(trackId);
  }, []);

  const setPlaybackState = useCallback((isPlaying: boolean) => {
    playingRef.current = isPlaying;
    setPlaying(isPlaying);
  }, []);

  const clearInactivePlayers = useCallback(() => {
    const current = players.current[activeIndex.current];
    players.current.forEach((audio) => {
      if (audio === current) return;
      audio.pause();
      audio.removeAttribute('src');
      audio.volume = 0;
    });
  }, []);

  const persistMuted = useCallback((next: boolean) => {
    if (next) selectionGeneration.current += 1;
    locallyMutedRef.current = next;
    effectiveEnabledRef.current =
      available && activeRef.current && !next && soundEnabledRef.current && targetVolumeRef.current > 0;
    setLocallyMuted(next);
    try {
      localStorage.setItem(MUTE_KEY, next ? '1' : '0');
    } catch {
      /* Keep playback controls available when storage is unavailable. */
    }
  }, [available]);

  const recordHistory = useCallback((trackId: string | null) => {
    if (!trackId) return;
    history.current = [...history.current, trackId].slice(-HISTORY_LIMIT);
    future.current = [];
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

  const pickNextTrackId = useCallback(() => {
    const tracks = allowedTracksRef.current;
    if (tracks.length === 0) return undefined;
    const ids = tracks.map((track) => track.id);
    if (queue.current.length === 0) {
      queue.current = shuffleTrainingTracks(ids, currentTrackIdRef.current ?? undefined);
    }
    return queue.current.shift() ?? ids[0];
  }, []);

  const playActive = useCallback(async (fadeIn = true, ignoreManualPause = false) => {
    const current = players.current[activeIndex.current];
    if (
      !current ||
      !effectiveEnabledRef.current ||
      document.hidden ||
      transitionRunning.current ||
      (manuallyPaused.current && !ignoreManualPause)
    ) return;
    const generation = selectionGeneration.current;
    try {
      if (!current.src) {
        const nextId = pickNextTrackId();
        const track = allowedTracksRef.current.find((item) => item.id === nextId);
        if (!nextId || !track) return;
        current.src = track.src;
        setCurrentTrack(nextId);
      }
      if (fadeIn) current.volume = 0;
      setPlaybackState(true);
      await current.play();
      if (generation !== selectionGeneration.current) return;
      if (!effectiveEnabledRef.current || document.hidden || (manuallyPaused.current && !ignoreManualPause)) {
        current.pause();
        setPlaybackState(false);
        return;
      }
      setBlocked(false);
      setPlaybackState(true);
      animateVolumes(
        [{ audio: current, from: current.volume, to: targetVolumeRef.current }],
        fadeIn ? FADE_IN_MS : 240,
      );
    } catch {
      if (generation !== selectionGeneration.current) return;
      setBlocked(true);
      setPlaybackState(false);
    }
  }, [animateVolumes, pickNextTrackId, setCurrentTrack, setPlaybackState]);

  const switchToTrack = useCallback(async (trackId: string) => {
    const track = allowedTracksRef.current.find((item) => item.id === trackId);
    if (!track || !players.current.length || !activeRef.current || !soundEnabledRef.current || targetVolumeRef.current <= 0) return;

    const generation = ++selectionGeneration.current;
    animationGeneration.current += 1;
    if (animationFrame.current !== undefined) cancelAnimationFrame(animationFrame.current);
    animationFrame.current = undefined;
    transitionRunning.current = false;
    players.current.forEach((audio) => {
      audio.pause();
      audio.volume = 0;
      audio.removeAttribute('src');
    });
    activeIndex.current = 0;
    queue.current = [];
    setCurrentTrack(trackId);
    setPlaybackState(false);
    manuallyPaused.current = false;
    resumeOnVisible.current = false;

    const audio = players.current[0];
    if (!audio) return;
    audio.src = track.src;
    if (locallyMutedRef.current) persistMuted(false);
    setPlaybackState(true);
    try {
      await audio.play();
      if (generation !== selectionGeneration.current) return;
      if (!effectiveEnabledRef.current || document.hidden || manuallyPaused.current) {
        audio.pause();
        setPlaybackState(false);
        return;
      }
      setBlocked(false);
      setPlaybackState(true);
      animateVolumes([{ audio, from: 0, to: targetVolumeRef.current }], FADE_IN_MS);
    } catch {
      if (generation !== selectionGeneration.current) return;
      setBlocked(true);
      setPlaybackState(false);
    }
  }, [animateVolumes, persistMuted, setCurrentTrack, setPlaybackState]);

  const selectTrack = useCallback((trackId: string) => {
    if (!activeRef.current || !soundEnabledRef.current || targetVolumeRef.current <= 0 || !allowedTracksRef.current.some((track) => track.id === trackId)) return;
    if (trackId === currentTrackIdRef.current) {
      if (!playingRef.current) {
        manuallyPaused.current = false;
        if (locallyMutedRef.current && soundEnabledRef.current && targetVolumeRef.current > 0) persistMuted(false);
        void playActive(true, true);
      }
      return;
    }
    recordHistory(currentTrackIdRef.current);
    void switchToTrack(trackId);
  }, [persistMuted, playActive, recordHistory, switchToTrack]);

  const next = useCallback(() => {
    if (!activeRef.current || !soundEnabledRef.current || targetVolumeRef.current <= 0 || allowedTracksRef.current.length === 0) return;
    const futureId = future.current.pop();
    const nextId = futureId ?? pickNextTrackId();
    if (!nextId || nextId === currentTrackIdRef.current) return;
    if (futureId && currentTrackIdRef.current) {
      history.current = [...history.current, currentTrackIdRef.current].slice(-HISTORY_LIMIT);
    } else {
      recordHistory(currentTrackIdRef.current);
    }
    void switchToTrack(nextId);
  }, [pickNextTrackId, recordHistory, switchToTrack]);

  const previous = useCallback(() => {
    if (!activeRef.current || !soundEnabledRef.current || targetVolumeRef.current <= 0) return;
    while (history.current.length > 0) {
      const previousId = history.current.pop();
      if (!previousId || !allowedTracksRef.current.some((track) => track.id === previousId)) continue;
      if (currentTrackIdRef.current) future.current.push(currentTrackIdRef.current);
      void switchToTrack(previousId);
      return;
    }
    const current = allowedTracksRef.current.find((track) => track.id === currentTrackIdRef.current);
    if (current && players.current[activeIndex.current]) {
      const audio = players.current[activeIndex.current]!;
      selectionGeneration.current += 1;
      animationGeneration.current += 1;
      if (animationFrame.current !== undefined) cancelAnimationFrame(animationFrame.current);
      animationFrame.current = undefined;
      transitionRunning.current = false;
      clearInactivePlayers();
      audio.currentTime = 0;
      manuallyPaused.current = false;
      if (locallyMutedRef.current && soundEnabledRef.current && targetVolumeRef.current > 0) persistMuted(false);
      void playActive(true, true);
    }
  }, [clearInactivePlayers, persistMuted, playActive, switchToTrack]);

  const togglePlayback = useCallback(() => {
    if (!available || !activeRef.current || !soundEnabledRef.current || targetVolumeRef.current <= 0) return;
    if (playingRef.current) {
      manuallyPaused.current = true;
      resumeOnVisible.current = false;
      selectionGeneration.current += 1;
      animationGeneration.current += 1;
      if (animationFrame.current !== undefined) cancelAnimationFrame(animationFrame.current);
      animationFrame.current = undefined;
      players.current.forEach((audio) => audio.pause());
      transitionRunning.current = false;
      clearInactivePlayers();
      setPlaybackState(false);
      return;
    }
    manuallyPaused.current = false;
    if (locallyMutedRef.current) persistMuted(false);
    void playActive(true, true);
  }, [available, clearInactivePlayers, persistMuted, playActive, setPlaybackState]);

  const toggleMute = useCallback(() => {
    if (!available) return;
    const nextMuted = !locallyMutedRef.current;
    persistMuted(nextMuted);
    if (!nextMuted) {
      manuallyPaused.current = false;
      void playActive(true, true);
    }
  }, [available, persistMuted, playActive]);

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

  const allowedTrackKey = allowedTracks.map((track) => track.id).join('|');
  useEffect(() => {
    queue.current = [];
    future.current = future.current.filter((id) => allowedTrackKey.split('|').includes(id));
    history.current = history.current.filter((id) => allowedTrackKey.split('|').includes(id));
    const currentIsBlocked = currentTrackIdRef.current && !allowedTrackKey.split('|').includes(currentTrackIdRef.current);
    if (!currentIsBlocked) return;
    const blockedTrack = TRAINING_MUSIC_TRACKS.find((track) => track.id === currentTrackIdRef.current);
    const blockedIndex = blockedTrack?.index ?? 0;
    const replacement = allowedTracksRef.current.find((track) => track.index > blockedIndex)
      ?? allowedTracksRef.current[0];
    selectionGeneration.current += 1;
    animationGeneration.current += 1;
    if (animationFrame.current !== undefined) cancelAnimationFrame(animationFrame.current);
    players.current.forEach((audio) => {
      audio.pause();
      audio.removeAttribute('src');
      audio.volume = 0;
    });
    activeIndex.current = 0;
    transitionRunning.current = false;
    setPlaybackState(false);
    if (!replacement) {
      setCurrentTrack(null);
      return;
    }
    history.current = history.current.filter((id) => id !== currentTrackIdRef.current);
    setCurrentTrack(replacement.id);
    const first = players.current[0];
    if (first) first.src = replacement.src;
    if (effectiveEnabledRef.current) void playActive(true);
  }, [allowedTrackKey, blockedTrackKey, playActive, setCurrentTrack, setPlaybackState]);

  const advance = useCallback(async function advanceTrack(retryBlockedTrack = true): Promise<void> {
    if (transitionRunning.current || players.current.length < 2 || !effectiveEnabledRef.current || document.hidden || manuallyPaused.current) return;
    const generation = selectionGeneration.current;
    transitionRunning.current = true;
    const fromIndex = activeIndex.current;
    const from = players.current[fromIndex]!;
    const toIndex = fromIndex === 0 ? 1 : 0;
    const to = players.current[toIndex]!;
    const nextId = pickNextTrackId();
    const nextTrack = allowedTracksRef.current.find((track) => track.id === nextId);
    if (!nextId || !nextTrack) {
      transitionRunning.current = false;
      return;
    }
    to.src = nextTrack.src;
    to.currentTime = 0;
    to.volume = 0;
    try {
      await to.play();
      // A manual command or lifecycle change owns playback once this attempt is cancelled.
      if (generation !== selectionGeneration.current) return;
      if (!effectiveEnabledRef.current || document.hidden || manuallyPaused.current) {
        to.pause();
        to.removeAttribute('src');
        transitionRunning.current = false;
        return;
      }
      if (!allowedTracksRef.current.some((track) => track.id === nextId)) {
        to.pause();
        to.removeAttribute('src');
        transitionRunning.current = false;
        if (retryBlockedTrack) await advanceTrack(false);
        else setPlaybackState(!from.paused && !from.ended);
        return;
      }
      recordHistory(currentTrackIdRef.current);
      setCurrentTrack(nextId);
      setBlocked(false);
      setPlaybackState(true);
      activeIndex.current = toIndex;
    } catch {
      if (generation !== selectionGeneration.current) return;
      to.pause();
      to.removeAttribute('src');
      setBlocked(true);
      setPlaybackState(!from.paused && !from.ended);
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
        to.volume = targetVolumeRef.current;
        activeIndex.current = toIndex;
        transitionRunning.current = false;
      },
    );
  }, [animateVolumes, pickNextTrackId, recordHistory, setCurrentTrack, setPlaybackState]);

  useEffect(() => {
    if (!available) return undefined;
    const first = new Audio();
    const second = new Audio();
    first.preload = 'auto';
    second.preload = 'none';
    first.volume = 0;
    second.volume = 0;
    activeIndex.current = 0;
    transitionRunning.current = false;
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
      selectionGeneration.current += 1;
      animationGeneration.current += 1;
      if (animationFrame.current !== undefined) cancelAnimationFrame(animationFrame.current);
      players.current.forEach((audio) => {
        audio.removeEventListener('timeupdate', nearingEnd);
        audio.removeEventListener('ended', ended);
        audio.pause();
        audio.removeAttribute('src');
      });
      players.current = [];
      animationFrame.current = undefined;
      transitionRunning.current = false;
    };
  }, [advance, available]);

  useEffect(() => {
    const current = players.current[activeIndex.current];
    if (!current) return;
    if (!effectiveEnabled) {
      selectionGeneration.current += 1;
      transitionRunning.current = false;
      clearInactivePlayers();
      animateVolumes(
        players.current.map((audio) => ({ audio, from: audio.volume, to: 0 })),
        FADE_OUT_MS,
        () => {
          players.current.forEach((audio) => audio.pause());
          transitionRunning.current = false;
          setPlaybackState(false);
        },
      );
      return;
    }
    if (manuallyPaused.current) return;
    void playActive(current.currentTime === 0 || current.paused);
    const unlock = () => {
      if (!playingRef.current && !transitionRunning.current) void playActive(true);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [active, animateVolumes, clearInactivePlayers, effectiveEnabled, playActive, setPlaybackState]);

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
      if (document.hidden) {
        resumeOnVisible.current = playingRef.current && !manuallyPaused.current && effectiveEnabledRef.current;
        selectionGeneration.current += 1;
        animationGeneration.current += 1;
        if (animationFrame.current !== undefined) cancelAnimationFrame(animationFrame.current);
        animationFrame.current = undefined;
        transitionRunning.current = false;
        clearInactivePlayers();
        current.volume = 0;
        players.current.forEach((audio) => audio.pause());
        setPlaybackState(false);
      } else if (resumeOnVisible.current && effectiveEnabledRef.current) {
        resumeOnVisible.current = false;
        void playActive(true, true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [clearInactivePlayers, playActive, setPlaybackState]);

  const currentTrack = useMemo(
    () => TRAINING_MUSIC_TRACKS.find((track) => track.id === currentTrackId) ?? null,
    [currentTrackId],
  );

  return {
    available,
    muted: locallyMuted || !available || !soundEnabled || targetVolume === 0,
    locallyMuted,
    blocked,
    currentTrack,
    currentTrackId,
    currentLabel: currentTrack?.label ?? null,
    playing,
    blockedTrackIds,
    toggle: toggleMute,
    toggleMute,
    togglePlayback,
    next,
    previous,
    selectTrack,
  };
}
