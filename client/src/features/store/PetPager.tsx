import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

const ROWS = 3;
/** Largura mínima de cada cartão: no celular ficam 3 por fileira; em telas largas, até 6. */
const CARD_MIN_PX = 140;
const MIN_COLS = 3;
const MAX_COLS = 6;

interface PetPagerProps<T extends { id: string }> {
  items: readonly T[];
  label: string;
  renderItem: (item: T) => ReactNode;
}

/**
 * Grade de pets em páginas de 3 fileiras que deslizam para o lado. A prévia fica parada
 * em cima: escolher um pet nunca obriga a rolar a tela para cima e para baixo.
 */
export function PetPager<T extends { id: string }>({ items, label, renderItem }: PetPagerProps<T>) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(3);
  const [page, setPage] = useState(0);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => {
      const width = entry?.contentRect.width ?? 0;
      setCols(Math.max(MIN_COLS, Math.min(MAX_COLS, Math.floor((width + 8) / (CARD_MIN_PX + 8)))));
    });
    observer.observe(track);
    return () => observer.disconnect();
  }, []);

  const perPage = cols * ROWS;
  const pages: T[][] = [];
  for (let start = 0; start < items.length; start += perPage) pages.push(items.slice(start, start + perPage));

  const pageStep = useCallback(() => {
    const track = trackRef.current;
    const first = track?.firstElementChild as HTMLElement | null;
    if (!track || !first) return 1;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    return first.offsetWidth + gap;
  }, []);

  const onScroll = () => {
    const track = trackRef.current;
    if (!track) return;
    setPage(Math.min(pages.length - 1, Math.round(track.scrollLeft / pageStep())));
  };

  const goTo = (index: number) => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    trackRef.current?.scrollTo({ left: index * pageStep(), behavior: reduce ? 'auto' : 'smooth' });
  };

  return (
    <div className="pet-pager" style={{ '--pet-cols': cols } as CSSProperties}>
      <div ref={trackRef} className={`pet-pager__track${pages.length > 1 ? ' has-more' : ''}`} onScroll={onScroll}>
        {pages.map((group, index) => (
          <ul key={index} className="pet-pager__page" aria-label={`${label}: página ${index + 1} de ${pages.length}`}>
            {group.map((item) => (
              <li key={item.id}>{renderItem(item)}</li>
            ))}
          </ul>
        ))}
      </div>
      {pages.length > 1 ? (
        <div className="pet-pager__nav">
          <span className="pet-pager__hint" aria-hidden>
            Deslize para ver mais
          </span>
          <div className="pet-pager__dots" role="group" aria-label="Páginas de pets">
            {pages.map((_, index) => (
              <button
                key={index}
                type="button"
                aria-label={`Página ${index + 1} de ${pages.length}`}
                aria-current={index === page ? 'true' : undefined}
                className={index === page ? 'is-on' : ''}
                onClick={() => goTo(index)}
              />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
