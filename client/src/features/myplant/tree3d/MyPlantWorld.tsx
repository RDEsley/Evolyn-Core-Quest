import { GardenThemeDecor } from './GardenThemeDecor';
import { GARDEN_ITEM_BY_ID } from '@shared/myplant-catalog';
import { visibleGardenGifts } from '../gift-ground-layout';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrthographicCamera, Vector3, type Group } from 'three';
import { LottieView } from '@/components/ui/LottieView';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { EvolynVoxelTree } from './EvolynVoxelTree';
import { frameMyPlantCamera, PLANT_CAMERA_FREE_ZOOM_RANGE, resolvePlantCameraOffset } from './camera-framing';
import { capturePlantWorld } from './capture-plant-world';
import { trackRendererLookupTexture } from './renderer-texture-scope';
import { MyPlantTreeFallback } from './MyPlantTreeFallback';
import { DEFAULT_MYPLANT_APPEARANCE, type PlantAppearance, type PlantStage } from '@shared/myplant';
import { GardenBirds, GardenFireflies, FloatingLeafVoxels, WateringParticles } from './TreeParticles';
import { VoxelGround } from './VoxelGround';
import { EVOLYN_GARDEN_SKIES, resolvePlantPalette } from './tree-palette';
import { resolvePlantTreeGrowth } from './tree-growth-model';
import { MyPlantBeeActor, MyPlantButterflyActor, MyPlantGiftActor, PassiveLeafVoxels } from './WorldActors';
import type { MyPlantWorldProps } from './tree3d.types';

const BUTTERFLY_LOTTIE_URL = '/media/myplant/environment/Butterfly.json';

interface CaptureBridgeProps {
  onCaptureReady?: MyPlantWorldProps['onCaptureReady'];
  focusY: number;
  frameWidth: number;
  frameHeight: number;
  treeHeight: number;
  worldRef: { current: Group | null };
}

function CaptureBridge({ onCaptureReady, focusY, frameWidth, frameHeight, treeHeight, worldRef }: CaptureBridgeProps) {
  const { gl, scene, camera } = useThree();
  const invalidate = useThree((state) => state.invalidate);
  const capture = useCallback(async () => {
    const world = worldRef.current;
    const rotation = world?.rotation.y ?? 0;
    const orthographicCamera = camera as OrthographicCamera;
    const cameraPosition = camera.position.clone();
    const cameraQuaternion = camera.quaternion.clone();
    const cameraZoom = orthographicCamera.zoom;
    try {
      if (world) world.rotation.y = 0;
      frameMyPlantCamera(orthographicCamera, frameWidth, frameHeight, treeHeight);
      return await capturePlantWorld(gl, scene, camera, focusY, treeHeight);
    } finally {
      if (world) world.rotation.y = rotation;
      camera.position.copy(cameraPosition);
      camera.quaternion.copy(cameraQuaternion);
      orthographicCamera.zoom = cameraZoom;
      orthographicCamera.updateProjectionMatrix();
      orthographicCamera.updateMatrixWorld();
      invalidate();
    }
  }, [camera, focusY, frameHeight, frameWidth, gl, invalidate, scene, treeHeight, worldRef]);

  useEffect(() => {
    onCaptureReady?.(capture);
    return () => onCaptureReady?.(null);
  }, [capture, onCaptureReady]);

  return null;
}

interface SceneProps extends MyPlantWorldProps {
  quality: 'low' | 'medium' | 'high';
  onButterflyAnchorChange?: (point: { x: number; y: number } | null) => void;
  onGiftAnchorChange?: (giftId: string, point: { x: number; y: number } | null) => void;
}

function WorldScene({ species = 'sprout_01', stage, growthDay, seed, theme = 'default', appearance, quality, background, reaction, waterProgress, waterAmountMl, pendingLeaves = [], pendingGifts = [], passiveBusy = false, rakeActive = false, boostActive = false, butterflyAvailable = false, onCollectPassive, onRakeFinished, onRakeCursorChange, onRakeSelectionChange, onRakeTouch, onRakeCancelled, animated, cameraOffsetY = 0, cameraResetKey = 0, cameraFree = false, onCaptureReady, onTreeAnchorChange, onButterflyAnchorChange, onGiftAnchorChange }: SceneProps) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);
  const worldRef = useRef<Group>(null);
  const projectedTreeTop = useMemo(() => new Vector3(), []);
  const cameraBaseZoom = useRef(1);
  const cameraFrame = useRef<{ width: number; height: number; treeHeight: number; resetKey: number } | null>(null);
  const cameraTarget = useRef({ yaw: 0, offset: 0, zoom: 1 });
  const currentOffset = useRef(0);
  const treeSkin = appearance?.tree_skin_id ?? DEFAULT_MYPLANT_APPEARANCE.tree_skin_id;
  const groundSkin = appearance?.ground_skin_id ?? DEFAULT_MYPLANT_APPEARANCE.ground_skin_id;
  const leafSkin = appearance?.leaf_skin_id ?? DEFAULT_MYPLANT_APPEARANCE.leaf_skin_id;
  const themeId = appearance?.theme_id ?? 'default';
  const palette = useMemo(() => resolvePlantPalette(theme, {
    tree_skin_id: treeSkin, ground_skin_id: groundSkin, leaf_skin_id: leafSkin, theme_id: themeId,
  }, species), [groundSkin, leafSkin, theme, themeId, treeSkin, species]);
  const growth = useMemo(() => resolvePlantTreeGrowth(growthDay, stage), [growthDay, stage]);

  useLayoutEffect(() => trackRendererLookupTexture(scene), [scene]);

  useLayoutEffect(() => {
    const previous = cameraFrame.current;
    const frameChanged = !previous
      || previous.width !== size.width
      || previous.height !== size.height
      || previous.treeHeight !== growth.height
      || previous.resetKey !== cameraResetKey;
    const previousZoom = camera.zoom;
    cameraBaseZoom.current = frameMyPlantCamera(camera as OrthographicCamera, size.width, size.height, growth.height, previous ? currentOffset.current : cameraOffsetY, frameChanged ? undefined : previousZoom, cameraFree ? PLANT_CAMERA_FREE_ZOOM_RANGE : [0.75, 1.35] as const);
    if (frameChanged && previous) {
      const zoomRange = cameraFree ? PLANT_CAMERA_FREE_ZOOM_RANGE : [0.75, 1.35] as const;
      cameraTarget.current.zoom = Math.max(cameraBaseZoom.current * zoomRange[0], Math.min(cameraBaseZoom.current * zoomRange[1], cameraTarget.current.zoom));
    }
    if (previous && previous.resetKey !== cameraResetKey) {
      cameraTarget.current = { yaw: 0, offset: 0, zoom: cameraBaseZoom.current };
    }
    if (!previous) cameraTarget.current.zoom = cameraBaseZoom.current;
    cameraFrame.current = { width: size.width, height: size.height, treeHeight: growth.height, resetKey: cameraResetKey };
  }, [camera, cameraFree, cameraOffsetY, cameraResetKey, growth.height, size.height, size.width]);

  useEffect(() => {
    if (!cameraFree) {
      cameraTarget.current = { yaw: 0, offset: 0, zoom: cameraBaseZoom.current };
      invalidate();
    }
  }, [cameraFree, invalidate]);

  useFrame((_, delta) => {
    const world = worldRef.current;
    if (!world) return;
    const target = cameraTarget.current;
    const factor = 1 - Math.exp(-Math.min(delta, 0.05) / (cameraFree ? 0.09 : 0.11));
    world.rotation.y += (target.yaw - world.rotation.y) * factor;
    currentOffset.current += (target.offset - currentOffset.current) * factor;
    const nextZoom = camera.zoom + (target.zoom - camera.zoom) * factor;
    if (Math.abs(world.rotation.y - target.yaw) > 0.001 || Math.abs(currentOffset.current - target.offset) > 0.001 || Math.abs(camera.zoom - target.zoom) > 0.01) {
      frameMyPlantCamera(camera as OrthographicCamera, size.width, size.height, growth.height, currentOffset.current, nextZoom, cameraFree ? PLANT_CAMERA_FREE_ZOOM_RANGE : [0.75, 1.35] as const);
      invalidate();
    }

    if (onTreeAnchorChange) {
      const crownTopRatio = growth.day < 3 ? 0.78 : growth.day >= 27 ? 1.1 : 1.02;
      projectedTreeTop.set(0, growth.height * crownTopRatio + 0.19, 0);
      world.localToWorld(projectedTreeTop);
      projectedTreeTop.project(camera);
      if (projectedTreeTop.z >= -1 && projectedTreeTop.z <= 1) {
        onTreeAnchorChange({
          x: ((projectedTreeTop.x + 1) / 2) * size.width,
          y: ((1 - projectedTreeTop.y) / 2) * size.height,
        });
      } else {
        onTreeAnchorChange(null);
      }
    }
  });

  useEffect(() => {
    const canvas = gl.domElement;
    if (!cameraFree) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let pinchDistance = 0;
    const distance = () => {
      const [a, b] = [...pointers.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const onDown = (event: PointerEvent) => {
      if (event.target !== canvas || (event.pointerType === 'mouse' && event.button !== 0)) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 2) pinchDistance = distance();
      canvas.setPointerCapture(event.pointerId);
      event.preventDefault();
    };
    const onMove = (event: PointerEvent) => {
      const point = pointers.get(event.pointerId);
      if (!point) return;
      if (pointers.size === 1) {
        cameraTarget.current.yaw = Math.max(-1.2, Math.min(1.2, cameraTarget.current.yaw + (event.clientX - point.x) / Math.max(280, size.width) * 2.2));
        cameraTarget.current.offset = resolvePlantCameraOffset(cameraTarget.current.offset + (point.y - event.clientY) / Math.max(320, size.height) * 1.3, growth.height);
      } else {
        const before = pinchDistance || distance();
        point.x = event.clientX;
        point.y = event.clientY;
        const after = distance();
        if (before > 0) cameraTarget.current.zoom = Math.max(cameraBaseZoom.current * PLANT_CAMERA_FREE_ZOOM_RANGE[0], Math.min(cameraBaseZoom.current * PLANT_CAMERA_FREE_ZOOM_RANGE[1], cameraTarget.current.zoom * after / before));
        pinchDistance = after;
      }
      point.x = event.clientX;
      point.y = event.clientY;
      invalidate();
      event.preventDefault();
    };
    const onUp = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      pinchDistance = pointers.size === 2 ? distance() : 0;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    };
    const onWheel = (event: WheelEvent) => {
      cameraTarget.current.zoom = Math.max(cameraBaseZoom.current * PLANT_CAMERA_FREE_ZOOM_RANGE[0], Math.min(cameraBaseZoom.current * PLANT_CAMERA_FREE_ZOOM_RANGE[1], cameraTarget.current.zoom * Math.exp(-event.deltaY * 0.001)));
      invalidate();
      event.preventDefault();
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [cameraFree, gl, growth.height, invalidate, size.height, size.width]);

  const normalSky = EVOLYN_GARDEN_SKIES[background];
  const themeColors = palette.environment ? GARDEN_ITEM_BY_ID[palette.environment]?.colors : undefined;
  const sky = themeColors ? { sky: background === 'night' ? themeColors[0] : themeColors[1], haze: themeColors[2], distant: themeColors[0] } : normalSky;
  const night = background === 'night';
  const warmLight = background === 'morning' || background === 'sunset';
  return (
    <>
      <fog attach="fog" args={[sky.sky, 13, 28]} />
      <ambientLight intensity={night ? 0.85 : 1.05} color={night ? '#d9e9f4' : '#fff9e9'} />
      <hemisphereLight args={[night ? '#cde4ef' : '#f8fff2', '#627d4e', night ? 0.8 : 1.05]} />
      <directionalLight position={[-4, 8, 5]} intensity={night ? 1.35 : 2.1} color={night ? '#d8e9ff' : warmLight ? '#ffe5ba' : '#fff4d5'} />
      <directionalLight position={[4, 4, -4]} intensity={night ? 0.42 : 0.62} color={night ? '#a9d6e8' : '#d1f1dc'} />

      <group>
        <DistantHills haze={sky.haze} distant={sky.distant} />
      </group>
      <group ref={worldRef}>
        <GardenThemeDecor palette={palette} />
        <VoxelGround seed={seed ?? 'evolyn'} palette={palette} treeHeight={growth.height} background={background} />
        <EvolynVoxelTree
          species={species}
          stage={stage}
          growthDay={growthDay}
          seed={seed}
          reaction={reaction}
          waterProgress={waterProgress}
          animated={animated}
          palette={palette}
          quality={quality}
        />
        {night
          ? <GardenFireflies seed={seed ?? 'evolyn'} height={growth.height} animated={animated} />
          : <GardenBirds seed={seed ?? 'evolyn'} height={growth.height} animated={animated} sunset={background === 'sunset'} />}
        <FloatingLeafVoxels seed={seed ?? 'evolyn'} palette={palette} height={growth.height} animated={animated && growth.day >= 3} />
        {!night ? <MyPlantBeeActor seed={seed ?? 'evolyn'} treeHeight={growth.height} animated={animated} pollenActive={boostActive} /> : null}
        {butterflyAvailable ? (
          <MyPlantButterflyActor
            seed={seed ?? 'evolyn'}
            treeHeight={growth.height}
            animated={animated}
            onScreenPositionChange={onButterflyAnchorChange}
          />
        ) : null}
        {visibleGardenGifts(pendingGifts).map(({ gift, position }) => <MyPlantGiftActor key={gift.id} giftId={gift.id} position={position} onScreenPositionChange={onGiftAnchorChange} />)}
        <PassiveLeafVoxels
          seed={seed ?? 'evolyn'}
          leaves={pendingLeaves}
          busy={passiveBusy}
          rakeActive={rakeActive}
          animated={animated}
          palette={palette}
          onCollect={onCollectPassive}
          onRakeFinished={onRakeFinished}
          onRakeCursorChange={onRakeCursorChange}
          onSelectionChange={onRakeSelectionChange}
          onRakeTouch={onRakeTouch}
          onRakeCancelled={onRakeCancelled}
        />
        {waterProgress > 0 ? <WateringParticles progress={waterProgress} amountMl={waterAmountMl} treeHeight={growth.height} animated={animated} /> : null}
      </group>
      <CaptureBridge onCaptureReady={onCaptureReady} focusY={growth.height * 0.43} frameWidth={size.width} frameHeight={size.height} treeHeight={growth.height} worldRef={worldRef} />
    </>
  );
}

function DistantHills({ haze, distant }: { haze: string; distant: string }) {
  const hills = useMemo(() => [
    { position: [-4.2, -0.55, -7.4] as const, scale: [3.2, 1.1, 0.78] as const, color: haze, opacity: 0.38 },
    { position: [3.2, -0.42, -7.9] as const, scale: [3.5, 1.35, 0.86] as const, color: haze, opacity: 0.36 },
    { position: [-3.55, -0.78, -4.9] as const, scale: [2.3, 0.98, 0.72] as const, color: distant, opacity: 0.3 },
    { position: [3.7, -0.92, -5.3] as const, scale: [2.65, 1.14, 0.74] as const, color: distant, opacity: 0.27 },
  ], [distant, haze]);
  return (
    <group>
      {hills.map((hill, index) => (
        <mesh key={index} position={hill.position} scale={hill.scale}>
          <sphereGeometry args={[1, 14, 8]} />
          <meshBasicMaterial color={hill.color} transparent opacity={hill.opacity} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

export function MyPlantWorld({ species = 'sprout_01', stage, growthDay, seed, theme = 'default', appearance, quality = 'auto', background = 'day', reaction, waterProgress, waterAmountMl, pendingLeaves = [], pendingGifts = [], passiveBusy = false, giftBusy = false, rakeActive = false, boostActive = false, butterflyAvailable = false, onCollectPassive, onRakeFinished, onRakeCursorChange, onRakeSelectionChange, onRakeTouch, onRakeCancelled, onCollectButterfly, onCollectGift, animated, cameraOffsetY = 0, cameraResetKey = 0, cameraFree = false, onCaptureReady, onTreeAnchorChange, onRendererReady }: MyPlantWorldProps) {
  const [contextLost, setContextLost] = useState(false);
  const [rendererAttempt, setRendererAttempt] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [compactViewport, setCompactViewport] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 680px)').matches,
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const butterflyOverlayRef = useRef<HTMLButtonElement | null>(null);
  const giftOverlayRefs = useRef(new Map<string, HTMLButtonElement>());
  const butterflyData = useLottieAsset(BUTTERFLY_LOTTIE_URL, butterflyAvailable && !reducedMotion);
  const listenersRef = useRef<{ lost: EventListener; restored: EventListener } | null>(null);
  const resolvedQuality = quality === 'auto' ? (compactViewport ? 'low' : 'medium') : quality;
  const stageDescription = `Árvore MyPlant, dia ${Math.max(0, Math.min(30, growthDay ?? 0))} de 30`;
  const visibleGifts = visibleGardenGifts(pendingGifts);

  const updateButterflyAnchor = useCallback((point: { x: number; y: number } | null) => {
    const overlay = butterflyOverlayRef.current;
    if (!overlay) return;
    if (!point) {
      overlay.style.display = 'none';
      return;
    }
    overlay.style.left = `${point.x}px`;
    overlay.style.top = `${point.y}px`;
    overlay.style.display = 'grid';
  }, []);

  const updateGiftAnchor = useCallback((giftId: string, point: { x: number; y: number } | null) => {
    const overlay = giftOverlayRefs.current.get(giftId);
    if (!overlay) return;
    if (!point) {
      overlay.style.display = 'none';
      return;
    }
    overlay.style.left = `${point.x}px`;
    overlay.style.top = `${point.y}px`;
    overlay.style.display = 'grid';
  }, []);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setReducedMotion(query.matches);
    query.addEventListener('change', syncMotion);
    return () => query.removeEventListener('change', syncMotion);
  }, []);

  useEffect(() => {
    if (contextLost) {
      updateButterflyAnchor(null);
      for (const id of giftOverlayRefs.current.keys()) updateGiftAnchor(id, null);
    }
  }, [contextLost, updateButterflyAnchor, updateGiftAnchor]);

  useEffect(() => {
    const query = window.matchMedia('(max-width: 680px)');
    const syncCompactViewport = () => setCompactViewport(query.matches);
    syncCompactViewport();
    query.addEventListener('change', syncCompactViewport);
    return () => query.removeEventListener('change', syncCompactViewport);
  }, []);

  const handleCreated = useCallback(({ gl }: { gl: { domElement: HTMLCanvasElement } }) => {
    const previousCanvas = canvasRef.current;
    const previousListeners = listenersRef.current;
    if (previousCanvas && previousListeners) {
      previousCanvas.removeEventListener('webglcontextlost', previousListeners.lost);
      previousCanvas.removeEventListener('webglcontextrestored', previousListeners.restored);
    }
    const canvas = gl.domElement;
    canvasRef.current = canvas;
    onRendererReady?.();
    const lost: EventListener = (event) => {
      event.preventDefault();
      setContextLost(true);
    };
    const restored: EventListener = () => setContextLost(false);
    canvas.addEventListener('webglcontextlost', lost, false);
    canvas.addEventListener('webglcontextrestored', restored, false);
    listenersRef.current = { lost, restored };
  }, [onRendererReady]);

  useEffect(() => () => {
    const canvas = canvasRef.current;
    const listeners = listenersRef.current;
    if (canvas && listeners) {
      canvas.removeEventListener('webglcontextlost', listeners.lost);
      canvas.removeEventListener('webglcontextrestored', listeners.restored);
    }
    onCaptureReady?.(null);
  }, [onCaptureReady]);

  const retryRenderer = () => {
    setContextLost(false);
    setRendererAttempt((attempt) => attempt + 1);
  };

  return (
    <div className="myplant-world" data-quality={resolvedQuality} data-renderer={contextLost ? 'fallback' : 'webgl'} data-camera-free={cameraFree ? 'true' : 'false'}>
      <Canvas
        key={rendererAttempt}
        className="myplant-world__canvas"
        orthographic
        camera={{ position: [5.8, 7.2, 9.5], zoom: 1, near: 0.1, far: 80 }}
        dpr={resolvedQuality === 'low' ? [1, 1.15] : [1, 1.45]}
        frameloop={animated && !contextLost ? 'always' : 'demand'}
        gl={{ alpha: true, antialias: resolvedQuality !== 'low', powerPreference: 'low-power', preserveDrawingBuffer: false }}
        onCreated={handleCreated}
        fallback={<RendererUnavailableFallback species={species} growthDay={growthDay} stage={stage} appearance={appearance} onRendererReady={onRendererReady} />}
        aria-hidden="true"
      >
        <WorldScene
          species={species}
          stage={stage}
          growthDay={growthDay}
          seed={seed}
          theme={theme}
          appearance={appearance}
          quality={resolvedQuality}
          background={background}
          reaction={reaction}
          waterProgress={waterProgress}
          waterAmountMl={waterAmountMl}
          pendingLeaves={pendingLeaves}
          pendingGifts={pendingGifts}
          passiveBusy={passiveBusy}
          giftBusy={giftBusy}
          rakeActive={rakeActive}
          boostActive={boostActive}
          butterflyAvailable={butterflyAvailable}
          onCollectPassive={onCollectPassive}
          onRakeFinished={onRakeFinished}
          onRakeCursorChange={onRakeCursorChange}
          onRakeSelectionChange={onRakeSelectionChange}
          onRakeTouch={onRakeTouch}
          onRakeCancelled={onRakeCancelled}
          onButterflyAnchorChange={contextLost ? undefined : updateButterflyAnchor}
          onGiftAnchorChange={contextLost ? undefined : updateGiftAnchor}
          animated={animated && !contextLost}
          cameraOffsetY={cameraOffsetY}
          cameraResetKey={cameraResetKey}
          cameraFree={cameraFree}
          onCaptureReady={onCaptureReady}
          onTreeAnchorChange={onTreeAnchorChange}
        />
      </Canvas>
      {butterflyAvailable ? (
        <button
          ref={butterflyOverlayRef}
          type="button"
          className="myplant-world__butterfly-hit-target"
          style={{ display: 'none' }}
          tabIndex={-1}
          aria-hidden="true"
          disabled={contextLost || cameraFree || !onCollectButterfly}
          onClick={() => onCollectButterfly?.()}
        >
          {reducedMotion || !butterflyData
            ? <span className="myplant-world__butterfly-fallback">🦋</span>
            : <LottieView data={butterflyData} loop contain />}
        </button>
      ) : null}
      {visibleGifts.map(({ gift }) => (
        <button key={gift.id}
          ref={element => { if (element) giftOverlayRefs.current.set(gift.id, element); else giftOverlayRefs.current.delete(gift.id); }}
          type="button" className="myplant-world__gift-hit-target" style={{ display: 'none' }}
          aria-label={`Abrir ${gift.kind === 'mega' ? 'Mega Plant' : 'presente'}${gift.reward_day ? ` do dia ${gift.reward_day}` : ''}`}
          disabled={contextLost || cameraFree || giftBusy}
          onClick={event => onCollectGift?.(gift.id, event.currentTarget)}
        ><span aria-hidden="true" className="myplant-world__gift-hit-target__badge">Abrir</span></button>
      ))}
      {contextLost ? (
        <div className="myplant-world__recovery" role="status">
          <MyPlantTreeFallback species={species} growthDay={growthDay} stage={stage} appearance={appearance} />
          <div>
            <span>A árvore continua aqui enquanto a cena gráfica se recupera.</span>
            <button type="button" onClick={retryRenderer}>Recarregar cena</button>
          </div>
        </div>
      ) : null}
      <span className="sr-only">{stageDescription}</span>
    </div>
  );
}

function RendererUnavailableFallback({
  species,
  growthDay,
  stage,
  appearance,
  onRendererReady,
}: {
  species: MyPlantWorldProps['species'];
  growthDay?: number;
  stage: PlantStage;
  appearance?: PlantAppearance;
  onRendererReady?: () => void;
}) {
  useEffect(() => onRendererReady?.(), [onRendererReady]);
  return <MyPlantTreeFallback species={species} growthDay={growthDay} stage={stage} appearance={appearance} />;
}
