import { PACKS, type ToneStep } from './catalog';
import {
  EVOLYN_EVENT_SOUNDS,
  type EventSoundSlot,
  type EvolynEventSoundKey,
} from './event-assets';

export {
  EVOLYN_EVENT_SOUNDS,
  EVOLYN_EVENT_SOUNDS_STAGED,
  EVOLYN_EVENT_SOUNDS_WIRED,
  type EventSoundSlot,
  type EvolynEventSoundKey,
} from './event-assets';

let enabled = true;
let volume = 0.7;
let clickVolume = 0.7;
let musicVolume = 0.7;
let notificationVolume = 0.7;
let sfxPack = 'som_classico';
/** Pack escolhido pelo usuário (wizard/loja); preview nunca sobrescreve isto. */
let intendedPack = 'som_classico';
let audioContext: AudioContext | null = null;
/** True enquanto o hold de rega usa o MP3 de evento (evita loop sintético por cima). */
let wateringUsesEventMp3 = false;

function clampVol(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export type SoundChannelVolumes = {
  click?: number;
  music?: number;
  notification?: number;
};

export function setSoundSettings(on: boolean, vol: number, channels?: SoundChannelVolumes) {
  enabled = on;
  volume = clampVol(vol);
  if (channels?.click != null) clickVolume = clampVol(channels.click);
  if (channels?.music != null) musicVolume = clampVol(channels.music);
  if (channels?.notification != null) notificationVolume = clampVol(channels.notification);
}

export function getSfxVolume() {
  return volume;
}

export function getClickVolume() {
  return clickVolume;
}

export function getMusicVolume() {
  return musicVolume;
}

export function getNotificationVolume() {
  return notificationVolume;
}

/** 1.0: o app tem um pacote de sons único; a escolha de pacote saiu (ver trash/sound-packs). */
export const STANDARD_SFX_PACK = 'som_classico';

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- assinatura mantida para chamadas antigas.
export function setSfxPack(_pack?: string) {
  sfxPack = STANDARD_SFX_PACK;
  intendedPack = sfxPack;
}

export function getSfxPack() {
  return sfxPack;
}

export function getIntendedSfxPack() {
  return intendedPack;
}

export function restoreSfxPack(pack: string) {
  if (previewRestoreTimer) {
    clearTimeout(previewRestoreTimer);
    previewRestoreTimer = null;
  }
  setSfxPack(pack);
}

function getPack() {
  return PACKS[sfxPack] ?? PACKS.som_classico;
}

function getAudioContext(): AudioContext | null {
  if (!enabled) return null;
  try {
    if (!audioContext || audioContext.state === 'closed') {
      audioContext = new AudioContext();
    }
    return audioContext;
  } catch {
    return null;
  }
}

/** Desbloqueia o AudioContext no gesto do usuário (mobile/PWA). */
export async function unlockAudioContext(): Promise<AudioContext | null> {
  const ctx = getAudioContext();
  if (!ctx) return null;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return ctx;
    }
  }
  return ctx;
}

type VolumeChannel = 'sfx' | 'click' | 'notification' | 'music';

function channelVolume(channel: VolumeChannel): number {
  if (channel === 'click') return clickVolume;
  if (channel === 'notification') return notificationVolume;
  if (channel === 'music') return musicVolume;
  return volume;
}

type EventSlotState = {
  audio: HTMLAudioElement | null;
  generation: number;
  fadeTimer: ReturnType<typeof setInterval> | null;
};

const eventSlots: Record<EventSoundSlot, EventSlotState> = {
  levelUp: { audio: null, generation: 0, fadeTimer: null },
  streakUp: { audio: null, generation: 0, fadeTimer: null },
  frozen: { audio: null, generation: 0, fadeTimer: null },
  giftOpening: { audio: null, generation: 0, fadeTimer: null },
  plantGrowth: { audio: null, generation: 0, fadeTimer: null },
  plantWater: { audio: null, generation: 0, fadeTimer: null },
};

const preloadCache = new Map<string, HTMLAudioElement>();

function clearFade(slot: EventSoundSlot) {
  const state = eventSlots[slot];
  if (state.fadeTimer) {
    clearInterval(state.fadeTimer);
    state.fadeTimer = null;
  }
}

function ensureSlotAudio(slot: EventSoundSlot, url: string): HTMLAudioElement {
  const state = eventSlots[slot];
  if (!state.audio) {
    state.audio = new Audio();
    state.audio.preload = 'auto';
  }
  if (state.audio.getAttribute('data-evolyn-src') !== url) {
    state.audio.src = url;
    state.audio.setAttribute('data-evolyn-src', url);
  }
  return state.audio;
}

/**
 * Para um slot de evento (pause + reset). Fade curto opcional.
 * Uma instância por slot — sem sobreposição.
 */
export function stopEventSound(slot: EventSoundSlot, fadeMs = 120) {
  const state = eventSlots[slot];
  clearFade(slot);
  state.generation += 1;
  const audio = state.audio;
  if (!audio) {
    if (slot === 'plantWater') wateringUsesEventMp3 = false;
    return;
  }

  const finish = () => {
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      /* ignore */
    }
    if (slot === 'plantWater') wateringUsesEventMp3 = false;
  };

  if (fadeMs <= 0 || audio.paused || audio.volume <= 0.001) {
    finish();
    return;
  }

  const steps = Math.max(4, Math.round(fadeMs / 40));
  const startVol = audio.volume;
  let step = 0;
  state.fadeTimer = setInterval(() => {
    step += 1;
    audio.volume = Math.max(0, startVol * (1 - step / steps));
    if (step >= steps) {
      clearFade(slot);
      finish();
    }
  }, Math.max(16, Math.round(fadeMs / steps)));
}

function playEventSound(
  slot: EventSoundSlot,
  url: string | null,
  options?: {
    channel?: VolumeChannel;
    gain?: number;
    fallback?: () => void;
    fadeOutMs?: number;
  },
) {
  if (!url) {
    options?.fallback?.();
    return;
  }
  if (!enabled) {
    options?.fallback?.();
    return;
  }

  const channel = options?.channel ?? 'sfx';
  const gain = options?.gain ?? 1;
  const targetVol = clampVol(channelVolume(channel) * gain);

  stopEventSound(slot, 0);
  void unlockAudioContext();

  const state = eventSlots[slot];
  const generation = state.generation;
  const audio = ensureSlotAudio(slot, url);
  // Watering is a hold interaction; loop the original cue only for the
  // duration of the press so it never falls back to a second synthetic layer.
  audio.loop = slot === 'plantWater';
  audio.volume = targetVol;

  try {
    audio.currentTime = 0;
  } catch {
    /* ignore seek errors before metadata */
  }

  void audio
    .play()
    .then(() => {
      if (generation !== state.generation) {
        try {
          audio.pause();
        } catch {
          /* ignore */
        }
        return;
      }
      if (slot === 'plantWater') wateringUsesEventMp3 = true;
    })
    .catch(() => {
      if (generation !== state.generation) return;
      if (slot === 'plantWater') wateringUsesEventMp3 = false;
      options?.fallback?.();
    });
}

/** Preload seletivo — não carrega opening/animated longos por padrão. */
export function preloadEventSounds(keys: readonly EvolynEventSoundKey[]) {
  if (typeof Audio === 'undefined') return;
  for (const key of keys) {
    const { path } = EVOLYN_EVENT_SOUNDS[key];
    if (!path) continue;
    if (preloadCache.has(path)) continue;
    const audio = new Audio();
    audio.preload = 'auto';
    audio.src = path;
    preloadCache.set(path, audio);
  }
}

export function playLevelUpCeremonySound(fallback: () => void) {
  const def = EVOLYN_EVENT_SOUNDS.levelUp;
  playEventSound('levelUp', def.path, { channel: def.channel, gain: def.gain, fallback });
}

export function stopLevelUpCeremonySound(fadeMs = 100) {
  stopEventSound('levelUp', fadeMs);
}

export function playStreakUpCeremonySound(fallback: () => void) {
  const def = EVOLYN_EVENT_SOUNDS.streakUp;
  playEventSound('streakUp', def.path, { channel: def.channel, gain: def.gain, fallback });
}

export function stopStreakUpCeremonySound(fadeMs = 160) {
  stopEventSound('streakUp', fadeMs);
}

export function playFrozenStreakCeremonySound(fallback?: () => void) {
  const def = EVOLYN_EVENT_SOUNDS.frozenStreak;
  playEventSound('frozen', def.path, {
    channel: def.channel,
    gain: def.gain,
    fallback: fallback ?? (() => undefined),
  });
}

export function stopFrozenStreakCeremonySound(fadeMs = 160) {
  stopEventSound('frozen', fadeMs);
}

export function playGiftOpeningSound(fallback?: () => void) {
  const def = EVOLYN_EVENT_SOUNDS.giftOpening;
  playEventSound('giftOpening', def.path, {
    channel: def.channel,
    gain: def.gain,
    fallback: fallback ?? (() => undefined),
  });
}

export function stopGiftOpeningSound(fadeMs = 140) {
  stopEventSound('giftOpening', fadeMs);
}

export function playPlantGrowthSound(fallback?: () => void) {
  const def = EVOLYN_EVENT_SOUNDS.plantGrownUp;
  playEventSound('plantGrowth', def.path, {
    channel: def.channel,
    gain: def.gain,
    fallback: fallback ?? (() => playPlantHappy()),
  });
}

export function stopPlantGrowthSound(fadeMs = 140) {
  stopEventSound('plantGrowth', fadeMs);
}

export function startPlantWateringSound() {
  const def = EVOLYN_EVENT_SOUNDS.plantWatering;
  // Reserve the real cue before play() resolves so hold ticks never layer a
  // synthetic tone while the MP3 is still starting.
  wateringUsesEventMp3 = Boolean(def.path && enabled);
  playEventSound('plantWater', def.path, {
    channel: def.channel,
    gain: def.gain,
    fallback: () => {
      wateringUsesEventMp3 = false;
      playPlantWaterStart();
    },
  });
}

export function stopPlantWateringSound(fadeMs = 100) {
  stopEventSound('plantWater', fadeMs);
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    stopEventSound('streakUp', 80);
    stopEventSound('frozen', 80);
    stopEventSound('giftOpening', 80);
    stopEventSound('plantWater', 80);
    stopEventSound('plantGrowth', 80);
  });
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  harmonic?: number,
  channel: VolumeChannel = 'sfx',
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const peak = gainPeak * channelVolume(channel);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  osc.connect(gain);
  gain.connect(ctx.destination);
  gain.gain.setValueAtTime(peak, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.start(now);
  osc.stop(now + duration);

  if (harmonic) {
    const hOsc = ctx.createOscillator();
    const hGain = ctx.createGain();
    hOsc.type = type === 'square' || type === 'sawtooth' ? 'triangle' : type;
    hOsc.frequency.value = freq * harmonic;
    hOsc.connect(hGain);
    hGain.connect(ctx.destination);
    hGain.gain.setValueAtTime(peak * 0.42, now);
    hGain.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.92);
    hOsc.start(now);
    hOsc.stop(now + duration);
  }
}

function playStep(
  step: ToneStep,
  fallbackType: OscillatorType = 'sine',
  channel: VolumeChannel = 'sfx',
) {
  playTone(
    step.freq,
    step.dur ?? 0.1,
    step.type ?? fallbackType,
    step.gain ?? 0.07,
    step.harmonic,
    channel,
  );
}

function playSequence(
  steps: ToneStep[],
  fallbackType: OscillatorType = 'sine',
  channel: VolumeChannel = 'sfx',
) {
  steps.forEach((step, index) => {
    const delay = steps.slice(0, index).reduce((total, prev) => total + (prev.gap ?? 80), 0);
    setTimeout(() => playStep(step, fallbackType, channel), delay);
  });
}

export function playClick() {
  playStep(getPack().click, 'triangle', 'click');
}

/** Short harvest cue; intentionally local and much lighter than a reward fanfare. */
const LEAF_COLLECT_SOUND_WINDOW_MS = 180;
let lastLeafCollectAt = Number.NEGATIVE_INFINITY;
let lastLeafCollectTone: 'leaf' | 'golden' | null = null;

export function playLeafCollect(tone: 'leaf' | 'golden' = 'leaf') {
  const now = Date.now();
  if (now - lastLeafCollectAt < LEAF_COLLECT_SOUND_WINDOW_MS) {
    // Let a golden reward upgrade a recent common cue, but never repeat the
    // same leaf sound rapidly during a large rake sweep.
    if (tone !== 'golden' || lastLeafCollectTone === 'golden') return;
  }
  lastLeafCollectAt = now;
  lastLeafCollectTone = tone;
  if (tone === 'golden') {
    playTone(760, 0.08, 'sine', 0.045);
    setTimeout(() => playTone(1_020, 0.1, 'sine', 0.035), 55);
    return;
  }
  playTone(540, 0.065, 'sine', 0.026);
}

/** Colheita revelada: arpejo que sobe; dourada brilha mais e o jackpot vira fanfarra. */
export function playHarvestReveal(kind: 'leaves' | 'golden', jackpot = false) {
  const base = kind === 'golden' ? 660 : 523;
  const steps: ToneStep[] = [
    { freq: base, dur: 0.08, gain: 0.05, gap: 70 },
    { freq: base * 1.26, dur: 0.08, gain: 0.05, gap: 70 },
    { freq: base * 1.5, dur: 0.12, gain: 0.055, harmonic: 2, gap: jackpot ? 90 : 80 },
  ];
  if (kind === 'golden' || jackpot) steps.push({ freq: base * 2, dur: 0.22, gain: 0.05, harmonic: 1.5, gap: 110 });
  if (jackpot) {
    steps.push(
      { freq: base * 1.5, dur: 0.1, gain: 0.05, gap: 80 },
      { freq: base * 2, dur: 0.1, gain: 0.05, gap: 80 },
      { freq: base * 2.52, dur: 0.38, gain: 0.06, harmonic: 2 },
    );
  }
  playSequence(steps, 'triangle');
}

export function playSuccess() {
  playSequence(getPack().success, 'sine');
}

export function playPlantWaterStart() {
  playTone(310, 0.12, 'sine', 0.035);
  setTimeout(() => playTone(420, 0.1, 'sine', 0.025), 70);
}

export function playPlantWaterLoop(progress: number) {
  if (wateringUsesEventMp3) return;
  if (progress <= 0 || Math.round(progress * 10) % 3 !== 0) return;
  playTone(360 + progress * 120, 0.045, 'sine', 0.012);
}

export function playPlantWaterComplete() {
  playSequence([
    { freq: 520, dur: 0.09, gain: 0.035, gap: 60 },
    { freq: 690, dur: 0.12, gain: 0.04, gap: 70 },
    { freq: 880, dur: 0.18, gain: 0.045 },
  ], 'sine');
}

export function playPlantHappy() {
  playSequence([
    { freq: 660, dur: 0.1, gain: 0.028, gap: 55 },
    { freq: 825, dur: 0.14, gain: 0.032 },
  ], 'triangle');
}

export function playLevelUp(tier: 'common' | 'enhanced' | 'checkpoint' | 'major' | 'prestige' | 'final' = 'common') {
  const synth = () => {
    const base = getPack().levelUp;
    const tailByTier: Partial<Record<typeof tier, ToneStep[]>> = {
      checkpoint: [{ freq: 880, dur: 0.16, gain: 0.055, gap: 95 }],
      major: [{ freq: 880, dur: 0.16, gain: 0.055, gap: 90 }, { freq: 1108, dur: 0.2, gain: 0.05 }],
      prestige: [{ freq: 880, dur: 0.18, gain: 0.055, gap: 90 }, { freq: 1108, dur: 0.22, gain: 0.055, gap: 100 }, { freq: 1320, dur: 0.28, gain: 0.045 }],
      final: [{ freq: 880, dur: 0.2, gain: 0.06, gap: 95 }, { freq: 1108, dur: 0.24, gain: 0.06, gap: 105 }, { freq: 1320, dur: 0.3, gain: 0.05, harmonic: 2 }],
    };
    playSequence([...base, ...(tailByTier[tier] ?? [])], 'triangle');
  };
  playLevelUpCeremonySound(synth);
}

export function playBeep(freq = 520, duration = 0.05) {
  playTone(freq, duration, 'sine', 0.06);
}

export function playCompleteSet() {
  playStep(getPack().complete, 'triangle');
}

/**
 * ✓ da rotina. O tom sobe conforme a posição da tarefa no dia (step = tarefas já
 * concluídas antes desta), então marcar e desmarcar a mesma tarefa repete o mesmo som.
 */
export function playRoutineCheck(step = 0) {
  const base = 523.25 * 2 ** ((Math.min(Math.max(0, step), 7) * 2) / 12);
  playSequence(
    [
      { freq: base, dur: 0.09, gain: 0.07, harmonic: 2, gap: 70 },
      { freq: base * 1.5, dur: 0.16, gain: 0.08, harmonic: 2 },
    ],
    'triangle',
  );
}

export function playRestStart() {
  playStep(getPack().rest, 'sine');
}

export function playRestEnd() {
  const steps = getPack().restEnd;
  const repeats = 3;
  const patternMs = 320;
  for (let i = 0; i < repeats; i++) {
    steps.forEach((step, index) => {
      const innerDelay = steps.slice(0, index).reduce((total, prev) => total + (prev.gap ?? 80), 0);
      setTimeout(() => playStep(step, 'triangle'), i * patternMs + innerDelay);
    });
  }
}

/**
 * Alerta curto de troca de lado — identidade do pack equipado
 * (`restEnd` suavizado), sem voz e sem fanfarra de conclusão.
 */
export function playSideChange() {
  const steps = getPack().restEnd.map((step) => ({
    ...step,
    gain: Math.min(step.gain ?? 0.05, 0.055),
    dur: Math.min((step.dur ?? 0.12) + 0.02, 0.16),
  }));
  playSequence(steps.slice(0, 2), 'triangle');
}

export function playTimerDone() {
  playSequence(getPack().timerDone, 'triangle');
}

export function playWorkoutComplete() {
  playSequence(
    getPack().success.map((step) => ({ ...step, dur: (step.dur ?? 0.1) + 0.04 })),
    'sine',
  );
}

export function playTabSwitch() {
  playStep(getPack().tabSwitch, 'triangle');
}

export function playPurchase() {
  playSequence(getPack().purchase, 'triangle');
}

export function playEquip() {
  playSequence(getPack().equip, 'sine');
}

export function playUnlock() {
  playSequence(getPack().unlock, 'square');
}

export function playStreak() {
  playSequence(getPack().streak, 'triangle');
}

/** Prévia / alerta de lembrete in-app (respeita notification_volume). */
export function playReminderCue(pack?: string) {
  const target = pack && PACKS[pack] ? pack : sfxPack;
  const def = PACKS[target] ?? PACKS.som_classico;
  playSequence(def.shopPreview.slice(0, 2), def.click.type ?? 'triangle', 'notification');
}

/** Som de conquista — pack épico por padrão; usa o som equipado nas configurações. */
export function playAchievementUnlock(customSoundUrl?: string) {
  if (!enabled) return;

  // Chime curto e suave (estilo notificação da Steam) — sem fanfarra estourada.
  const playDefaultChime = () => {
    playTone(659.25, 0.16, 'sine', 0.04, 2, 'notification');
    setTimeout(() => playTone(987.77, 0.26, 'sine', 0.035, 2, 'notification'), 140);
  };

  const playUserPack = () => {
    playSequence(
      getPack()
        .unlock.slice(-2)
        .map((step) => ({ ...step, gain: Math.min(step.gain ?? 0.05, 0.05) })),
      'triangle',
      'notification',
    );
  };

  if (customSoundUrl) {
    void playSafeHtmlAudio(customSoundUrl, playDefaultChime, 'notification');
    return;
  }

  if (sfxPack !== 'som_classico') {
    playUserPack();
  } else {
    playDefaultChime();
  }
}

async function playSafeHtmlAudio(
  url: string,
  fallback: () => void,
  channel: VolumeChannel = 'sfx',
) {
  try {
    const audio = new Audio(url);
    audio.volume = channelVolume(channel);
    await audio.play();
  } catch {
    fallback();
  }
}

let previewRestoreTimer: ReturnType<typeof setTimeout> | null = null;

function sequenceDurationMs(steps: ToneStep[]): number {
  if (steps.length === 0) return 0;
  const gapMs = steps.slice(0, -1).reduce((total, step) => total + (step.gap ?? 80), 0);
  const last = steps[steps.length - 1];
  return gapMs + (last.dur ?? 0.1) * 1000 + 80;
}

/**
 * Toca uma sequência no pack indicado sem alterar o pack global permanente.
 * Usa swap temporário por step (mesmo padrão do preview).
 */
function playSequenceForPack(
  steps: ToneStep[],
  pack: string,
  fallbackType: OscillatorType = 'sine',
  channel: VolumeChannel = 'sfx',
) {
  if (!PACKS[pack]) return;
  steps.forEach((step, index) => {
    const delay = steps.slice(0, index).reduce((total, prev) => total + (prev.gap ?? 80), 0);
    setTimeout(() => {
      const prev = sfxPack;
      sfxPack = pack;
      playStep(step, step.type ?? fallbackType, channel);
      sfxPack = intendedPack || prev;
    }, delay);
  });
}

/**
 * Prévia de pacote sem thrash do pack global.
 * Restaura sempre para `intendedPack` (escolha sticky do wizard/loja).
 */
export async function previewSfxPack(pack: string) {
  if (!PACKS[pack]) return;

  if (previewRestoreTimer) {
    clearTimeout(previewRestoreTimer);
    previewRestoreTimer = null;
  }

  await unlockAudioContext();

  const def = PACKS[pack];
  const fallbackType = def.click.type ?? 'triangle';

  {
    const prev = sfxPack;
    sfxPack = pack;
    playStep(def.click, fallbackType, 'click');
    sfxPack = intendedPack || prev;
  }

  const previewStartMs = 90;
  setTimeout(() => playSequenceForPack(def.shopPreview, pack, fallbackType), previewStartMs);

  const previewMs = previewStartMs + sequenceDurationMs(def.shopPreview);
  previewRestoreTimer = setTimeout(
    () => {
      sfxPack = intendedPack;
      previewRestoreTimer = null;
    },
    Math.max(previewMs + 120, 600),
  );
}

/*
 * Violino do pet Violinista, sintetizado (sem arquivo): dente-de-serra filtrado, ressonância
 * de corpo e vibrato que entra depois do ataque. Segue o som do app (desligado = mudo) e,
 * no iPhone, a chave de silencioso. Uma frase por vez, mesmo com dois violinistas na tela.
 */
type ViolinNote = { midi: number; beats: number };

// Frases originais em Ré maior (semínima = 1).
const VIOLIN_PHRASES: Record<'soft' | 'vivace', { bpm: number; notes: ViolinNote[] }> = {
  soft: {
    bpm: 96,
    notes: [
      { midi: 74, beats: 0.5 },
      { midi: 78, beats: 0.5 },
      { midi: 81, beats: 1 },
      { midi: 79, beats: 0.5 },
      { midi: 78, beats: 1.5 },
    ],
  },
  vivace: {
    bpm: 150,
    notes: [
      { midi: 74, beats: 0.5 },
      { midi: 78, beats: 0.5 },
      { midi: 81, beats: 0.5 },
      { midi: 86, beats: 1 },
      { midi: 85, beats: 0.5 },
      { midi: 83, beats: 0.5 },
      { midi: 81, beats: 1 },
      { midi: 79, beats: 0.5 },
      { midi: 78, beats: 0.5 },
      { midi: 76, beats: 0.5 },
      { midi: 78, beats: 0.5 },
      { midi: 81, beats: 1 },
      { midi: 83, beats: 0.5 },
      { midi: 85, beats: 0.5 },
      { midi: 86, beats: 2.5 },
    ],
  },
};

let violinBusyUntil = 0;

function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function playPetViolin(kind: 'soft' | 'vivace') {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  if (ctx.currentTime < violinBusyUntil) return;

  const phrase = VIOLIN_PHRASES[kind];
  const beat = 60 / phrase.bpm;
  const peak = 0.06 * channelVolume('sfx');
  if (peak <= 0) return;

  // Corpo do instrumento: um passa-faixa largo e um passa-baixa para tirar o "zumbido".
  const body = ctx.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value = 2800;
  body.Q.value = 1.1;
  body.gain.value = 5;
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 4200;
  tone.Q.value = 0.7;
  body.connect(tone);
  tone.connect(ctx.destination);

  let at = ctx.currentTime + 0.04;
  for (const note of phrase.notes) {
    const length = note.beats * beat;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const vibrato = ctx.createOscillator();
    const depth = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = midiToHz(note.midi);
    vibrato.frequency.value = 5.6;
    depth.gain.setValueAtTime(0, at);
    // Vibrato só nas notas longas, depois do ataque (como um violinista faz).
    depth.gain.linearRampToValueAtTime(length > beat * 0.75 ? midiToHz(note.midi) * 0.006 : 0, at + Math.min(0.25, length * 0.5));
    vibrato.connect(depth);
    depth.connect(osc.frequency);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(peak, at + 0.05);
    gain.gain.setValueAtTime(peak * 0.85, at + Math.max(0.06, length - 0.08));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length + 0.06);
    osc.connect(gain);
    gain.connect(body);
    osc.start(at);
    vibrato.start(at);
    osc.stop(at + length + 0.08);
    vibrato.stop(at + length + 0.08);
    at += length;
  }
  violinBusyUntil = at;
}
