import { GameButton } from '@/components/ui/GameButton';
import { Modal } from '@/components/ui/Modal';

interface Props {
  open: boolean;
  onClose: () => void;
  onQuit: () => void;
}

/** Confirmação de desistência do treino — Escape/clique fora equivalem a continuar treinando. */
export function QuitWorkoutModal({ open, onClose, onQuit }: Props) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      panelClassName="!max-w-sm"
      labelledBy="quit-workout-title"
      describedBy="quit-workout-description"
      role="alertdialog"
    >
      <h3 id="quit-workout-title" className="game-modal__title">
        Encerrar este treino?
      </h3>
      <p id="quit-workout-description" className="game-modal__text">
        A sessão em andamento será descartada. Você volta para Treino sem registrar a conclusão.
      </p>
      <div className="mt-5 flex flex-col gap-2">
        <GameButton size="lg" className="w-full" onClick={onClose}>
          Continuar treinando
        </GameButton>
        <GameButton variant="ghost" size="lg" className="w-full !text-red-700" onClick={onQuit}>
          Encerrar treino
        </GameButton>
      </div>
    </Modal>
  );
}
