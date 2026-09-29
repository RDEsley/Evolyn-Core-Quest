import { describe, expect, it } from 'vitest';
import { resolveMyPlantSpeechPosition } from './myplant-tree-speech-position';

describe('MyPlant tree speech placement', () => {
  it('keeps the speech inside a narrow mobile scene and below its header', () => {
    const position = resolveMyPlantSpeechPosition({
      anchorX: 6,
      anchorY: 180,
      sceneWidth: 320,
      sceneHeight: 480,
      bubbleWidth: 236,
      bubbleHeight: 48,
      obstacles: [{ left: 0, top: 0, right: 320, bottom: 74 }],
    });

    expect(position).not.toBeNull();
    expect(position!.left).toBeGreaterThanOrEqual(126);
    expect(position!.left).toBeLessThanOrEqual(194);
    expect(position!.bottom - 48).toBeGreaterThanOrEqual(82);
  });

  it('keeps the speech clear of controls and hides it when they leave no room', () => {
    const position = resolveMyPlantSpeechPosition({
      anchorX: 720,
      anchorY: 340,
      sceneWidth: 1440,
      sceneHeight: 760,
      bubbleWidth: 250,
      bubbleHeight: 52,
      obstacles: [{ left: 590, top: 270, right: 850, bottom: 350 }],
    });
    expect(position).not.toBeNull();
    expect(position!.bottom).toBeLessThanOrEqual(332);
    expect(position!.bottom - 52).toBeLessThan(270);

    expect(resolveMyPlantSpeechPosition({
      anchorX: 160,
      anchorY: 125,
      sceneWidth: 320,
      sceneHeight: 240,
      bubbleWidth: 220,
      bubbleHeight: 52,
      obstacles: [{ left: 0, top: 0, right: 320, bottom: 120 }],
    })).toBeNull();
  });
});
