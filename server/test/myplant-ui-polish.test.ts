import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FLOATING_FEEDBACK_MS,
  createFloatingFeedback,
  enqueueFloatingFeedback,
} from '../../client/src/features/myplant/floating-feedback.js';
import {
  MYPLANT_LEAF_GOLDEN_VARIANTS,
  MYPLANT_LEAF_GREEN_VARIANTS,
  resolveMyPlantLeafVariant,
} from '../../client/src/features/myplant/myplant-assets.js';
import {
  LEAVES_PER_VISUAL,
  MAX_VISUAL_LEAVES,
  spotForSlot,
  visualLeafCount,
} from '../../client/src/features/myplant/visual-leaves.js';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (path: string) => readFileSync(resolve(rootDir, path), 'utf8');

describe('MyPlant polish — visual leaves + floating feedback', () => {
  it('maps real Folhas to visual sprites as floor(real / 5) with cap', () => {
    expect(LEAVES_PER_VISUAL).toBe(5);
    expect(MAX_VISUAL_LEAVES).toBe(10);
    expect(visualLeafCount(0)).toBe(0);
    expect(visualLeafCount(4)).toBe(0);
    expect(visualLeafCount(5)).toBe(1);
    expect(visualLeafCount(9)).toBe(1);
    expect(visualLeafCount(10)).toBe(2);
    expect(visualLeafCount(11)).toBe(2);
    expect(visualLeafCount(15)).toBe(3);
    expect(visualLeafCount(100)).toBe(MAX_VISUAL_LEAVES);
  });

  it('ships green + golden leaf variants without distortion helpers', () => {
    for (let index = 1; index <= 6; index += 1) {
      expect(
        existsSync(resolve(rootDir, `client/public/media/myplant/leaves/leaf-plant-variant-${index}.png`)),
      ).toBe(true);
    }
    expect(MYPLANT_LEAF_GREEN_VARIANTS).toHaveLength(3);
    expect(MYPLANT_LEAF_GOLDEN_VARIANTS).toHaveLength(3);
    expect(resolveMyPlantLeafVariant('green', 0)).toContain('variant-1');
    expect(resolveMyPlantLeafVariant('golden', 0)).toContain('variant-4');
  });

  it('keeps resting leaf spots stable for the same slot/salt', () => {
    const a = spotForSlot(2, 9, MYPLANT_LEAF_GREEN_VARIANTS.length);
    const b = spotForSlot(2, 9, MYPLANT_LEAF_GREEN_VARIANTS.length);
    expect(a).toEqual(b);
    expect(a.xPct).toBeGreaterThanOrEqual(4);
    expect(a.xPct).toBeLessThanOrEqual(94);
    expect(a.yPct).toBeGreaterThanOrEqual(8);
    expect(a.yPct).toBeLessThanOrEqual(62);
    expect(a.tone).toBe('green');
  });

  it('auto-dismisses floating feedback within the target window', () => {
    expect(FLOATING_FEEDBACK_MS).toBeGreaterThanOrEqual(1_400);
    expect(FLOATING_FEEDBACK_MS).toBeLessThanOrEqual(2_200);
    const first = createFloatingFeedback('+12 Folhas', 'leaves');
    const second = createFloatingFeedback('+250 ml', 'water');
    const queued = enqueueFloatingFeedback([first], second);
    expect(queued).toHaveLength(2);
    expect(queued.at(-1)?.text).toBe('+250 ml');
  });

  it('garden uses floating layer and passive leaf component', () => {
    const garden = read('client/src/features/myplant/MyPlantGarden.tsx');
    expect(garden).toContain('FloatingFeedbackLayer');
    expect(garden).toContain('PassiveGroundLeaves');
    expect(garden).not.toContain('myplant-float-message');
    expect(read('client/src/pages/MyPlantPage.tsx')).toContain('pushFeedback');
    expect(read('client/src/pages/MyPlantPage.tsx')).not.toMatch(/setMessage\(/);
    expect(read('client/src/features/myplant/PassiveGroundLeaves.tsx')).toContain(
      'resolveMyPlantLeafVariant',
    );
  });

  it('internal pages use top-right close X', () => {
    const customize = read('client/src/pages/MyPlantCustomizePage.tsx');
    const collection = read('client/src/pages/MyPlantCollectionPage.tsx');
    expect(customize).toContain('myplant-subpage__close');
    expect(collection).toContain('myplant-subpage__close');
    expect(customize).not.toContain('ArrowLeft');
    expect(collection).not.toContain('ArrowLeft');
  });

  it('css animates leaf fall and toast life cycle with sized sprites', () => {
    const css = read('client/src/features/myplant/myplant.css');
    expect(css).toContain('myplant-leaf-fall');
    expect(css).toContain('myplant-float-life');
    expect(css).toContain('myplant-shelf');
    expect(css).toContain('--leaf-size-rest');
    expect(css).toContain('--leaf-size-fall');
    expect(css).not.toContain('.myplant-table {');
  });
});
