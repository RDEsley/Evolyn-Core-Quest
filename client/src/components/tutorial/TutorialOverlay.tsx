import { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight, X, type LucideIcon } from 'lucide-react';
import { Broto, type BrotoMood } from '@/components/ui/Broto';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import type { EvTone } from '@/components/ui/tone';
import { playClick, playCompleteSet } from '@/lib/sounds';
import '@/styles/ev-tutorial.css';

export interface TutorialSlide {
  /** Ícone da área. Sem ícone, o Broto aparece no lugar. */
  icon?: LucideIcon;
  /** Humor do Broto ao lado do ícone (ou sozinho). */
  broto?: BrotoMood;
  tone?: EvTone;
  title: string;
  body: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Slides do passo a passo — cada tela de tutorial passa a sua. */
  slides: readonly TutorialSlide[];
  /** Rótulo do botão final. */
  ctaLabel?: string;
  /** First-time onboarding is mandatory; replays may still be dismissed. */
  dismissible?: boolean;
}

export function TutorialOverlay({
  open,
  onClose,
  slides,
  ctaLabel = 'Entendi!',
  dismissible = true,
}: Props) {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  if (!open) return null;

  const slide = slides[step];
  const Icon = slide.icon;
  const tone = slide.tone ?? 'brand';
  const isLast = step === slides.length - 1;

  const next = () => {
    if (isLast) {
      playCompleteSet();
      onClose();
      return;
    }
    playClick();
    setDirection(1);
    setStep((s) => s + 1);
  };

  const prev = () => {
    if (step === 0) return;
    playClick();
    setDirection(-1);
    setStep((s) => s - 1);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      disableDismiss={!dismissible}
      variant="bare"
      overlayClassName="!z-[100]"
      panelClassName="tutorial1__panel"
      labelledBy={`tutorial-title-${step}`}
      describedBy={`tutorial-body-${step}`}
    >
      <motion.div
        initial={reduceMotion ? false : { scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={reduceMotion ? { duration: 0 } : { type: 'spring', bounce: 0.3, duration: 0.4 }}
        className="ev tutorial1"
        data-tone={tone}
      >
        <div className="tutorial1__hero ev-art ev-art--rays" aria-hidden>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              className="tutorial1__art"
              initial={reduceMotion ? false : { scale: 0.6, rotate: -8 * direction, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { scale: 0.6, opacity: 0 }}
              transition={reduceMotion ? { duration: 0 } : { type: 'spring', bounce: 0.45, duration: 0.45 }}
            >
              {Icon ? (
                <span className="tutorial1__icon">
                  <Icon size={44} strokeWidth={2.2} />
                </span>
              ) : null}
              {slide.broto || !Icon ? (
                <Broto mood={slide.broto ?? 'happy'} size={Icon ? 64 : 104} className={Icon ? 'tutorial1__broto' : undefined} />
              ) : null}
            </motion.div>
          </AnimatePresence>
        </div>

        {dismissible && (
          <button
            type="button"
            onClick={() => { playClick(); onClose(); }}
            aria-label="Fechar tutorial"
            className="tutorial1__close"
          >
            <X size={22} />
          </button>
        )}

        <div className="tutorial1__body">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              initial={reduceMotion ? false : { opacity: 0, x: 24 * direction }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -24 * direction }}
              transition={{ duration: reduceMotion ? 0 : 0.18 }}
            >
              <h3 id={`tutorial-title-${step}`} className="tutorial1__title">
                {slide.title}
              </h3>
              <p id={`tutorial-body-${step}`} className="tutorial1__text">
                {slide.body}
              </p>
            </motion.div>
          </AnimatePresence>

          <div className="tutorial1__dots" aria-hidden>
            {slides.map((_, i) => (
              <span key={i} className={i === step ? 'is-on' : i < step ? 'is-done' : ''} />
            ))}
          </div>

          <div className="tutorial1__nav">
            <button
              type="button"
              disabled={step === 0}
              onClick={prev}
              aria-label="Passo anterior"
              className="tutorial1__arrow"
            >
              <ChevronLeft size={24} />
            </button>
            <span className="tutorial1__count">
              {step + 1}/{slides.length}
            </span>
            {isLast ? (
              <Button tone={tone} onClick={next}>{ctaLabel}</Button>
            ) : (
              <button
                type="button"
                onClick={next}
                aria-label="Próximo passo"
                className="tutorial1__arrow tutorial1__arrow--next"
              >
                <ChevronRight size={24} />
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </Modal>
  );
}
