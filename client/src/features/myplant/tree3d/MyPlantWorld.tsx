import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrthographicCamera, type Group } from 'three';
import { EvolynVoxelTree } from './EvolynVoxelTree';
import { frameMyPlantCamera, stepPlantCameraYawReturn } from './camera-framing';
import { capturePlantWorld } from './capture-plant-world';
import { trackRendererLookupTexture } from './renderer-texture-scope';
import { MyPlantTreeFallback } from './MyPlantTreeFallback';
import { AmbientTreeParticles, FloatingLeafVoxels, WateringParticles } from './TreeParticles';
import { VoxelGround } from './VoxelGround';
import { EVOLYN_GARDEN_SKIES, resolvePlantPalette } from './tree-palette';
import { resolvePlantTreeGrowth } from './tree-growth-model';
import { MyPlantBeeActor, MyPlantButterflyActor, PassiveLeafVoxels } from './WorldActors';
import type { MyPlantWorldProps } from './tree3d.types';

interface CaptureBridgeProps {
  onCaptureReady?: MyPlantWorldProps['onCaptureReady'];
  focusY: number;
  worldRef: { current: Group | null };
}

function CaptureBridge({ onCaptureReady, focusY, worldRef }: CaptureBridgeProps) {
  const { gl, scene, camera } = useThree();
  const invalidate = useThree((state) => state.invalidate);
  const capture = useCallback(async () => {
    const world = worldRef.current;
    const rotation = world?.rotation.y ?? 0;
    if (world) world.rotation.y = 0;
    try {
      return await capturePlantWorld(gl, scene, camera, focusY);
    } finally {
      if (world) world.rotation.y = rotation;
      invalidate();
    }
  }, [camera, focusY, gl, invalidate, scene, worldRef]);

  useEffect(() => {
    onCaptureReady?.(capture);
    return () => onCaptureReady?.(null);
  }, [capture, onCaptureReady]);

  return null;
}

interface SceneProps extends MyPlantWorldProps {
  quality: 'low' | 'medium' | 'high';
}

function WorldScene({ stage, growthDay, seed, theme = 'default', appearance, quality, background, reaction, waterProgress, waterAmountMl, passiveTotal = 0, passiveGolden = 0, passiveBusy = false, boostActive = false, butterflyAvailable = false, onCollectPassive, onActivateBee, onCollectButterfly, animated, onCaptureReady }: SceneProps) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);
  const worldRef = useRef<Group>(null);
  const collectPassiveClaimRef = useRef<(() => void) | null>(null);
  const yawReturnActive = useRef(false);
  const registerPassiveClaim = useCallback((claim: (() => void) | null) => {
    collectPassiveClaimRef.current = claim;
  }, []);
  const palette = useMemo(() => resolvePlantPalette(theme, appearance), [appearance, theme]);
  const growth = useMemo(() => resolvePlantTreeGrowth(growthDay, stage), [growthDay, stage]);

  useLayoutEffect(() => trackRendererLookupTexture(scene), [scene]);

  useLayoutEffect(() => {
    frameMyPlantCamera(camera as OrthographicCamera, size.width, size.height, growth.height);
  }, [camera, growth.height, size.height, size.width]);

  useFrame((_, delta) => {
    if (!yawReturnActive.current || !worldRef.current) return;
    worldRef.current.rotation.y = stepPlantCameraYawReturn(worldRef.current.rotation.y, delta);
    if (worldRef.current.rotation.y === 0) yawReturnActive.current = false;
  });

  useEffect(() => {
    const canvas = gl.domElement;
    const pointers = new Map<number, { x: number; y: number; startX: number; startY: number; mode: 'pending' | 'vertical' | 'ground' | 'rotate' }>();
    let pinchStart: { distance: number; zoom: number } | null = null;
    let baseYaw = 0;
    let collectedForGesture = false;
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
      if (event.target !== canvas || (event.pointerType === 'mouse' && event.button !== 0)) return;
      yawReturnActive.current = false;
      const bounds = rect();
      pointers.set(event.pointerId, {
        x: event.clientX - bounds.left,
        y: event.clientY - bounds.top,
        startX: event.clientX - bounds.left,
        startY: event.clientY - bounds.top,
        mode: 'pending',
      });
      collectedForGesture = false;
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
      const point = pointers.get(event.pointerId);
      if (!point) return;
      const bounds = rect();
      point.x = event.clientX - bounds.left;
      point.y = event.clientY - bounds.top;
      if (pointers.size >= 2 && pinchStart) {
        const points = [...pointers.values()].slice(0, 2);
        const baseZoom = Math.max(1, Math.min(bounds.width / 4.85, bounds.height / 7.45));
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
      if (point.mode === 'ground') {
        if (!collectedForGesture && Math.abs(dx) >= 30 && collectPassiveClaimRef.current) {
          collectedForGesture = true;
          collectPassiveClaimRef.current();
        }
        if (event.cancelable) event.preventDefault();
        return;
      }
      if (point.mode === 'rotate' && worldRef.current) {
        worldRef.current.rotation.y = Math.min(0.27, Math.max(-0.27, baseYaw + (dx / Math.max(1, bounds.width)) * 0.5));
        invalidate();
        if (event.cancelable) event.preventDefault();
      }
    };
    const onUp = (event: PointerEvent) => {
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
        collectedForGesture = false;
        returnYaw();
      }
    };
    const clear = () => {
      pointers.clear();
      pinchStart = null;
      collectedForGesture = false;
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
  }, [animated, camera, gl, invalidate, size.height, size.width]);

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
        <MyPlantBeeActor seed={seed ?? 'evolyn'} treeHeight={growth.height} animated={animated} pollenActive={boostActive} onActivate={onActivateBee} />
        <MyPlantButterflyActor seed={seed ?? 'evolyn'} treeHeight={growth.height} animated={animated} available={butterflyAvailable} accent={palette.accent} onCollect={onCollectButterfly} />
        <PassiveLeafVoxels seed={seed ?? 'evolyn'} total={passiveTotal} golden={passiveGolden} busy={passiveBusy} palette={palette} onCollect={onCollectPassive} onRegisterCollect={registerPassiveClaim} />
        {waterProgress > 0 ? <WateringParticles progress={waterProgress} amountMl={waterAmountMl} treeHeight={growth.height} /> : null}
      </group>
      <CaptureBridge onCaptureReady={onCaptureReady} focusY={growth.height * 0.43} worldRef={worldRef} />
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

export function MyPlantWorld({ stage, growthDay, seed, theme = 'default', appearance, quality = 'auto', background = 'day', reaction, waterProgress, waterAmountMl, passiveTotal = 0, passiveGolden = 0, passiveBusy = false, boostActive = false, butterflyAvailable = false, onCollectPassive, onActivateBee, onCollectButterfly, animated, onCaptureReady }: MyPlantWorldProps) {
  const [contextLost, setContextLost] = useState(false);
  const [rendererAttempt, setRendererAttempt] = useState(0);
  const [compactViewport, setCompactViewport] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 680px)').matches,
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const listenersRef = useRef<{ lost: EventListener; restored: EventListener } | null>(null);
  const resolvedQuality = quality === 'auto' ? (compactViewport ? 'low' : 'medium') : quality;
  const stageDescription = `Árvore MyPlant, dia ${Math.max(0, Math.min(30, growthDay ?? 0))} de 30`;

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
    const lost: EventListener = (event) => {
      event.preventDefault();
      setContextLost(true);
    };
    const restored: EventListener = () => setContextLost(false);
    canvas.addEventListener('webglcontextlost', lost, false);
    canvas.addEventListener('webglcontextrestored', restored, false);
    listenersRef.current = { lost, restored };
  }, []);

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
        fallback={<MyPlantTreeFallback growthDay={growthDay} stage={stage} appearance={appearance} />}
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
          passiveTotal={passiveTotal}
          passiveGolden={passiveGolden}
          passiveBusy={passiveBusy}
          boostActive={boostActive}
          butterflyAvailable={butterflyAvailable}
          onCollectPassive={onCollectPassive}
          onActivateBee={onActivateBee}
          onCollectButterfly={onCollectButterfly}
          animated={animated && !contextLost}
          onCaptureReady={onCaptureReady}
        />
      </Canvas>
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
