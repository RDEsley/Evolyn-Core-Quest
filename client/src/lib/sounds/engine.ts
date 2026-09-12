import { PACKS, type ToneStep } from './catalog';

let enabled = true;
let volume = 0.7;
let sfxPack = 'som_classico';
let audioContext: AudioContext | null = null;

export function setSoundSettings(on: boolean, vol: number) {
  enabled = on;
  volume = Math.max(0, Math.min(1, vol));
}

export function setSfxPack(pack: string) {
  sfxPack = PACKS[pack] ? pack : 'som_classico';
}

export function getSfxPack() {
  return sfxPack;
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

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  harmonic?: number,
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const peak = gainPeak * volume;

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

function playStep(step: ToneStep, fallbackType: OscillatorType = 'sine') {
  playTone(step.freq, step.dur ?? 0.1, step.type ?? fallbackType, step.gain ?? 0.07, step.harmonic);
}

function playSequence(steps: ToneStep[], fallbackType: OscillatorType = 'sine') {
  steps.forEach((step, index) => {
    const delay = steps.slice(0, index).reduce((total, prev) => total + (prev.gap ?? 80), 0);
    setTimeout(() => playStep(step, fallbackType), delay);
  });
}

export function playClick() {
  playStep(getPack().click, 'triangle');
}

export function playSuccess() {
  playSequence(getPack().success, 'sine');
}

export function playLevelUp(tier: 'common' | 'enhanced' | 'checkpoint' | 'major' | 'prestige' | 'final' = 'common') {
  const base = getPack().levelUp;
  const tailByTier: Partial<Record<typeof tier, ToneStep[]>> = {
    checkpoint: [{ freq: 880, dur: 0.16, gain: 0.055, gap: 95 }],
    major: [{ freq: 880, dur: 0.16, gain: 0.055, gap: 90 }, { freq: 1108, dur: 0.2, gain: 0.05 }],
    prestige: [{ freq: 880, dur: 0.18, gain: 0.055, gap: 90 }, { freq: 1108, dur: 0.22, gain: 0.055, gap: 100 }, { freq: 1320, dur: 0.28, gain: 0.045 }],
    final: [{ freq: 880, dur: 0.2, gain: 0.06, gap: 95 }, { freq: 1108, dur: 0.24, gain: 0.06, gap: 105 }, { freq: 1320, dur: 0.3, gain: 0.05, harmonic: 2 }],
  };
  playSequence([...base, ...(tailByTier[tier] ?? [])], 'triangle');
}

export function playBeep(freq = 520, duration = 0.05) {
  playTone(freq, duration, 'sine', 0.06);
}

export function playCompleteSet() {
  playStep(getPack().complete, 'triangle');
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

/** Som de conquista — pack épico por padrão; usa o som equipado nas configurações. */
export function playAchievementUnlock(customSoundUrl?: string) {
  if (!enabled) return;

  // Chime curto e suave (estilo notificação da Steam) — sem fanfarra estourada.
  const playDefaultChime = () => {
    playTone(659.25, 0.16, 'sine', 0.04, 2);
    setTimeout(() => playTone(987.77, 0.26, 'sine', 0.035, 2), 140);
  };

  const playUserPack = () => {
    playSequence(
      getPack()
        .unlock.slice(-2)
        .map((step) => ({ ...step, gain: Math.min(step.gain ?? 0.05, 0.05) })),
      'triangle',
    );
  };

  if (customSoundUrl) {
    void playSafeHtmlAudio(customSoundUrl, playDefaultChime);
    return;
  }

  if (sfxPack !== 'som_classico') {
    playUserPack();
  } else {
    playDefaultChime();
  }
}

async function playSafeHtmlAudio(url: string, fallback: () => void) {
  try {
    const audio = new Audio(url);
    audio.volume = volume;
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

function playSequenceForPack(
  steps: ToneStep[],
  pack: string,
  fallbackType: OscillatorType = 'sine',
) {
  if (!PACKS[pack]) return;
  steps.forEach((step, index) => {
    const delay = steps.slice(0, index).reduce((total, prev) => total + (prev.gap ?? 80), 0);
    setTimeout(() => {
      const prev = sfxPack;
      sfxPack = pack;
      playStep(step, step.type ?? fallbackType);
      sfxPack = prev;
    }, delay);
  });
}

export async function previewSfxPack(pack: string) {
  if (!PACKS[pack]) return;

  if (previewRestoreTimer) {
    clearTimeout(previewRestoreTimer);
    previewRestoreTimer = null;
  }

  const previous = sfxPack;
  sfxPack = pack;

  await unlockAudioContext();

  const def = PACKS[pack];
  const fallbackType = def.click.type ?? 'triangle';
  playStep(def.click, fallbackType);

  const previewStartMs = 90;
  setTimeout(() => playSequenceForPack(def.shopPreview, pack, fallbackType), previewStartMs);

  const previewMs = previewStartMs + sequenceDurationMs(def.shopPreview);
  previewRestoreTimer = setTimeout(
    () => {
      sfxPack = previous;
      previewRestoreTimer = null;
    },
    Math.max(previewMs + 120, 600),
  );
}
