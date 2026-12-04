import { useEffect, useState } from 'react';

const ready = new Set<string>();

/**
 * Espera uma imagem carregar (ou falhar) antes de mostrar a tela, para ela não "pipocar"
 * depois. Imagens já carregadas nesta sessão voltam prontas na hora. Desiste após `timeoutMs`.
 */
export function useImageReady(url: string | null | undefined, timeoutMs = 4000): boolean {
  const [loaded, setLoaded] = useState<string | null>(null);
  useEffect(() => {
    if (!url || ready.has(url)) return undefined;
    const img = new Image();
    const done = () => {
      ready.add(url);
      setLoaded(url);
    };
    img.onload = done;
    img.onerror = done;
    img.src = url;
    const timer = window.setTimeout(done, timeoutMs);
    return () => {
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
    };
  }, [url, timeoutMs]);
  return !url || ready.has(url) || loaded === url;
}
