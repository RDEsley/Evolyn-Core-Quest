import { motion } from 'framer-motion';
import { Play, Swords, X } from 'lucide-react';
import { MuscleTagGroup } from '@/components/builder/MuscleTag';
import { getPresetPrimaryMuscles } from '@/components/builder/builder-muscles';
import { presetSummary } from '@/components/builder/queue-utils';
import { CycleProgressStrip } from '@/components/builder/CycleProgressStrip';
import { GameButton } from '@/components/ui/GameButton';
import type {
  IExerciseDocument,
  IWorkoutPresetDocument,
  PlanoDia,
  SavedWorkoutPreset,
  TreinoBase,
  TreinoSugerido,
} from '@/types';
import { CICLO_LABELS, PARTE_CORPO_LABELS } from '@/types';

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
  selectedSavedWorkout?: SavedWorkoutPreset;
  selectedPlanWorkout?: TreinoSugerido | null;
  plan?: PlanSectionData | null;
  exerciseMap: Map<string, IExerciseDocument>;
  dismissedCardKey: string | null;
  onSelectCiclo: (ciclo: TreinoBase) => void;
  onSelectPreset: (id: string) => void;
  onSwapWorkout: () => void;
  onDismissCard: (key: string) => void;
}

/** Aba Treinar: progresso do plano, recomendação e treino selecionado. */
export function TrainPresetSection({
  cicloTreinos,
  rodadaDone,
  suggestedWorkout,
  suggestedPresetId,
  selectedPresetId,
  selectedPreset,
  selectedSavedWorkout,
  selectedPlanWorkout,
  plan,
  exerciseMap,
  dismissedCardKey,
  onSelectCiclo,
  onSelectPreset,
  onSwapWorkout,
  onDismissCard,
}: Props) {
  const selectedCardKey = selectedPreset
    ? `ciclo-${selectedPreset.ciclo_id}`
    : selectedPlanWorkout?.plano_dia_indice != null
      ? `dia-${selectedPlanWorkout.plano_dia_indice}`
      : selectedSavedWorkout
        ? `salvo-${selectedSavedWorkout.id}`
        : null;
  const showSelectedCard = selectedCardKey ? dismissedCardKey !== selectedCardKey : false;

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

      {(selectedPreset || selectedSavedWorkout || selectedPlanWorkout) && showSelectedCard && (
        <div className="glass-card game-cycle-card p-4">
          {selectedPreset && (
            <>
              <div className="game-cycle-card__header">
                <span className="game-cycle-card__badge">
                  <Swords size={11} aria-hidden /> Ciclo {selectedPreset.ciclo_id}
                </span>
                <button
                  type="button"
                  className="game-cycle-card__remove"
                  aria-label="Fechar sugestão deste ciclo"
                  title="Fechar sugestão"
                  onClick={() => selectedCardKey && onDismissCard(selectedCardKey)}
                >
                  <X size={14} aria-hidden />
                </button>
              </div>
              <p className="game-cycle-card__title">
                {selectedPreset.nome.split('—')[1]?.trim() ?? selectedPreset.nome}
              </p>
              <MuscleTagGroup
                muscles={getPresetPrimaryMuscles(selectedPreset, exerciseMap)}
                className="mt-2"
              />
              <p className="mt-2 text-xs font-bold text-stone-600">{selectedPreset.descricao}</p>
              <p className="mt-1 text-[0.65rem] font-bold text-stone-500">
                {presetSummary(selectedPreset, exerciseMap)}
              </p>
              <GameButton
                variant="secondary"
                size="sm"
                className="mt-3 w-full"
                onClick={onSwapWorkout}
              >
                Trocar por treino similar
              </GameButton>
            </>
          )}
          {!selectedPreset && selectedPlanWorkout && (
            <>
              <div className="game-cycle-card__header">
                <span className="game-cycle-card__badge">
                  <Swords size={11} aria-hidden />{' '}
                  {selectedPlanWorkout.plano_titulo ?? 'Plano de treino'}
                </span>
              </div>
              <p className="game-cycle-card__title">
                {selectedPlanWorkout.nome.split('—')[1]?.trim() ?? selectedPlanWorkout.nome}
              </p>
              {plan && plan.selecionadoIndice != null && (
                <p className="mt-2 text-xs font-bold text-stone-600">
                  {plan.dias
                    .find((d) => d.indice === plan.selecionadoIndice)
                    ?.grupos.map((g) => PARTE_CORPO_LABELS[g])
                    .join(' · ')}
                </p>
              )}
              <p className="mt-1 text-[0.65rem] font-bold text-stone-500">
                {selectedPlanWorkout.descricao} · {selectedPlanWorkout.total_exercicios} exercícios
              </p>
              <div className="game-exercise-actions mt-3">
                <GameButton
                  variant="secondary"
                  size="sm"
                  className="game-exercise-actions__swap"
                  onClick={onSwapWorkout}
                >
                  Sortear outra variação
                </GameButton>
              </div>
            </>
          )}
          {selectedSavedWorkout && (
            <>
              <div className="game-cycle-card__header">
                <span className="game-cycle-card__badge game-cycle-card__badge--saved">
                  Treino salvo
                </span>
              </div>
              <p className="game-cycle-card__title">{selectedSavedWorkout.nome}</p>
              <p className="mt-2 text-xs font-bold text-stone-600">
                {selectedSavedWorkout.queue.length} exercícios personalizados.
              </p>
            </>
          )}
        </div>
      )}
    </section>
  );
}
