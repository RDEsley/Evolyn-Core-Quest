import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FLOATING_FEEDBACK_MS,
  createFloatingFeedback,
  enqueueFloatingFeedback,
} from '../../client/src/features/myplant/floating-feedback.js';
import { buildPassiveLeaves } from '../../client/src/features/myplant/pending-leaf-layout.js';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (path: string) => readFileSync(resolve(rootDir, path), 'utf8');

describe('MyPlant polish — visual leaves + floating feedback', () => {
  it('keeps one deterministic visual per server-owned pending leaf', () => {
    const leaves = [
      { id: 'leaf-01', tone: 'common' as const, created_at: '2026-09-29T10:00:00Z' },
      { id: 'leaf-02', tone: 'golden' as const, created_at: '2026-09-29T10:01:00Z' },
      { id: 'leaf-03', tone: 'common' as const, created_at: '2026-09-29T10:02:00Z' },
    ];
    const first = buildPassiveLeaves('plant-seed', leaves);
    const reloaded = buildPassiveLeaves('plant-seed', [...leaves].reverse());
    const byId = new Map(reloaded.map((leaf) => [leaf.id, leaf]));

    expect(first).toHaveLength(leaves.length);
    expect(first.map((leaf) => leaf.id)).toEqual(['leaf-01', 'leaf-02', 'leaf-03']);
    for (const leaf of first) expect(leaf).toEqual(byId.get(leaf.id));
    expect(first.map((leaf) => leaf.tone)).toEqual(['leaf', 'golden', 'leaf']);
  });

  it('keeps the 100-leaf cap in a single deterministic visual batch', () => {
    const leaves = Array.from({ length: 100 }, (_, index) => ({
      id: `leaf-${index}`,
      tone: index === 0 ? 'golden' as const : 'common' as const,
      created_at: `2026-09-29T10:${String(index % 60).padStart(2, '0')}:00Z`,
    }));
    const visuals = buildPassiveLeaves('plant-seed', leaves);

    expect(visuals).toHaveLength(100);
    expect(new Set(visuals.map((leaf) => leaf.id)).size).toBe(100);
    expect(visuals.filter((leaf) => leaf.tone === 'golden')).toHaveLength(1);
  });

  it('renders passive leaves as procedural instances with a keyboard collection action', () => {
    const actors = read('client/src/features/myplant/tree3d/WorldActors.tsx');
    const passive = read('client/src/features/myplant/PassiveGroundLeaves.tsx');
    expect(actors).toContain('PassiveLeafVoxels');
    expect(actors).toContain('instancedMesh');
    expect(passive).toContain('myplant-ground-leaves__action');
    expect(passive).toContain('aria-label={`Colher ${label}');
    expect(passive).toContain('event.detail === 0');
    expect(passive).not.toContain('Math.random');
    expect(passive).not.toContain('onAnimationEnd');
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
