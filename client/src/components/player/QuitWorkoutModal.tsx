import { Button } from '@/components/ui/Button';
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
        Sair do treino?
      </h3>
      <p id="quit-workout-description" className="game-modal__text">
        O progresso desta sessão será descartado e o treino não será concluído.
      </p>
      <div className="ev quit-workout__actions">
        <Button block tone="treino" onClick={onClose}>
          Continuar treino
        </Button>
        <Button block variant="soft" className="quit-workout__exit" onClick={onQuit}>
          Sair do treino
        </Button>
      </div>
    </Modal>
  );
}
