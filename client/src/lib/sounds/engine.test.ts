import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PACKS } from './catalog';
import { getSfxPack, playClick, playLeafCollect, previewSfxPack, restoreSfxPack, setSoundSettings, setSfxPack } from './engine';

const started: Array<{ frequency: number; gain: number }> = [];
let lastGain = 0;

class MockAudioContext {
  currentTime = 0;
  state: AudioContextState = 'running';
  destination = {} as AudioDestinationNode;

  createOscillator() {
    const oscillator = {
      type: 'sine' as OscillatorType,
      frequency: { value: 0 },
      connect: vi.fn(),
      start: vi.fn(() => started.push({ frequency: oscillator.frequency.value, gain: lastGain })),
      stop: vi.fn(),
    };
    return oscillator as unknown as OscillatorNode;
  }

  createGain() {
    const node = {
      gain: {
        setValueAtTime: (value: number) => { lastGain = value; },
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    };
    return node as unknown as GainNode;
  }
}

describe('sound pack and leaf cues', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('AudioContext', MockAudioContext);
    started.length = 0;
    lastGain = 0;
    setSoundSettings(true, 1, { click: 1, music: 1, notification: 1 });
    restoreSfxPack('som_classico');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('uses the single standard pack, honors click volume, and stays silent when globally muted', () => {
    setSoundSettings(true, 1, { click: 0.25 });
    playClick();
    expect(started[0]?.frequency).toBe(PACKS.som_classico.click.freq);
    expect(started[0]?.gain).toBeCloseTo((PACKS.som_classico.click.gain ?? 0.07) * 0.25);

    setSfxPack('som_suave');
    playClick();
    expect(started[2]?.frequency).toBe(PACKS.som_classico.click.freq);

    const beforeMute = started.length;
    setSoundSettings(false, 1, { click: 1 });
    playClick();
    expect(started).toHaveLength(beforeMute);
  });

  it('restores the chosen pack after its preview finishes starting', async () => {
    setSfxPack('som_classico');
    await previewSfxPack('som_suave');
    expect(getSfxPack()).toBe('som_classico');
    const before = started.length;
    playClick();
    expect(started[before]?.frequency).toBe(PACKS.som_classico.click.freq);
  });

  it('coalesces rake sounds while allowing golden leaves to replace the common cue', () => {
    playLeafCollect('leaf');
    playLeafCollect('leaf');
    playLeafCollect('golden');
    playLeafCollect('golden');
    expect(started.map(({ frequency }) => frequency)).toEqual([540, 760]);

    vi.advanceTimersByTime(56);
    expect(started.map(({ frequency }) => frequency)).toEqual([540, 760, 1_020]);
    vi.advanceTimersByTime(180);
    playLeafCollect('leaf');
    expect(started.at(-1)?.frequency).toBe(540);
  });
});
