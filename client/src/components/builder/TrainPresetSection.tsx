import { motion } from 'framer-motion';
import { Play, Swords } from 'lucide-react';
import { CycleProgressStrip } from '@/components/builder/CycleProgressStrip';
import type {
  IWorkoutPresetDocument,
  PlanoDia,
  TreinoBase,
  TreinoSugerido,
} from '@/types';
import { CICLO_LABELS } from '@/types';

/** Dados do plano de corpo inteiro exibidos na sequência semanal. */
interface PlanSectionData {
  dias: PlanoDia[];
  completados: number[];
  selecionadoIndice: number | null;
  sugeridoIndice: number | null;
  onSelectDia: (indice: number) => void;
}

interface Props {
  cicloTreinos: TreinoBase[];
  rodadaDone: Partial<Record<TreinoBase, boolean>>;
  suggestedWorkout: TreinoSugerido | null;
  suggestedPresetId: string | null;
  selectedPresetId: string | 'custom';
  selectedPreset?: IWorkoutPresetDocument;
  plan?: PlanSectionData | null;
  onSelectCiclo: (ciclo: TreinoBase) => void;
  onSelectPreset: (id: string) => void;
}

/** Aba Treinar: progresso do plano, recomendação e treino selecionado. */
export function TrainPresetSection({
  cicloTreinos,
  rodadaDone,
  suggestedWorkout,
  suggestedPresetId,
  selectedPresetId,
  selectedPreset,
  plan,
  onSelectCiclo,
  onSelectPreset,
}: Props) {
  const cycleItems = plan
    ? plan.dias.map((dia) => {
        const done = plan.completados.includes(dia.indice);
        const isSuggested = plan.sugeridoIndice === dia.indice;
        const isActive = plan.selecionadoIndice === dia.indice;
        return {
          id: `dia-${dia.indice}`,
          label: `Dia ${dia.indice + 1}`,
          title: dia.titulo,
          done,
          active: isActive,
          suggested: isSuggested,
          onSelect: () => plan.onSelectDia(dia.indice),
        };
      })
    : cicloTreinos.map((c) => {
        const done = !!rodadaDone[c];
        const isSuggested = suggestedWorkout?.ciclo_id === c;
        const isActive = selectedPreset?.ciclo_id === c;
        return {
          id: `ciclo-${c}`,
          label: `Ciclo ${c}`,
          title: `Ciclo ${c} — ${CICLO_LABELS[c]}`,
          done,
          active: isActive,
          suggested: isSuggested,
          onSelect: () => onSelectCiclo(c),
        };
      });

  return (
    <section id="builder-presets">
      <div className="game-train-head mb-3">
        <span className="game-train-head__icon" aria-hidden>
          <Swords size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <CycleProgressStrip
            items={cycleItems}
            ariaLabel={plan ? 'Treinos do plano' : 'Ciclos de treino'}
          />
        </div>
      </div>

      {suggestedWorkout && suggestedPresetId && selectedPresetId !== suggestedPresetId && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="game-builder-next-banner mb-3"
        >
          <span className="game-builder-next-banner__icon" aria-hidden>
            <Play size={14} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="game-builder-next-banner__label">Recomendado agora</p>
            <p className="game-builder-next-banner__title">
              {suggestedWorkout.ciclo_id
                ? `Ciclo ${suggestedWorkout.ciclo_id} — ${
                    suggestedWorkout.nome.split('—')[1]?.trim() ?? suggestedWorkout.nome
                  }`
                : suggestedWorkout.nome}
            </p>
          </div>
          <button
            type="button"
            className="game-builder-next-banner__action"
            onClick={() => onSelectPreset(suggestedPresetId)}
          >
            Usar
          </button>
        </motion.div>
      )}

    </section>
  );
}
