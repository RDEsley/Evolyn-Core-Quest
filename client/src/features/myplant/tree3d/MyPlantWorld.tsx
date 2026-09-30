import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrthographicCamera, Vector3, type Group } from 'three';
import { LottieView } from '@/components/ui/LottieView';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { EvolynVoxelTree } from './EvolynVoxelTree';
import { frameMyPlantCamera, stepPlantCameraYawReturn } from './camera-framing';
import { capturePlantWorld } from './capture-plant-world';
import { trackRendererLookupTexture } from './renderer-texture-scope';
import { MyPlantTreeFallback } from './MyPlantTreeFallback';
import type { PlantAppearance, PlantStage } from '@shared/myplant';
import { AmbientTreeParticles, FloatingLeafVoxels, WateringParticles } from './TreeParticles';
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
      return await capturePlantWorld(gl, scene, camera, focusY);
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
  onGiftAnchorChange?: (point: { x: number; y: number } | null) => void;
}

function WorldScene({ stage, growthDay, seed, theme = 'default', appearance, quality, background, reaction, waterProgress, waterAmountMl, pendingLeaves = [], pendingGifts = [], passiveBusy = false, rakeActive = false, boostActive = false, butterflyAvailable = false, onCollectPassive, onRakeFinished, onRakeCursorChange, onRakeSelectionChange, animated, cameraOffsetY = 0, cameraResetKey = 0, onCaptureReady, onTreeAnchorChange, onButterflyAnchorChange, onGiftAnchorChange }: SceneProps) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);
  const worldRef = useRef<Group>(null);
  const projectedTreeTop = useMemo(() => new Vector3(), []);
  const cameraBaseZoom = useRef(1);
  const cameraFrame = useRef<{ width: number; height: number; treeHeight: number; resetKey: number } | null>(null);
  const yawReturnActive = useRef(false);
  const palette = useMemo(() => resolvePlantPalette(theme, appearance), [appearance, theme]);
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
    cameraBaseZoom.current = frameMyPlantCamera(camera as OrthographicCamera, size.width, size.height, growth.height, cameraOffsetY, frameChanged ? undefined : previousZoom);
    if (previous && previous.resetKey !== cameraResetKey) {
      if (worldRef.current) worldRef.current.rotation.y = 0;
      yawReturnActive.current = false;
    }
    cameraFrame.current = { width: size.width, height: size.height, treeHeight: growth.height, resetKey: cameraResetKey };
  }, [camera, cameraOffsetY, cameraResetKey, growth.height, size.height, size.width]);

  useFrame((_, delta) => {
    const world = worldRef.current;
    if (!world) return;
    if (yawReturnActive.current) {
      world.rotation.y = stepPlantCameraYawReturn(world.rotation.y, delta);
      if (world.rotation.y === 0) yawReturnActive.current = false;
    }

    if (onTreeAnchorChange) {
      const crownTopRatio = growth.day < 3 ? 1.02 : growth.day >= 27 ? 1.25 : 0.99;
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
    const pointers = new Map<number, { x: number; y: number; startX: number; startY: number; mode: 'pending' | 'vertical' | 'ground' | 'rotate' }>();
    let pinchStart: { distance: number; zoom: number } | null = null;
    let baseYaw = 0;
    const rect = () => canvas.getBoundingClientRect();
    const distance = (points: Array<{ x: number; y: number }>) => Math.hypot(points[0]!.x - points[1]!.x, points[0]!.y - points[1]!.y);
    const returnYaw = () => {
      if (!worldRef.current) return;
      if (animated) {
        yawReturnActive.current = true;
      } else {
        worldRef.current.rotation.y = 0;
        yawReturnActive.current = false;
        invalidate();
      }
    };
    const onDown = (event: PointerEvent) => {
      if (rakeActive || event.target !== canvas || (event.pointerType === 'mouse' && event.button !== 0)) return;
      yawReturnActive.current = false;
      const bounds = rect();
      pointers.set(event.pointerId, {
        x: event.clientX - bounds.left,
        y: event.clientY - bounds.top,
        startX: event.clientX - bounds.left,
        startY: event.clientY - bounds.top,
        mode: 'pending',
      });
      if (pointers.size === 2) {
        const points = [...pointers.values()];
        pinchStart = { distance: Math.max(1, distance(points)), zoom: camera.zoom };
        for (const point of pointers.values()) {
          point.mode = 'pending';
          point.startX = point.x;
          point.startY = point.y;
        }
      }
      baseYaw = worldRef.current?.rotation.y ?? 0;
    };
    const onMove = (event: PointerEvent) => {
      if (rakeActive) return;
      const point = pointers.get(event.pointerId);
      if (!point) return;
      const bounds = rect();
      point.x = event.clientX - bounds.left;
      point.y = event.clientY - bounds.top;
      if (pointers.size >= 2 && pinchStart) {
        const points = [...pointers.values()].slice(0, 2);
        const baseZoom = cameraBaseZoom.current;
        camera.zoom = Math.min(baseZoom * 1.12, Math.max(baseZoom * 0.88, pinchStart.zoom * distance(points) / pinchStart.distance));
        camera.updateProjectionMatrix();
        invalidate();
        if (event.cancelable) event.preventDefault();
        return;
      }

      const dx = point.x - point.startX;
      const dy = point.y - point.startY;
      if (point.mode === 'pending') {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) return;
        if (Math.abs(dy) > Math.abs(dx) * 1.12) point.mode = 'vertical';
        else point.mode = point.startY > bounds.height * 0.48 ? 'ground' : 'rotate';
      }
      if (point.mode === 'vertical') return;
      if (point.mode === 'ground') return;
      if (point.mode === 'rotate' && worldRef.current) {
        worldRef.current.rotation.y = Math.min(0.27, Math.max(-0.27, baseYaw + (dx / Math.max(1, bounds.width)) * 0.5));
        invalidate();
        if (event.cancelable) event.preventDefault();
      }
    };
    const onUp = (event: PointerEvent) => {
      if (!pointers.has(event.pointerId)) return;
      pointers.delete(event.pointerId);
      if (pointers.size < 2) pinchStart = null;
      if (pointers.size === 1) {
        const point = [...pointers.values()][0]!;
        point.startX = point.x;
        point.startY = point.y;
        point.mode = 'pending';
        baseYaw = worldRef.current?.rotation.y ?? 0;
      }
      if (pointers.size === 0) {
        returnYaw();
      }
    };
    const clear = () => {
      pointers.clear();
      pinchStart = null;
      returnYaw();
    };
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', clear);
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', clear);
    };
  }, [animated, camera, gl, invalidate, rakeActive, size.height, size.width]);

  const sky = EVOLYN_GARDEN_SKIES[background];
  return (
    <>
      <fog attach="fog" args={[sky.sky, 13, 28]} />
      <ambientLight intensity={1.15} color="#fff9e9" />
      <hemisphereLight args={['#f8fff2', '#627d4e', 1.15]} />
      <directionalLight position={[-4, 8, 5]} intensity={2.25} color="#fff4d5" />
      <directionalLight position={[4, 4, -4]} intensity={0.62} color="#d1f1dc" />

      <group>
        <DistantHills haze={sky.haze} distant={sky.distant} />
      </group>
      <group ref={worldRef}>
        <VoxelGround seed={seed ?? 'evolyn'} palette={palette} />
        <EvolynVoxelTree
          stage={stage}
          growthDay={growthDay}
          seed={seed}
          reaction={reaction}
          waterProgress={waterProgress}
          animated={animated}
          palette={palette}
          quality={quality}
        />
        <AmbientTreeParticles seed={seed ?? 'evolyn'} height={growth.height} accent={palette.accent} animated={animated} />
        <FloatingLeafVoxels seed={seed ?? 'evolyn'} palette={palette} height={growth.height} animated={animated && growth.day >= 3} />
        <MyPlantBeeActor seed={seed ?? 'evolyn'} treeHeight={growth.height} animated={animated} pollenActive={boostActive} />
        {butterflyAvailable ? (
          <MyPlantButterflyActor
            seed={seed ?? 'evolyn'}
            treeHeight={growth.height}
            animated={animated}
            onScreenPositionChange={onButterflyAnchorChange}
          />
        ) : null}
        {pendingGifts.length > 0 ? <MyPlantGiftActor onScreenPositionChange={onGiftAnchorChange} /> : null}
        <PassiveLeafVoxels
          seed={seed ?? 'evolyn'}
          leaves={pendingLeaves}
          busy={passiveBusy}
          rakeActive={rakeActive}
          palette={palette}
          onCollect={onCollectPassive}
          onRakeFinished={onRakeFinished}
          onRakeCursorChange={onRakeCursorChange}
          onSelectionChange={onRakeSelectionChange}
        />
        {waterProgress > 0 ? <WateringParticles progress={waterProgress} amountMl={waterAmountMl} treeHeight={growth.height} /> : null}
      </group>
      <CaptureBridge onCaptureReady={onCaptureReady} focusY={growth.height * 0.43} frameWidth={size.width} frameHeight={size.height} treeHeight={growth.height} worldRef={worldRef} />
    </>
  );
}

function DistantHills({ haze, distant }: { haze: string; distant: string }) {
  const hills = useMemo(() => [
    { position: [-3.7, 1.25, -4.2] as const, scale: [2.4, 1.2, 0.7] as const, color: haze },
    { position: [3.5, 1.42, -4.6] as const, scale: [2.6, 1.35, 0.72] as const, color: distant },
    { position: [0.1, 0.84, -5.2] as const, scale: [3.2, 0.92, 0.62] as const, color: haze },
  ], [distant, haze]);
  return (
    <group>
      {hills.map((hill, index) => (
        <mesh key={index} position={hill.position} scale={hill.scale}>
          <icosahedronGeometry args={[1, 0]} />
          <meshBasicMaterial color={hill.color} transparent opacity={0.31} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

export function MyPlantWorld({ stage, growthDay, seed, theme = 'default', appearance, quality = 'auto', background = 'day', reaction, waterProgress, waterAmountMl, pendingLeaves = [], pendingGifts = [], passiveBusy = false, giftBusy = false, rakeActive = false, boostActive = false, butterflyAvailable = false, onCollectPassive, onRakeFinished, onRakeCursorChange, onRakeSelectionChange, onCollectButterfly, onCollectGift, animated, cameraOffsetY = 0, cameraResetKey = 0, onCaptureReady, onTreeAnchorChange, onRendererReady }: MyPlantWorldProps) {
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
  const giftOverlayRef = useRef<HTMLButtonElement | null>(null);
  const butterflyData = useLottieAsset(BUTTERFLY_LOTTIE_URL, butterflyAvailable && !reducedMotion);
  const listenersRef = useRef<{ lost: EventListener; restored: EventListener } | null>(null);
  const resolvedQuality = quality === 'auto' ? (compactViewport ? 'low' : 'medium') : quality;
  const stageDescription = `Árvore MyPlant, dia ${Math.max(0, Math.min(30, growthDay ?? 0))} de 30`;
  const primaryGift = pendingGifts[0];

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

  const updateGiftAnchor = useCallback((point: { x: number; y: number } | null) => {
    const overlay = giftOverlayRef.current;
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
      updateGiftAnchor(null);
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
    <div className="myplant-world" data-quality={resolvedQuality} data-renderer={contextLost ? 'fallback' : 'webgl'}>
      <Canvas
        key={rendererAttempt}
        className="myplant-world__canvas"
        orthographic
        camera={{ position: [5.8, 7.2, 9.5], zoom: 1, near: 0.1, far: 80 }}
        dpr={resolvedQuality === 'low' ? [1, 1.15] : [1, 1.45]}
        frameloop={animated && !contextLost ? 'always' : 'demand'}
        gl={{ alpha: true, antialias: resolvedQuality !== 'low', powerPreference: 'low-power', preserveDrawingBuffer: false }}
        onCreated={handleCreated}
        fallback={<RendererUnavailableFallback growthDay={growthDay} stage={stage} appearance={appearance} onRendererReady={onRendererReady} />}
        aria-hidden="true"
      >
        <WorldScene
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
          onButterflyAnchorChange={contextLost ? undefined : updateButterflyAnchor}
          onGiftAnchorChange={contextLost ? undefined : updateGiftAnchor}
          animated={animated && !contextLost}
          cameraOffsetY={cameraOffsetY}
          cameraResetKey={cameraResetKey}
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
          disabled={contextLost || !onCollectButterfly}
          onClick={() => onCollectButterfly?.()}
        >
          {reducedMotion || !butterflyData
            ? <span className="myplant-world__butterfly-fallback">🦋</span>
            : <LottieView data={butterflyData} loop contain />}
        </button>
      ) : null}
      {primaryGift ? (
        <button
          ref={giftOverlayRef}
          type="button"
          className="myplant-world__gift-hit-target"
          style={{ display: 'none' }}
          aria-label={`Abrir ${primaryGift.kind === 'mega' ? 'Mega Gift' : 'presente'}${pendingGifts.length > 1 ? `; ${pendingGifts.length} presentes no jardim` : ''}`}
          disabled={contextLost || giftBusy}
          onClick={(event) => onCollectGift?.(primaryGift.id, event.currentTarget)}
        >
          <span aria-hidden="true" className="myplant-world__gift-hit-target__badge">
            {pendingGifts.length > 1 ? pendingGifts.length : 'Abrir'}
          </span>
        </button>
      ) : null}
      {contextLost ? (
        <div className="myplant-world__recovery" role="status">
          <MyPlantTreeFallback growthDay={growthDay} stage={stage} appearance={appearance} />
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
  growthDay,
  stage,
  appearance,
  onRendererReady,
}: {
  growthDay?: number;
  stage: PlantStage;
  appearance?: PlantAppearance;
  onRendererReady?: () => void;
}) {
  useEffect(() => onRendererReady?.(), [onRendererReady]);
  return <MyPlantTreeFallback growthDay={growthDay} stage={stage} appearance={appearance} />;
}
