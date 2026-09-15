import { beforeEach, describe, expect, it } from 'vitest';
import {
  PLANT_DEFAULT_SPEECH_LINES,
  PLANT_SPEECH_MAX_CHARS,
  PLANT_SPEECH_MAX_LINES,
  canPlantSpeak,
  loadPlantSpeechLines,
  pickPlantSpeechLine,
  updatePlantSpeechLine,
} from './plant-speech';

describe('plant speech', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('ships default lines within 15 characters and under the max pool', () => {
    expect(PLANT_DEFAULT_SPEECH_LINES.length).toBeGreaterThan(0);
    expect(PLANT_DEFAULT_SPEECH_LINES.length).toBeLessThanOrEqual(PLANT_SPEECH_MAX_LINES);
    for (const line of PLANT_DEFAULT_SPEECH_LINES) {
      expect(line.length).toBeGreaterThan(0);
      expect(line.length).toBeLessThanOrEqual(PLANT_SPEECH_MAX_CHARS);
    }
  });

  it('unlocks speaking from stage d3 onward', () => {
    expect(canPlantSpeak('d0')).toBe(false);
    expect(canPlantSpeak('d2')).toBe(false);
    expect(canPlantSpeak('d3')).toBe(true);
    expect(canPlantSpeak('d7')).toBe(true);
  });

  it('picks a line from the editable pool', () => {
    const line = pickPlantSpeechLine(null);
    expect(loadPlantSpeechLines()).toContain(line);
  });

  it('edits an existing line without creating new slots', () => {
    const current = loadPlantSpeechLines();
    const next = updatePlantSpeechLine(0, 'Oi!', current);
    expect(next).toHaveLength(current.length);
    expect(next[0]).toBe('Oi!');
    expect(() => updatePlantSpeechLine(current.length, 'Nova', current)).toThrow(/existentes/i);
  });
});
