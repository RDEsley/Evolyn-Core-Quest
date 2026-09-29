import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EVOLYN_EVENT_SOUNDS,
  EVOLYN_EVENT_SOUNDS_STAGED,
  EVOLYN_EVENT_SOUNDS_WIRED,
} from '../../client/src/lib/sounds/event-assets.js';

const root = resolve(import.meta.dirname, '../..');
const eventsDir = resolve(root, 'client/public/media/sounds/events');

function readSrc(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), 'utf8');
}

function fileHash(absolutePath: string): string {
  return createHash('sha256').update(readFileSync(absolutePath)).digest('hex');
}

describe('Evolyn event sound assets', () => {
  it('publishes only event MP3s with documented provenance', () => {
    const expected = Object.values(EVOLYN_EVENT_SOUNDS)
      .map((item) => item.path)
      .filter((path): path is string => Boolean(path))
      .map((path) => path.replace('/media/sounds/events/', ''));
    expect(expected).toEqual(['frozen-streak-sound.mp3', 'water-sound-regar-planta.mp3']);
    for (const name of expected) {
      const absolute = resolve(eventsDir, name);
      expect(existsSync(absolute), name).toBe(true);
      const bytes = readFileSync(absolute);
      expect(bytes.length).toBeGreaterThan(1_000);
      const startsWithMpegFrame = bytes[0] === 0xff;
      const startsWithId3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
      expect(startsWithMpegFrame || startsWithId3, `${name} header`).toBe(true);
    }
  });

  it('has no duplicate MP3 content hashes in the events folder', () => {
    const files = readdirSync(eventsDir).filter((name) => name.endsWith('.mp3'));
    const hashes = files.map((name) => fileHash(resolve(eventsDir, name)));
    expect(new Set(hashes).size).toBe(files.length);
  });

  it('does not keep the source ZIP inside the repo runtime tree', () => {
    expect(existsSync(resolve(root, 'new-audios-evolyn.zip'))).toBe(false);
    expect(existsSync(resolve(root, 'client/public/new-audios-evolyn.zip'))).toBe(false);
    expect(existsSync(resolve(root, 'client/public/media/sounds/new-audios-evolyn.zip'))).toBe(false);
  });
});

describe('Evolyn event sound wiring', () => {
  it('exposes slotted helpers on the existing sound engine', () => {
    const engine = readSrc('client/src/lib/sounds/engine.ts');
    expect(engine).toContain('playLevelUpCeremonySound');
    expect(engine).toContain('playStreakUpCeremonySound');
    expect(engine).toContain('playFrozenStreakCeremonySound');
    expect(engine).toContain('playGiftOpeningSound');
    expect(engine).toContain('stopGiftOpeningSound');
    expect(engine).toContain('playPlantGrowthSound');
    expect(engine).toContain('startPlantWateringSound');
    expect(engine).toContain('stopPlantWateringSound');
    expect(engine).toContain('stopEventSound');
    expect(engine).toContain('preloadEventSounds');
    expect(engine).toMatch(/channelVolume\(channel\) \* gain/);
    expect(engine).toContain("document.visibilityState !== 'hidden'");
  });

  it('Level Up ceremony uses the synthetic fallback while its MP3 is unlicensed', () => {
    const engine = readSrc('client/src/lib/sounds/engine.ts');
    const overlay = readSrc('client/src/components/effects/LevelUpOverlay.tsx');
    expect(engine).toContain('playLevelUpCeremonySound(synth)');
    expect(EVOLYN_EVENT_SOUNDS.levelUp.path).toBeNull();
    expect(overlay).toContain('playLevelUp');
    expect(overlay).toContain('stopLevelUpCeremonySound');
  });

  it('streak_up and frozen celebrations use event sounds with cleanup', () => {
    const host = readSrc('client/src/components/dashboard/HomeCelebrationHost.tsx');
    expect(host).toContain('playStreakUpCeremonySound(playStreak)');
    expect(host).toContain('stopStreakUpCeremonySound');
    expect(host).toContain('playFrozenStreakCeremonySound');
    expect(host).toContain('stopFrozenStreakCeremonySound');
    expect(host).toContain("preloadEventSounds([next.kind === 'streak_up' ? 'streakUp' : 'frozenStreak'])");
    expect(host).not.toContain("preloadEventSounds(['streakUp', 'frozenStreak'])");
  });

  it('gift opening starts the opening MP3 and stops before reveal', () => {
    const gift = readSrc('client/src/components/effects/DailyGiftOverlay.tsx');
    expect(gift).toContain('playGiftOpeningSound(playSuccess)');
    expect(gift).toContain('stopGiftOpeningSound');
    expect(gift).toMatch(/enterReveal[\s\S]*stopGiftOpeningSound/);
    expect(gift).toContain("preloadEventSounds(['giftOpening', 'levelUp'])");
  });

  it('MyPlant growth uses plant-grown-up only when growth advances', () => {
    const page = readSrc('client/src/pages/MyPlantPage.tsx');
    expect(page).toContain('playPlantGrowthSound');
    expect(page).toContain('result.growth_advanced');
    expect(page).toContain("preloadEventSounds(['plantWatering', 'plantGrownUp'])");
    expect(page).toContain('stopPlantGrowthSound');
  });

  it('MyPlant watering starts and stops the water event sound around the 1.5s hold', () => {
    const button = readSrc('client/src/features/myplant/WaterHoldButton.tsx');
    const engine = readSrc('client/src/lib/sounds/engine.ts');
    const assets = readSrc('client/src/lib/sounds/event-assets.ts');
    expect(button).toContain('startPlantWateringSound');
    expect(button).toContain('stopPlantWateringSound');
    expect(button).toContain('const HOLD_MS = 1_500');
    expect(button).toContain('onPointerCancel={cancel}');
    expect(button).toContain('onBlur={cancel}');
    expect(engine).toContain('wateringUsesEventMp3');
    expect(engine).toContain("audio.loop = slot === 'plantWater'");
    expect(assets).toContain(EVOLYN_EVENT_SOUNDS.plantWatering.path);
  });

  it('does not stage unlicensed opening or animated music', () => {
    expect(EVOLYN_EVENT_SOUNDS_STAGED).toEqual([]);
    expect([...EVOLYN_EVENT_SOUNDS_WIRED]).not.toContain('appOpening');
    expect([...EVOLYN_EVENT_SOUNDS_WIRED]).not.toContain('animatedMusic');

    const boot = readSrc('client/src/components/auth/AppBootScreen.tsx');
    const gate = readSrc('client/src/components/auth/AppBootGate.tsx');
    const engine = readSrc('client/src/lib/sounds/engine.ts');
    expect(boot).not.toContain('opening.mp3');
    expect(gate).not.toContain('opening.mp3');
    expect(engine).not.toMatch(/playEventSound\([^)]*opening\.mp3/);
    expect(engine).not.toMatch(/playEventSound\([^)]*animated-music\.mp3/);
  });

  it('does not remap pack click/rest/timer SFX onto event MP3s', () => {
    const engine = readSrc('client/src/lib/sounds/engine.ts');
    expect(engine).toMatch(/export function playClick\(\) \{\s*playStep\(getPack\(\)\.click/);
    expect(engine).toMatch(/export function playRestStart\(\) \{\s*playStep\(getPack\(\)\.rest/);
    expect(engine).toMatch(/export function playTimerDone\(\) \{\s*playSequence\(getPack\(\)\.timerDone/);
  });
});
