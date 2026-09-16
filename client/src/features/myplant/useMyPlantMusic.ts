import { useCallback, useEffect, useRef, useState } from 'react';
import { MYPLANT_MUSIC_TRACKS } from './myplant-assets';

const MUTE_KEY = 'evolyn:myplant-music-muted';
const CROSSFADE_MS = 2_800;
const FADE_IN_MS = 1_400;
const FADE_OUT_MS = 720;
const CROSSFADE_LEAD_SECONDS = CROSSFADE_MS / 1_000 + 0.35;

export function shuffleMyPlantTracks(
  tracks: readonly string[],
  previousTrack?: string,
  random: () => number = Math.random,
): string[] {
  const shuffled = [...tracks];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  if (previousTrack && shuffled.length > 1 && shuffled[0] === previousTrack) {
    [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
  }
  return shuffled;
}

type VolumeTarget = { audio: HTMLAudioElement; from: number; to: number };

export function useMyPlantMusic(globalEnabled: boolean, globalVolume: number) {
  // A lightweight Evolyn-generated ambient fallback keeps the control useful
  // while external music remains excluded until its licence is documented.
  const available = true;
  const [locallyMuted, setLocallyMuted] = useState(() => localStorage.getItem(MUTE_KEY) === '1');
  const [blocked, setBlocked] = useState(false);
  const players = useRef<HTMLAudioElement[]>([]);
  const activeIndex = useRef(0);
  const queue = useRef<string[]>([]);
  const currentTrack = useRef<string | undefined>(undefined);
  const transitionRunning = useRef(false);
  const animationFrame = useRef<number | undefined>(undefined);
  const animationGeneration = useRef(0);
  const targetVolume = Math.min(0.2, Math.max(0, globalVolume * 0.24));
  const effectiveEnabled = available && globalEnabled && !locallyMuted;
  const targetVolumeRef = useRef(targetVolume);
  const effectiveEnabledRef = useRef(effectiveEnabled);
  const procedural = useRef<{ context: AudioContext; gain: GainNode; nodes: OscillatorNode[] } | null>(null);

  useEffect(() => {
    targetVolumeRef.current = targetVolume;
    effectiveEnabledRef.current = effectiveEnabled;
  }, [effectiveEnabled, targetVolume]);

  const stopProcedural = useCallback(() => {
    const active = procedural.current;
    if (!active) return;
    active.nodes.forEach((node) => { try { node.stop(); } catch { /* already stopped */ } });
    void active.context.close();
    procedural.current = null;
  }, []);

  const startProcedural = useCallback(async () => {
    if (procedural.current || !effectiveEnabledRef.current || document.hidden) return;
    const AudioContextCtor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;
    const context = new AudioContextCtor();
    const gain = context.createGain();
    gain.gain.value = 0.0001;
    gain.connect(context.destination);
    const nodes = [196, 246.94, 293.66].map((frequency, index) => {
      const oscillator = context.createOscillator();
      oscillator.type = index === 1 ? 'sine' : 'triangle';
      oscillator.frequency.value = frequency;
      oscillator.detune.value = index * 4;
      oscillator.connect(gain);
      oscillator.start();
      return oscillator;
    });
    procedural.current = { context, gain, nodes };
    await context.resume();
    gain.gain.linearRampToValueAtTime(targetVolumeRef.current * 0.22, context.currentTime + 1.4);
  }, []);

  const nextTrack = useCallback(() => {
    if (!available) return undefined;
    if (queue.current.length === 0) {
      queue.current = shuffleMyPlantTracks(MYPLANT_MUSIC_TRACKS, currentTrack.current);
    }
    const next = queue.current.shift() ?? MYPLANT_MUSIC_TRACKS[0];
    currentTrack.current = next;
    return next;
  }, [available]);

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
        fadeIn ? FADE_IN_MS : 260,
      );
    } catch {
      setBlocked(true);
    }
  }, [animateVolumes, nextTrack]);

  const advance = useCallback(async () => {
    if (transitionRunning.current || players.current.length < 2 || !effectiveEnabledRef.current) return;
    transitionRunning.current = true;
    const fromIndex = activeIndex.current;
    const from = players.current[fromIndex];
    const toIndex = fromIndex === 0 ? 1 : 0;
    const to = players.current[toIndex];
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
  }, [advance, available, nextTrack]);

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
    animateVolumes([{ audio: current, from: current.volume, to: targetVolume }], 320);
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

  useEffect(() => {
    if (effectiveEnabled) void startProcedural();
    else stopProcedural();
    return () => stopProcedural();
  }, [effectiveEnabled, startProcedural, stopProcedural]);

  const toggle = useCallback(() => {
    if (!available || !globalEnabled) return;
    if (blocked && !locallyMuted) {
      void playActive(true);
      return;
    }
    setLocallyMuted((current) => {
      const next = !current;
      localStorage.setItem(MUTE_KEY, next ? '1' : '0');
      return next;
    });
  }, [available, blocked, globalEnabled, locallyMuted, playActive]);

  return { available, muted: !effectiveEnabled, locallyMuted, blocked, toggle };
}
