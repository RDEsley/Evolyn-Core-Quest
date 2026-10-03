import { Suspense, type ReactNode } from 'react';
import { lazyWithRecovery } from '@/lib/lazy-with-recovery';

const LottieRenderer = lazyWithRecovery('LottieRenderer', () => import('./LottieRenderer'));

export interface LottieViewProps {
  data: unknown | null;
  loop: boolean;
  cover?: boolean;
  contain?: boolean;
  speed?: number;
  onComplete?: () => void;
  fallback?: ReactNode;
}

/** Keep the animation engine out of the shell until an actual animation is shown. */
export function LottieView(props: LottieViewProps) {
  const placeholder = props.fallback ?? <div aria-hidden style={{ width: '100%', height: '100%' }} />;
  if (!props.data) return placeholder;
  return <Suspense fallback={placeholder}><LottieRenderer {...props} /></Suspense>;
}
