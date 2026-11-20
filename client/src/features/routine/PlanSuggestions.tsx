import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dumbbell, UtensilsCrossed, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { showGameToast } from '@/lib/game-toast';
import { getNutritionProfile } from '@/lib/api/nutrition';
import { defaultMealReminders } from '@/features/nutrition/nutrition-utils';
import { estimateSessionMinutesForProfile, normalizeTrainingReminder } from '@shared/ab-training-profile';
import type { NutritionProfile } from '@shared/nutrition';
import type { RoutineBlock } from '@shared/routine';
import type { IUserDocument } from '@/types';
import { describeSync, hasPlanBlocks, syncNutritionToRoutine, syncTrainingToRoutine } from './plan-sync';

type Scope = 'training' | 'nutrition';
const DISMISS_KEY = 'evolyn:routine-plan-tip-dismissed';

function readDismissed(userId: string): Scope[] {
  try {
    const stored = JSON.parse(localStorage.getItem(`${DISMISS_KEY}:${userId}`) ?? '[]') as unknown;
    return Array.isArray(stored) ? stored.filter((item): item is Scope => item === 'training' || item === 'nutrition') : [];
  } catch {
    return [];
  }
}

interface Props {
  user: IUserDocument;
  blocks: RoutineBlock[];
}

interface Card {
  scope: Scope;
  title: string;
  text: string;
  action: string;
  /** Devolve a mensagem a mostrar, ou nada quando só navega. */
  onAction: () => Promise<string | void> | string | void;
}

/**
 * Liga a Rotina aos planos: quem ainda não montou o plano é convidado a montar antes
 * (os horários entram sozinhos); quem já tem o plano pode trazê-lo para a Rotina com um toque.
 */
export function PlanSuggestions({ user, blocks }: Props) {
  const navigate = useNavigate();
  const [nutrition, setNutrition] = useState<NutritionProfile | null | undefined>(undefined);
  const [dismissed, setDismissed] = useState<Scope[]>(() => readDismissed(user.id));
  const [busy, setBusy] = useState<Scope | null>(null);

  useEffect(() => {
    let active = true;
    getNutritionProfile()
      .then((profile) => {
        if (active) setNutrition(profile);
      })
      .catch(() => {
        if (active) setNutrition(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const dismiss = (scope: Scope) => {
    const next = [...dismissed, scope];
    setDismissed(next);
    try {
      localStorage.setItem(`${DISMISS_KEY}:${user.id}`, JSON.stringify(next));
    } catch {
      // Sem armazenamento: some só até recarregar.
    }
  };

  const training = user.ab_training_profile_v2;
  const nutritionReady = Boolean(nutrition?.setup_completed_at);
  const cards: Card[] = [];

  if (!dismissed.includes('training') && !hasPlanBlocks(blocks, 'training')) {
    cards.push(
      training
        ? {
            scope: 'training',
            title: 'Seu plano de treino ainda não está na Rotina',
            text: 'Traga os dias e o horário do treino para cá. Se você já criou um bloco “Treino”, ele é aproveitado.',
            action: 'Adicionar treino',
            onAction: async () => {
              const reminder = normalizeTrainingReminder(training.training_reminder);
              return describeSync(
                await syncTrainingToRoutine(user.id, {
                  days: training.training_days,
                  time: reminder.time,
                  reminder: reminder.enabled,
                  minutes: estimateSessionMinutesForProfile(training),
                }),
              );
            },
          }
        : {
            scope: 'training',
            title: 'Monte o plano de treino primeiro',
            text: 'Escolha dias e horário uma vez só: o treino entra na Rotina sozinho, sem repetir horários.',
            action: 'Montar plano de treino',
            onAction: () => navigate('/treino'),
          },
    );
  }
  if (nutrition !== undefined && !dismissed.includes('nutrition') && !hasPlanBlocks(blocks, 'nutrition')) {
    cards.push(
      nutritionReady
        ? {
            scope: 'nutrition',
            title: 'Suas refeições ainda não estão na Rotina',
            text: 'Traga os horários das refeições do seu plano. “Almoço” e “Jantar” que você já criou são aproveitados.',
            action: 'Adicionar refeições',
            onAction: async () =>
              describeSync(
                await syncNutritionToRoutine(user.id, defaultMealReminders(nutrition?.preferences?.meal_reminders)),
              ),
          }
        : {
            scope: 'nutrition',
            title: 'Monte o plano de alimentação primeiro',
            text: 'As refeições entram na Rotina sozinhas, com o horário que você escolher.',
            action: 'Montar plano de alimentação',
            onAction: () => navigate('/alimentacao'),
          },
    );
  }

  if (cards.length === 0) return null;

  return (
    <section className="routine-plan-tips" aria-label="Planos e Rotina">
      {cards.map((card) => (
        <article key={card.scope} className="routine-plan-tip" data-tone={card.scope === 'training' ? 'treino' : 'alimentacao'}>
          <span className="routine-plan-tip__icon" aria-hidden>
            {card.scope === 'training' ? <Dumbbell size={18} /> : <UtensilsCrossed size={18} />}
          </span>
          <div className="routine-plan-tip__body">
            <strong>{card.title}</strong>
            <p>{card.text}</p>
            <Button
              size="sm"
              tone="brand"
              disabled={busy !== null}
              onClick={async () => {
                setBusy(card.scope);
                try {
                  const message = await card.onAction();
                  if (typeof message === 'string') showGameToast(message, { variant: 'success' });
                } catch {
                  showGameToast('Não foi possível atualizar a Rotina agora.', { variant: 'error' });
                } finally {
                  setBusy(null);
                }
              }}
            >
              {card.action}
            </Button>
          </div>
          <button type="button" className="routine-plan-tip__close" aria-label="Dispensar sugestão" onClick={() => dismiss(card.scope)}>
            <X size={16} aria-hidden />
          </button>
        </article>
      ))}
    </section>
  );
}
