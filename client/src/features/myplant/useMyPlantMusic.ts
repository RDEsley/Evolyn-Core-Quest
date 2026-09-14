import { useCallback, useEffect, useRef, useState } from 'react';
import { MYPLANT_MUSIC_TRACKS } from './myplant-assets';

const MUTE_KEY = 'evolyn:myplant-music-muted';
const CROSSFADE_MS = 2_200;

function shuffledTracks(): string[] {
  const tracks = [...MYPLANT_MUSIC_TRACKS];
  for (let index = tracks.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [tracks[index], tracks[other]] = [tracks[other], tracks[index]];
  }
  return tracks;
}

export function useMyPlantMusic(globalEnabled: boolean, globalVolume: number) {
  const [locallyMuted, setLocallyMuted] = useState(() => localStorage.getItem(MUTE_KEY) === '1');
  const [blocked, setBlocked] = useState(false);
  const players = useRef<HTMLAudioElement[]>([]);
  const activeIndex = useRef(0);
  const queue = useRef(shuffledTracks());
  const trackIndex = useRef(0);
  const fading = useRef(false);
  const animationFrame = useRef<number | undefined>(undefined);
  const targetVolume = Math.min(0.18, Math.max(0, globalVolume * 0.22));
  const effectiveEnabled = globalEnabled && !locallyMuted;
  const targetVolumeRef = useRef(targetVolume);
  const effectiveEnabledRef = useRef(effectiveEnabled);

  useEffect(() => {
    targetVolumeRef.current = targetVolume;
    effectiveEnabledRef.current = effectiveEnabled;
  }, [effectiveEnabled, targetVolume]);

  const advance = useCallback(async () => {
    if (fading.current || players.current.length < 2 || !effectiveEnabledRef.current) return;
    fading.current = true;
    const from = players.current[activeIndex.current];
    const toIndex = activeIndex.current === 0 ? 1 : 0;
    const to = players.current[toIndex];
    trackIndex.current += 1;
    if (trackIndex.current >= queue.current.length) {
      queue.current = shuffledTracks();
      trackIndex.current = 0;
    }
    to.src = queue.current[trackIndex.current];
    to.currentTime = 0;
    to.volume = 0;
    try {
      await to.play();
      setBlocked(false);
    } catch {
      setBlocked(true);
      fading.current = false;
      return;
    }
    const started = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - started) / CROSSFADE_MS);
      from.volume = targetVolumeRef.current * (1 - progress);
      to.volume = targetVolumeRef.current * progress;
      if (progress < 1) {
        animationFrame.current = requestAnimationFrame(step);
      } else {
        from.pause();
        from.removeAttribute('src');
        activeIndex.current = toIndex;
        fading.current = false;
      }
    };
    animationFrame.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    const first = new Audio(queue.current[0]);
    const second = new Audio();
    first.preload = 'auto';
    second.preload = 'metadata';
    first.volume = targetVolumeRef.current;
    players.current = [first, second];
    const nearingEnd = (event: Event) => {
      const audio = event.currentTarget as HTMLAudioElement;
      if (audio !== players.current[activeIndex.current]) return;
      if (Number.isFinite(audio.duration) && audio.duration - audio.currentTime <= 2.5) void advance();
    };
    const ended = () => void advance();
    first.addEventListener('timeupdate', nearingEnd);
    first.addEventListener('ended', ended);
    second.addEventListener('timeupdate', nearingEnd);
    second.addEventListener('ended', ended);

    return () => {
      if (animationFrame.current) cancelAnimationFrame(animationFrame.current);
      first.removeEventListener('timeupdate', nearingEnd);
      first.removeEventListener('ended', ended);
      second.removeEventListener('timeupdate', nearingEnd);
      second.removeEventListener('ended', ended);
      players.current.forEach((audio) => { audio.pause(); audio.removeAttribute('src'); });
      players.current = [];
    };
  }, [advance]);

  useEffect(() => {
    const current = players.current[activeIndex.current];
    if (!current) return;
    players.current.forEach((audio, index) => { audio.volume = index === activeIndex.current ? targetVolume : audio.volume; });
    if (!effectiveEnabled || document.hidden) {
      players.current.forEach((audio) => audio.pause());
      return;
    }
    const tryPlay = () => {
      void current.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
    };
    tryPlay();
    const unlock = () => {
      tryPlay();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [effectiveEnabled, targetVolume]);

  useEffect(() => {
    const onVisibility = () => {
      const current = players.current[activeIndex.current];
      if (!current) return;
      if (document.hidden) current.pause();
      else if (effectiveEnabled) void current.play().catch(() => setBlocked(true));
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [effectiveEnabled]);

  const toggle = () => {
    setLocallyMuted((current) => {
      const next = !current;
      localStorage.setItem(MUTE_KEY, next ? '1' : '0');
      return next;
    });
  };

  return { muted: !effectiveEnabled, locallyMuted, blocked, toggle };
}
