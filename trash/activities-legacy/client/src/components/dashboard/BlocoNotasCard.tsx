import { useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, NotebookPen, Plus, Trash2, X } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { GameButton } from '@/components/ui/GameButton';
import { showGameToast } from '@/lib/game-toast';
import { usePreferencesPersist } from '@/hooks/usePreferencesPersist';
import { grantLembreteXp } from '@/lib/api/users';
import { captureXpOrigin, emitActivityMetaOrb, emitXpEarned } from '@/lib/xp-orbs';
import { playClick, playSuccess } from '@/lib/sounds';
import { getTodaySaoPaulo } from '@shared/utils/timezone';
import {
  BLOCO_NOTAS_LIMITE_MSG,
  BLOCO_NOTAS_MAX,
  NOTA_TEXTO_MAX,
  ordenarNotas,
  resolveBlocoNotas,
  type NotaItem,
} from '@shared/bloco-notas';

function NotaBurst() {
  const particulas = Array.from({ length: 6 }, (_, i) => i);
  return (
    <span className="nota-burst" aria-hidden>
      {particulas.map((i) => {
        const angulo = (i / particulas.length) * Math.PI * 2;
        return (
          <motion.span
            key={i}
            className="nota-burst__spark"
            initial={{ opacity: 1, scale: 0, x: 0, y: 0 }}
            animate={{
              opacity: 0,
              scale: 1,
              x: Math.cos(angulo) * 20,
              y: Math.sin(angulo) * 20,
            }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
          />
        );
      })}
    </span>
  );
}

export function BlocoNotasCard() {
  const { user, persist, applyServerUser } = usePreferencesPersist();
  const [novoTexto, setNovoTexto] = useState('');
  const [justCompletedId, setJustCompletedId] = useState<string | null>(null);
  const [confirmarLimparTudo, setConfirmarLimparTudo] = useState(false);
  const idPrefix = useId();
  const novoIdSeqRef = useRef(0);

  const minimal = Boolean(useReducedMotion());
  const notas = ordenarNotas(resolveBlocoNotas(user?.preferencias));
  const feitas = notas.filter((n) => n.feita);
  const noLimite = notas.length >= BLOCO_NOTAS_MAX;

  const adicionar = () => {
    const texto = novoTexto.trim().slice(0, NOTA_TEXTO_MAX);
    if (!texto) return;
    if (noLimite) {
      showGameToast(BLOCO_NOTAS_LIMITE_MSG, { variant: 'warn' });
      return;
    }
    playClick();
    novoIdSeqRef.current += 1;
    const item: NotaItem = {
      id: `nota${idPrefix}-${novoIdSeqRef.current}`,
      texto,
      feita: false,
      criada_em: new Date().toISOString(),
    };
    persist({ bloco_notas: [item, ...notas] });
    setNovoTexto('');
  };

  const alternarFeita = (nota: NotaItem, origin?: Element) => {
    const marcarFeita = !nota.feita;
    const originRect = marcarFeita ? captureXpOrigin(origin) : null;
    if (marcarFeita) {
      playSuccess();
      if (!minimal) {
        setJustCompletedId(nota.id);
        window.setTimeout(() => {
          setJustCompletedId((atual) => (atual === nota.id ? null : atual));
        }, 650);
      }
    } else {
      playClick();
    }
    const agora = new Date().toISOString();
    const atualizado = notas.map((n) =>
      n.id === nota.id
        ? {
            ...n,
            feita: marcarFeita,
            ...(marcarFeita ? { concluida_em: agora } : { concluida_em: undefined }),
          }
        : n,
    );
    persist({ bloco_notas: atualizado });

    if (marcarFeita) {
      void grantLembreteXp(nota.id, getTodaySaoPaulo())
        .then((res) => {
          applyServerUser(res.user);
          if (res.xp_ganho > 0) emitXpEarned(res.xp_ganho, originRect);
          if (res.meta_points_gained > 0) {
            emitActivityMetaOrb(res.meta_points_gained, originRect, {
              dayKey: getTodaySaoPaulo(),
              activityPoints: res.activity_points_today,
              target: res.activity_points_target,
            });
          }
        })
        .catch(() => {
          /* XP de lembrete é um bônus discreto */
        });
    }
  };

  const excluir = (id: string) => {
    persist({ bloco_notas: notas.filter((n) => n.id !== id) });
  };

  const limparConcluidas = () => {
    playClick();
    persist({ bloco_notas: notas.filter((n) => !n.feita) }, 'Concluídas removidas.');
  };

  const limparTudo = () => {
    persist({ bloco_notas: [] }, 'Anotações limpas.');
    setConfirmarLimparTudo(false);
  };

  const topAction =
    feitas.length > 0
      ? { label: 'Remover concluídas', onClick: limparConcluidas, danger: false }
      : notas.length > 0
        ? { label: 'Remover tudo', onClick: () => setConfirmarLimparTudo(true), danger: true }
        : null;

  return (
    <div className="bloco-notas">
      {topAction ? (
        <div className="bloco-notas__top-actions">
          <button
            type="button"
            className={`bloco-notas__top-link${topAction.danger ? ' bloco-notas__top-link--danger' : ''}`}
            onClick={topAction.onClick}
          >
            {topAction.danger ? <Trash2 size={12} aria-hidden /> : null}
            {topAction.label}
          </button>
        </div>
      ) : null}

      <div className="bloco-notas__add">
        <input
          value={novoTexto}
          onChange={(e) => setNovoTexto(e.target.value.slice(0, NOTA_TEXTO_MAX))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              adicionar();
            }
          }}
          placeholder="O que você quer anotar?"
          maxLength={NOTA_TEXTO_MAX}
          aria-label="Nova anotação"
          className="bloco-notas__input"
        />
        <button
          type="button"
          className="bloco-notas__add-btn"
          aria-label="Adicionar item"
          disabled={!novoTexto.trim()}
          onClick={adicionar}
        >
          <Plus size={18} aria-hidden />
        </button>
      </div>

      {notas.length === 0 ? (
        <div className="bloco-notas__empty">
          <NotebookPen size={26} aria-hidden />
          <p>
            Sua lista está vazia. Use pra tarefas do dia a dia, lista de compras, ideias — o que
            você quiser.
          </p>
        </div>
      ) : (
        <ul className="bloco-notas__list">
          <AnimatePresence initial={false}>
            {notas.map((nota) => (
              <motion.li
                key={nota.id}
                layout
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className={`bloco-notas__item${nota.feita ? ' bloco-notas__item--feita' : ''}`}
              >
                <button
                  type="button"
                  className="bloco-notas__check"
                  role="checkbox"
                  aria-checked={nota.feita}
                  aria-label={nota.feita ? `Reabrir "${nota.texto}"` : `Concluir "${nota.texto}"`}
                  onClick={(event) => alternarFeita(nota, event.currentTarget)}
                >
                  <CheckCircle2 size={20} aria-hidden />
                  {justCompletedId === nota.id && <NotaBurst />}
                </button>

                <span className="bloco-notas__texto">{nota.texto}</span>

                <button
                  type="button"
                  className="bloco-notas__delete"
                  aria-label={`Excluir "${nota.texto}"`}
                  onClick={() => excluir(nota.id)}
                >
                  <X size={14} aria-hidden />
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      {noLimite && (
        <p className="mt-3 rounded-xl border-2 border-dashed border-amber-400 bg-amber-50 p-2.5 text-center text-[0.68rem] font-bold text-amber-800">
          {BLOCO_NOTAS_LIMITE_MSG}
        </p>
      )}

      <Modal
        open={confirmarLimparTudo}
        onClose={() => setConfirmarLimparTudo(false)}
        labelledBy="bloco-notas-clear-title"
      >
        <h2 id="bloco-notas-clear-title" className="text-base font-extrabold text-stone-800">
          Limpar todas as anotações?
        </h2>
        <p className="mt-2 text-sm font-medium text-stone-600">
          Isso apaga os {notas.length} itens da lista, feitos e pendentes. Não dá pra desfazer.
        </p>
        <div className="mt-4 flex gap-2">
          <GameButton
            variant="secondary"
            className="!w-auto flex-1"
            onClick={() => setConfirmarLimparTudo(false)}
          >
            Cancelar
          </GameButton>
          <GameButton variant="danger" className="!w-auto flex-1" onClick={limparTudo}>
            Limpar tudo
          </GameButton>
        </div>
      </Modal>
    </div>
  );
}
