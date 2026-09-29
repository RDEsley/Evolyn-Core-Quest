import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  CalendarCheck2,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Dumbbell,
  Gift,
  Moon,
  NotebookPen,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import type { DayGuideEntry, DaySnapshot } from '@/lib/api/day';

const KIND_ICON: Record<DayGuideEntry['kind'], LucideIcon> = {
  workout: Dumbbell,
  activity: ClipboardList,
  routine: CalendarCheck2,
  quest: Sparkles,
  review: NotebookPen,
  rest: Moon,
};

function GuideCard({
  item,
  layer,
}: {
  item: DayGuideEntry;
  layer: 'primary' | 'secondary';
}) {
  const Icon = KIND_ICON[item.kind] ?? ClipboardList;
  return (
    <Link
      to={item.href}
      className={`next-up-card next-up-card--${item.kind} next-up-card--${layer}`}
      tabIndex={layer === 'secondary' ? -1 : undefined}
      aria-hidden={layer === 'secondary' ? true : undefined}
    >
      <span className="next-up-card__icon" aria-hidden>
        <Icon size={18} />
      </span>
      <div className="next-up-card__body">
        {item.eyebrow ? <small className="next-up-card__eyebrow">{item.eyebrow}</small> : null}
        <strong className="next-up-card__title">{item.title}</strong>
        {item.subtitle ? <span className="next-up-card__subtitle">{item.subtitle}</span> : null}
      </div>
      {layer === 'primary' && item.cta ? (
        <span className="next-up-card__cta">
          {item.cta}
          <ChevronRight size={14} aria-hidden />
        </span>
      ) : (
        <ChevronRight size={16} className="next-up-card__chevron" aria-hidden />
      )}
    </Link>
  );
}

function GiftReadyCard({ layer }: { layer: 'primary' | 'secondary' }) {
  return (
    <Link
      to="/atividades?focus=presente-diario"
      className={`next-up-card next-up-card--gift next-up-gift next-up-card--${layer}`}
      tabIndex={layer === 'secondary' ? -1 : undefined}
      aria-hidden={layer === 'secondary' ? true : undefined}
    >
      <span className="next-up-card__icon" aria-hidden>
        <Gift size={18} />
      </span>
      <div className="next-up-card__body">
        <small className="next-up-card__eyebrow">Presente diário</small>
        <strong className="next-up-card__title">Seu presente do dia está pronto</strong>
        <span className="next-up-card__subtitle">Meta de atividades completa</span>
      </div>
      <span className="next-up-card__cta">
        Ir até o presente
        <ChevronRight size={14} aria-hidden />
      </span>
    </Link>
  );
}

export function NextUp({
  items,
  giftReady = false,
  ready = true,
  unavailable = false,
  onRetry,
}: {
  items: DaySnapshot['next_up'];
  giftReady?: boolean;
  ready?: boolean;
  unavailable?: boolean;
  onRetry?: () => void;
}) {
  const reduceMotion = Boolean(useReducedMotion());

  if (!ready) {
    return (
      <section className="next-up" aria-label="A seguir" aria-busy="true">
        <h3 className="game-section-title">A seguir</h3>
        <div className="next-up-loading" aria-hidden="true">
          <span />
          <span />
        </div>
      </section>
    );
  }

  if (unavailable) {
    return (
      <section className="next-up" aria-label="A seguir">
        <h3 className="game-section-title">A seguir</h3>
        <div className="next-up-empty" role="status">
          <ClipboardList size={22} aria-hidden />
          <div>
            <strong>Resumo indisponível</strong>
            <p>Não foi possível atualizar o que merece atenção hoje.</p>
            {onRetry && <button type="button" onClick={onRetry}>Tentar novamente</button>}
          </div>
        </div>
      </section>
    );
  }

  const queue: Array<{ key: string; node: 'gift' | DayGuideEntry }> = [];
  if (giftReady) queue.push({ key: 'gift-ready', node: 'gift' });
  for (const item of items.slice(0, giftReady ? 1 : 2)) {
    queue.push({ key: `${item.kind}:${item.href}:${item.title}`, node: item });
  }

  const primary = queue[0] ?? null;
  const secondary = queue[1] ?? null;

  if (!primary) {
    return (
      <section className="next-up next-up--empty" aria-label="A seguir">
        <h3 className="game-section-title">A seguir</h3>
        <div className="next-up-empty">
          <CheckCircle2 size={22} aria-hidden />
          <div>
            <strong>Nada pendente</strong>
            <p>O dia está em ordem.</p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="next-up" aria-label="A seguir">
      <h3 className="game-section-title">A seguir</h3>
      <div className={`next-up-stack${secondary ? ' has-secondary' : ''}`}>
        <AnimatePresence mode="popLayout" initial={false}>
          {secondary ? (
            <motion.div
              key={`sec-${secondary.key}`}
              className="next-up-stack__layer next-up-stack__layer--secondary"
              initial={reduceMotion ? false : { opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 0.72, y: 0, scale: 0.96 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -8, scale: 0.94 }}
              transition={{ duration: reduceMotion ? 0 : 0.28 }}
              aria-hidden
            >
              {secondary.node === 'gift' ? (
                <GiftReadyCard layer="secondary" />
              ) : (
                <GuideCard item={secondary.node} layer="secondary" />
              )}
            </motion.div>
          ) : null}
          <motion.div
            key={`pri-${primary.key}`}
            className="next-up-stack__layer next-up-stack__layer--primary"
            layout={!reduceMotion}
            initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -16, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
          >
            {primary.node === 'gift' ? (
              <GiftReadyCard layer="primary" />
            ) : (
              <GuideCard item={primary.node} layer="primary" />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
