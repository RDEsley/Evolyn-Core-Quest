import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrthographicCamera } from 'three';
import { EvolynVoxelTree } from './EvolynVoxelTree';
import { frameMyPlantCamera } from './camera-framing';
import { capturePlantWorld } from './capture-plant-world';
import { MyPlantTreeFallback } from './MyPlantTreeFallback';
import { AmbientTreeParticles, FloatingLeafVoxels, WateringParticles } from './TreeParticles';
import { VoxelGround } from './VoxelGround';
import { EVOLYN_GARDEN_SKIES, EVOLYN_TREE_PALETTES } from './tree-palette';
import { resolvePlantTreeGrowth } from './tree-growth-model';
import type { MyPlantWorldProps } from './tree3d.types';

interface CaptureBridgeProps {
  onCaptureReady?: MyPlantWorldProps['onCaptureReady'];
  focusY: number;
}

function CaptureBridge({ onCaptureReady, focusY }: CaptureBridgeProps) {
  const { gl, scene, camera } = useThree();
  const capture = useCallback(() => capturePlantWorld(gl, scene, camera, focusY), [camera, focusY, gl, scene]);

  useEffect(() => {
    onCaptureReady?.(capture);
    return () => onCaptureReady?.(null);
  }, [capture, onCaptureReady]);

  return null;
}

interface SceneProps extends MyPlantWorldProps {
  quality: 'low' | 'medium' | 'high';
}

function WorldScene({ stage, growthDay, seed, theme = 'default', quality, background, reaction, waterProgress, waterAmountMl, animated, onCaptureReady }: SceneProps) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const palette = EVOLYN_TREE_PALETTES[theme];
  const growth = useMemo(() => resolvePlantTreeGrowth(growthDay, stage), [growthDay, stage]);

  useLayoutEffect(() => {
    frameMyPlantCamera(camera as OrthographicCamera, size.width, size.height, growth.height);
  }, [camera, growth.height, size.height, size.width]);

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
        {waterProgress > 0 ? <WateringParticles progress={waterProgress} amountMl={waterAmountMl} treeHeight={growth.height} /> : null}
      </group>
      <CaptureBridge onCaptureReady={onCaptureReady} focusY={growth.height * 0.43} />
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

export function MyPlantWorld({ stage, growthDay, seed, theme = 'default', quality = 'auto', background = 'day', reaction, waterProgress, waterAmountMl, animated, onCaptureReady }: MyPlantWorldProps) {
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
        fallback={<MyPlantTreeFallback growthDay={growthDay} stage={stage} />}
        aria-hidden="true"
      >
        <WorldScene
          stage={stage}
          growthDay={growthDay}
          seed={seed}
          theme={theme}
          quality={resolvedQuality}
          background={background}
          reaction={reaction}
          waterProgress={waterProgress}
          waterAmountMl={waterAmountMl}
          animated={animated && !contextLost}
          onCaptureReady={onCaptureReady}
        />
      </Canvas>
      {contextLost ? (
        <div className="myplant-world__recovery" role="status">
          <MyPlantTreeFallback growthDay={growthDay} stage={stage} />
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
