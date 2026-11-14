import { useEffect, useRef, useState } from 'react';
import { Pause, Play, X } from 'lucide-react';
import { Broto } from '@/components/ui/Broto';
import { Button } from '@/components/ui/Button';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { keepScreenAwake } from '@/lib/platform/screen-awake';
import { playSuccess } from '@/lib/sounds';
import type { RoutineBlock } from '@shared/routine';
import { BlockIcon } from './BlockIcon';

function format(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

/** Modo foco: tela cheia com cronômetro da duração do bloco. Ao terminar, conclui o bloco. */
export function FocusMode({ block, onClose, onDone }: { block: RoutineBlock; onClose: () => void; onDone: () => void }) {
  const total = block.duration_min * 60;
  const [left, setLeft] = useState(total);
  const [running, setRunning] = useState(true);
  const endsAt = useRef(0);
  const finished = useRef(false);

  useEffect(() => keepScreenAwake(), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!running) return undefined;
    endsAt.current = Date.now() + left * 1000;
    const timer = window.setInterval(() => {
      const next = (endsAt.current - Date.now()) / 1000;
      setLeft(Math.max(0, next));
      if (next <= 0 && !finished.current) {
        finished.current = true;
        playSuccess();
        onDone();
      }
    }, 250);
    return () => window.clearInterval(timer);
    // `left` só entra ao (re)começar; o intervalo usa o horário final.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, onDone]);

  const done = left <= 0;
  return (
    <div className="ev ev-bg focus-mode" role="dialog" aria-modal="true" aria-label={`Foco: ${block.title}`} data-tone={block.tone}>
      <button type="button" className="ev-topbar__icon-btn focus-mode__close" aria-label="Sair do foco" onClick={onClose}>
        <X size={20} aria-hidden />
      </button>
      <p className="ev-eyebrow">Modo foco</p>
      <h2 className="ev-title-xl focus-mode__title">
        <BlockIcon icon={block.icon} size={26} /> {block.title}
      </h2>
      <ProgressRing value={total ? 1 - left / total : 1} size={240} stroke={14} tone={block.tone} label={`Faltam ${format(left)}`}>
        {done ? <Broto mood="party" size={110} /> : <span className="ev-num focus-mode__time">{format(left)}</span>}
      </ProgressRing>
      <p className="ev-text-2">{done ? 'Bloco concluído!' : running ? 'Celular de lado, foco no que importa.' : 'Pausado'}</p>
      {done ? (
        <Button size="lg" tone="brand" onClick={onClose}>Fechar</Button>
      ) : (
        <div className="focus-mode__actions">
          <Button size="lg" variant="soft" onClick={() => setRunning((value) => !value)}>
            {running ? <><Pause size={20} aria-hidden /> Pausar</> : <><Play size={20} aria-hidden /> Continuar</>}
          </Button>
          <Button size="lg" tone="brand" onClick={() => { finished.current = true; onDone(); onClose(); }}>
            Já terminei
          </Button>
        </div>
      )}
    </div>
  );
}
