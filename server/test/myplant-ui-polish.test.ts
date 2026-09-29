import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FLOATING_FEEDBACK_MS,
  createFloatingFeedback,
  enqueueFloatingFeedback,
} from '../../client/src/features/myplant/floating-feedback.js';
import {
  EMPTY_LEAF_BUCKETS,
  LEAVES_PER_VISUAL,
  MAX_VISUAL_LEAVES,
  spotForSlot,
  syncLeafDropBuckets,
  visualLeafCount,
  visualSpritePlan,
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

  it('renders passive leaves as procedural instances, without the old sticker image layer', () => {
    const actors = read('client/src/features/myplant/tree3d/WorldActors.tsx');
    const passive = read('client/src/features/myplant/PassiveGroundLeaves.tsx');
    expect(actors).toContain('PassiveLeafVoxels');
    expect(actors).toContain('instancedMesh');
    expect(passive).toContain('myplant-ground-leaves__action');
    expect(passive).not.toContain('<img');
    expect(passive).not.toContain('Math.random');
    expect(passive).not.toContain('onAnimationEnd');
  });

  it('renders server-provided golden drops while greens group by 5', () => {
    const alwaysGreen = syncLeafDropBuckets(10, EMPTY_LEAF_BUCKETS, undefined, 0);
    expect(alwaysGreen).toEqual({ processed: 10, green: 10, golden: 0 });
    expect(visualSpritePlan(alwaysGreen)).toEqual({ greenCount: 2, goldenCount: 0 });

    const withGolden = syncLeafDropBuckets(5, EMPTY_LEAF_BUCKETS, undefined, 5);
    expect(withGolden).toEqual({ processed: 5, green: 0, golden: 5 });
    expect(visualSpritePlan(withGolden)).toEqual({ greenCount: 0, goldenCount: 5 });

    expect(syncLeafDropBuckets(0, withGolden)).toEqual(EMPTY_LEAF_BUCKETS);
  });

  it('keeps resting leaf spots stable for the same slot/salt', () => {
    const a = spotForSlot(2, 9, 4, { preferPlatform: false });
    const b = spotForSlot(2, 9, 4, { preferPlatform: false });
    expect(a).toEqual(b);
    expect(a.xPct).toBeGreaterThanOrEqual(3);
    expect(a.xPct).toBeLessThanOrEqual(96);
    expect(a.fallDurationMs).toBeGreaterThanOrEqual(2_600);
  });

  it('places platform-preferred spots near the tree on the grass island', () => {
    const platform = spotForSlot(1, 3, 4, { preferPlatform: true });
    expect(platform.onPlatform).toBe(true);
    expect(platform.xPct).toBeGreaterThanOrEqual(36);
    expect(platform.xPct).toBeLessThanOrEqual(64);
    expect(platform.yPct).toBeGreaterThanOrEqual(20);
    expect(platform.yPct).toBeLessThanOrEqual(34);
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

  it('garden uses floating layer, passive leaves and bee boost', () => {
    const garden = read('client/src/features/myplant/MyPlantGarden.tsx');
    expect(garden).toContain('FloatingFeedbackLayer');
    expect(garden).toContain('PassiveGroundLeaves');
    expect(garden).toContain('myplant-garden-controls--top');
    expect(garden).toContain('myplant-garden-controls--music');
    expect(garden).toContain('BeeBoostButton');
    expect(garden).not.toContain('myplant-collection-fab');
    expect(garden).not.toContain('myplant-float-message');
    expect(read('client/src/pages/MyPlantPage.tsx')).toContain('pushFeedback');
    expect(read('client/src/pages/MyPlantPage.tsx')).not.toMatch(/setMessage\(/);
    expect(garden).toContain('MyPlantTreeSpeech');
    expect(garden).toContain('MyPlantGameButton');
    expect(read('client/src/features/myplant/tree3d/MyPlantWorld.tsx')).toContain('PassiveLeafVoxels');
    expect(read('client/src/features/myplant/tree3d/MyPlantWorld.tsx')).toContain('MyPlantButterflyActor');
    expect(read('client/src/pages/MyPlantPage.tsx')).toContain('activateMyPlantBoost');
  });

  it('music button has no notification badge', () => {
    const music = read('client/src/features/myplant/MyPlantMusicButton.tsx');
    expect(music).not.toContain('myplant-music-button__note');
    expect(music).not.toContain('♪');
  });

  it('internal pages use top-right close X', () => {
    const customize = read('client/src/pages/MyPlantCustomizePage.tsx');
    const collection = read('client/src/pages/MyPlantCollectionPage.tsx');
    expect(customize).toContain('myplant-subpage__close');
    expect(collection).toContain('myplant-subpage__close');
    expect(customize).not.toContain('ArrowLeft');
    expect(collection).not.toContain('ArrowLeft');
  });

  it('keeps passive leaves/feedback and removes the old table background', () => {
    const css = read('client/src/features/myplant/myplant.css');
    const worldCss = read('client/src/features/myplant/myplant-world.css');
    const combinedCss = `${css}\n${worldCss}`;
    expect(worldCss).toContain('myplant-tree-speech');
    expect(css).toContain('myplant-float-life');
    expect(combinedCss).not.toContain('myplant-surface');
    expect(combinedCss).not.toContain('myplant-workbench__bg');
    expect(worldCss).toContain('myplant-ground-leaves__action');
    expect(worldCss).toContain('touch-action: pan-y');
    expect(combinedCss).not.toContain('-100dvh');
    expect(combinedCss).not.toContain('.myplant-table {');
    expect(read('client/src/pages/MyPlantPage.tsx')).not.toContain('garden-panel-background.png');
    expect(combinedCss).not.toContain('garden-panel-background.png');
    expect(worldCss).toContain('linear-gradient(180deg, var(--garden-sky), var(--garden-haze) 56%, #edf5e8 100%)');
    expect(worldCss).toMatch(/\.myplant-workbench\s*\{[^}]*overflow:\s*visible/);
    expect(worldCss).toContain('border-radius: 1.65rem 1.65rem 0 0');
    expect(combinedCss).not.toContain('background-color:#6b3d22');
    expect(combinedCss).not.toContain('.app-main--myplant:has(.myplant-page)');
  });

  it('MyPlant layout clears TopNavbar gap and BottomNav content padding', () => {
    const layout = read('client/src/components/layout/AppLayout.tsx');
    const css = read('client/src/features/myplant/myplant.css');
    const garden = read('client/src/features/myplant/MyPlantGarden.tsx');
    const page = read('client/src/pages/MyPlantPage.tsx');
    const panel = read('client/src/features/myplant/MyPlantReminderPanel.tsx');
    expect(layout).toContain('pt-[var(--top-navbar-height)]');
    expect(layout).not.toContain('pt-[calc(var(--top-navbar-height)+0.75rem)] md:max-w-none md:px-0 md:pb-0 md:pt-[calc(var(--top-navbar-height)+1rem)] app-main--myplant');
    expect(css).toContain('--bottom-nav-height,5.25rem');
    expect(css).toContain('.myplant-route-active .game-bottom-nav');
    expect(garden).toContain('isPlantDailyWaterComplete');
    expect(garden).toContain('plantWaterDisplayPercent');
    expect(garden).toContain('growthDay={props.growthDay}');
    expect(garden).not.toContain('myplant-hud__age');
    expect(garden).not.toContain('growth_awarded');
    expect(page).toContain('PageLoader');
    expect(page).toContain('booting');
    expect(page).toContain('Hidratação');
    expect(page).toContain('myplant-section-tabs');
    expect(panel).toContain('Hidratação e lembretes');
  });

  it('MyPlant surface does not use horizontal bleed that expands scrollWidth', () => {
    const css = read('client/src/features/myplant/myplant.css');
    const worldCss = read('client/src/features/myplant/myplant-world.css');
    const world = read('client/src/features/myplant/tree3d/VoxelGround.tsx');
    expect(css).not.toContain('myplant-surface');
    expect(world).toContain('InstancedMesh');
    expect(worldCss).toMatch(/\.myplant-page\s*\{[^}]*overflow-x:\s*clip/);
    expect(worldCss).toMatch(/\.myplant-garden\s*\{[^}]*overflow:\s*clip/);
  });

  it('TopNavbar and BottomNav stay position fixed in canonical CSS', () => {
    const navbar = read('client/src/styles/navbar.css');
    const hud = read('client/src/styles/hud.css');
    const surfaces = read('client/src/styles/surfaces.css');
    const polish = read('client/src/styles/product-polish.css');
    const perf = read('client/src/perf-mobile.css');
    expect(navbar).toMatch(/\.top-navbar\s*\{[^}]*position:\s*fixed\s*!important/);
    expect(navbar).toMatch(/\.top-navbar\s*\{[^}]*top:\s*0\s*!important/);
    expect(hud).toMatch(/\.game-bottom-nav\s*\{[^}]*position:\s*fixed\s*!important/);
    expect(hud).toMatch(/\.game-bottom-nav\s*\{[^}]*bottom:\s*0\s*!important/);
    expect(surfaces).toMatch(/\.game-app\s+\.game-bottom-nav\s*\{[^}]*position:\s*fixed\s*!important/);
    expect(polish).not.toMatch(/\.game-bottom-nav\s*\{[^}]*position:\s*(absolute|relative|sticky)/);
    expect(perf).not.toMatch(/\.game-bottom-nav\s*\{[^}]*position:\s*(absolute|relative|sticky)/);
  });

  it('gift overlays use FloatingRewardAmount with server amount', () => {
    const floating = read('client/src/components/effects/FloatingRewardAmount.tsx');
    const daily = read('client/src/components/effects/DailyGiftOverlay.tsx');
    const level = read('client/src/pages/LevelPathPage.tsx');
    expect(floating).toContain('FloatingRewardAmount');
    expect(floating).toContain('FloatingRewardBurst');
    expect(floating).toContain('+{started ? counted : 0}');
    expect(floating).toContain('reduceMotion');
    expect(daily).toContain('FloatingRewardAmount');
    expect(daily).toContain('rewardNumericAmount');
    expect(level).toContain('FloatingRewardBurst');
    expect(level).toContain('buildClaimFloatingItems');
  });
});
