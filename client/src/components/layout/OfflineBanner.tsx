import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import { getNetworkState, subscribeNetworkState } from '@/offline/network-status';

const BACK_ONLINE_MS = 2500;
const SCROLL_THRESHOLD_PX = 8;

/** true enquanto a página rola para baixo; volta a false ao rolar para cima ou no topo. */
function useScrollingDown(): boolean {
  const [down, setDown] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    lastY.current = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y <= SCROLL_THRESHOLD_PX) setDown(false);
      else if (Math.abs(y - lastY.current) > SCROLL_THRESHOLD_PX) setDown(y > lastY.current);
      lastY.current = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return down;
}

/**
 * Faixa fina sob a barra superior. Sem internet: avisa que o app mostra dados salvos.
 * Some ao rolar para baixo e volta ao rolar para cima. Ao reconectar, confirma e some.
 */
export function OfflineBanner() {
  const network = useSyncExternalStore(subscribeNetworkState, getNetworkState, () => 'online' as const);
  const scrollingDown = useScrollingDown();
  const [justReconnected, setJustReconnected] = useState(false);
  const wasOffline = useRef(network === 'offline');

  useEffect(() => {
    if (network === 'offline') {
      wasOffline.current = true;
      setJustReconnected(false);
      return undefined;
    }
    if (!wasOffline.current) return undefined;
    wasOffline.current = false;
    setJustReconnected(true);
    const timer = window.setTimeout(() => setJustReconnected(false), BACK_ONLINE_MS);
    return () => window.clearTimeout(timer);
  }, [network]);

  if (network === 'online' && !justReconnected) return null;

  const offline = network === 'offline';
  return (
    <div
      className={`ev-offline${offline ? '' : ' ev-offline--done'}${offline && scrollingDown ? ' is-hidden' : ''}`}
      role="status"
      aria-live="polite"
    >
      {offline ? (
        <>
          <WifiOff size={14} strokeWidth={2.8} aria-hidden /> Sem internet · mostrando o que está salvo
        </>
      ) : (
        <>
          <Wifi size={14} strokeWidth={2.8} aria-hidden /> Conexão de volta
        </>
      )}
    </div>
  );
}
