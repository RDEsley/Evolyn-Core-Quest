import { useReducedMotion } from 'framer-motion';
import { LottieView } from '@/components/ui/LottieView';
import { useLottieAsset } from '@/hooks/useLottieAsset';

/** Personagem acenando: WebP animado, com um quadro parado para quem prefere menos movimento. */
export function WaveArt({ className }: { className?: string }) {
  const still = useReducedMotion();
  return (
    <img
      src={still ? '/assets/donation-wave-still.webp' : '/assets/donation-wave.webp'}
      alt=""
      width={336}
      height={293}
      className={`object-contain ${className ?? ''}`}
    />
  );
}

/** Potinho de doações (Lottie), baixado só quando aparece na tela. */
export function JarArt({ className }: { className?: string }) {
  const still = useReducedMotion();
  const data = useLottieAsset('/assets/donation-jar.json');
  return (
    <div aria-hidden className={className}>
      <LottieView data={data} loop={!still} contain />
    </div>
  );
}
