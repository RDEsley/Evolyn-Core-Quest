import { act, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { OrthographicCamera, Scene } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_MYPLANT_APPEARANCE, type PlantAppearance } from '@shared/myplant';
import type { MyPlantWorldProps, TreePalette } from './tree3d.types';
import { MyPlantWorld } from './MyPlantWorld';

const probes = vi.hoisted(() => ({
  palette: vi.fn<typeof import('./tree-palette').resolvePlantPalette>(),
  model: vi.fn<typeof import('./tree-generator').generatePlantTree>(),
  ground: vi.fn<(props: { palette: TreePalette; treeHeight: number; background: string }) => null>(() => null),
  trunk: vi.fn<(props: { colors: readonly string[] }) => null>(() => null),
  canopy: vi.fn<(props: { colors: readonly string[]; sprouting: boolean }) => null>(() => null),
  watering: vi.fn<(props: { progress: number; amountMl: number; animated: boolean }) => null>(() => null),
  floating: vi.fn<(props: { animated: boolean }) => null>(() => null),
  birds: vi.fn<(props: { animated: boolean }) => null>(() => null),
  frames: vi.fn(),
  invalidate: vi.fn(),
  state: {} as {
    camera?: OrthographicCamera; scene?: Scene;
    gl?: { domElement: HTMLCanvasElement }; size?: { width: number; height: number };
    invalidate?: () => void;
  },
}));

vi.mock('@react-three/fiber', () => ({
  Canvas: ({ children }: { children: ReactNode }) => <div data-testid="canvas-harness">{children}</div>,
  useThree: (selector?: (state: typeof probes.state) => unknown) => selector ? selector(probes.state) : probes.state,
  useFrame: probes.frames,
}));
vi.mock('@/hooks/useLottieAsset', () => ({ useLottieAsset: () => null }));
vi.mock('./tree-palette', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./tree-palette')>();
  probes.palette.mockImplementation(actual.resolvePlantPalette);
  return { ...actual, resolvePlantPalette: probes.palette };
});
vi.mock('./tree-generator', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./tree-generator')>();
  probes.model.mockImplementation(actual.generatePlantTree);
  return { ...actual, generatePlantTree: probes.model };
});

// Preserve the real memo export (including its comparator), probing only its
// render body. This catches a removed memo boundary without requiring WebGL.
vi.mock('./VoxelGround', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./VoxelGround')>();
  return { ...actual, VoxelGround: { ...actual.VoxelGround, type: probes.ground } };
});
vi.mock('./VoxelTrunk', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./VoxelTrunk')>();
  return { ...actual, VoxelTrunk: { ...actual.VoxelTrunk, type: probes.trunk } };
});
vi.mock('./VoxelCanopy', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./VoxelCanopy')>();
  return { ...actual, VoxelCanopy: { ...actual.VoxelCanopy, type: probes.canopy } };
});
vi.mock('./TreeParticles', () => ({
  GardenBirds: probes.birds,
  GardenFireflies: () => null,
  FloatingLeafVoxels: probes.floating,
  WateringParticles: probes.watering,
}));
vi.mock('./WorldActors', () => ({
  MyPlantBeeActor: () => null,
  MyPlantButterflyActor: () => null,
  MyPlantGiftActor: () => null,
  PassiveLeafVoxels: () => null,
}));

const appearance: PlantAppearance = {
  tree_skin_id: 'myplant_tree_ancient',
  ground_skin_id: 'myplant_ground_bloom',
  leaf_skin_id: 'myplant_leaves_autumn',
};
const base: MyPlantWorldProps = {
  stage: 'd0', growthDay: 0, seed: 'performance-regression', appearance,
  quality: 'low', background: 'day', reaction: 'idle',
  waterProgress: 0, waterAmountMl: 500, animated: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  probes.state = {
    camera: new OrthographicCamera(-2, 2, 2, -2, 0.1, 80),
    scene: new Scene(), gl: { domElement: document.createElement('canvas') },
    size: { width: 360, height: 540 }, invalidate: probes.invalidate,
  };
  const originalError = console.error;
  vi.spyOn(console, 'error').mockImplementation((message: unknown, ...args: unknown[]) => {
    // R3F host tags are DOM nodes in this harness; retain unrelated errors.
    if (typeof message === 'string' && /incorrect casing|unrecognized in this browser|React does not recognize/.test(message)) return;
    originalError(message, ...args);
  });
});
afterEach(() => vi.restoreAllMocks());

describe('MyPlant static geometry during dynamic feedback', () => {
  it.each([0, 14])('keeps palette/model/geometry stable through 30 watering updates at growth day %s', (growthDay) => {
    const props = { ...base, growthDay };
    const view = render(<MyPlantWorld {...props} />);
    const palette = probes.ground.mock.calls[0]![0].palette;
    const initialGroundRenders = probes.ground.mock.calls.length;
    const initialTrunkRenders = probes.trunk.mock.calls.length;
    const initialCanopyRenders = probes.canopy.mock.calls.length;

    for (let frame = 1; frame <= 30; frame += 1) {
      act(() => view.rerender(<MyPlantWorld {...props} appearance={{ ...appearance }} waterProgress={frame / 30} />));
    }

    expect(probes.palette).toHaveBeenCalledOnce();
    expect(probes.model).toHaveBeenCalledOnce();
    expect(probes.ground).toHaveBeenCalledTimes(initialGroundRenders);
    expect(probes.trunk).toHaveBeenCalledTimes(initialTrunkRenders);
    expect(probes.canopy).toHaveBeenCalledTimes(initialCanopyRenders);
    expect(initialGroundRenders).toBe(1);
    expect(initialTrunkRenders).toBe(2);
    expect(initialCanopyRenders).toBe(1);
    expect(probes.ground.mock.lastCall![0].palette).toBe(palette);
    expect(probes.watering).toHaveBeenCalledTimes(30);
    expect(probes.watering.mock.lastCall![0]).toEqual(expect.objectContaining({ progress: 1, amountMl: 500, animated: true }));
    expect(probes.frames).toHaveBeenCalled();
  });

  it('rebuilds the model for growth and refreshes geometry for a changed skin', () => {
    const view = render(<MyPlantWorld {...base} />);
    const originalPalette = probes.ground.mock.lastCall![0].palette;
    view.rerender(<MyPlantWorld {...base} growthDay={14} appearance={{ ...appearance }} />);
    expect(probes.model).toHaveBeenCalledTimes(2);
    expect(probes.palette).toHaveBeenCalledOnce();
    expect(probes.ground).toHaveBeenCalledTimes(2);
    expect(probes.trunk).toHaveBeenCalledTimes(4);
    expect(probes.canopy).toHaveBeenCalledTimes(2);
    expect(probes.canopy.mock.lastCall![0].sprouting).toBe(false);

    view.rerender(<MyPlantWorld {...base} growthDay={14} appearance={{ ...DEFAULT_MYPLANT_APPEARANCE }} />);
    expect(probes.model).toHaveBeenCalledTimes(2);
    expect(probes.palette).toHaveBeenCalledTimes(2);
    expect(probes.ground).toHaveBeenCalledTimes(3);
    expect(probes.trunk).toHaveBeenCalledTimes(6);
    expect(probes.canopy).toHaveBeenCalledTimes(3);
    const updatedPalette = probes.ground.mock.lastCall![0].palette;
    expect(updatedPalette).not.toBe(originalPalette);
    expect(updatedPalette.leaves).not.toEqual(originalPalette.leaves);
    expect(probes.canopy.mock.lastCall![0].colors).toBe(updatedPalette.leaves);
  });

  it('continues updating particle motion/amount while static geometry stays memoized', () => {
    const view = render(<MyPlantWorld {...base} growthDay={14} waterProgress={0.2} />);
    view.rerender(<MyPlantWorld {...base} growthDay={14} waterProgress={0.7} waterAmountMl={250} animated={false} appearance={{ ...appearance }} />);
    expect(probes.watering.mock.lastCall![0]).toEqual(expect.objectContaining({ progress: 0.7, amountMl: 250, animated: false }));
    expect(probes.floating.mock.lastCall![0].animated).toBe(false);
    expect(probes.birds.mock.lastCall![0].animated).toBe(false);
    expect(probes.ground).toHaveBeenCalledOnce();
    expect(probes.trunk).toHaveBeenCalledTimes(2);
    expect(probes.canopy).toHaveBeenCalledOnce();

    view.rerender(<MyPlantWorld {...base} growthDay={14} waterProgress={0.8} waterAmountMl={250} animated appearance={{ ...appearance }} />);
    expect(probes.watering.mock.lastCall![0]).toEqual(expect.objectContaining({ progress: 0.8, animated: true }));
    expect(probes.floating.mock.lastCall![0].animated).toBe(true);
    expect(probes.birds.mock.lastCall![0].animated).toBe(true);
    expect(probes.ground).toHaveBeenCalledOnce();
  });
});
