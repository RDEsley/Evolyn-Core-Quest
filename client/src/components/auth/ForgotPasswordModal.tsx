import { Modal } from '@/components/ui/Modal';
import { GameAlertBanner } from '@/components/ui/GameToast';

interface Props {
  open: boolean;
  onClose: () => void;
  initialEmail?: string;
}

const SUPPORT_EMAIL = 'fateeightcontato@gmail.com';

export function ForgotPasswordModal({ open, onClose, initialEmail = '' }: Props) {
  if (!open) return null;
  const subject = encodeURIComponent('Recuperação de acesso ao Evolyn');
  const body = encodeURIComponent(
    `Olá! Preciso recuperar o acesso${initialEmail ? ` da conta ${initialEmail}` : ' à minha conta'}.`,
  );

  return (
    <Modal open onClose={onClose} labelledBy="forgot-title" autoFocus={false}>
      <h2 id="forgot-title" className="game-modal__title">Recuperar acesso</h2>
      <GameAlertBanner
        variant="info"
        title="Recurso em preparação"
        message="O envio automático de email ainda não está disponível nesta beta. Nossa equipe pode ajudar sem expor se uma conta existe."
      />
      <a
        className="game-btn game-btn--primary"
        href={`mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`}
      >
        Falar com o suporte
      </a>
      <p className="game-modal__text">{SUPPORT_EMAIL}</p>
      <button type="button" onClick={onClose} className="game-text-link game-modal__close">
        Voltar
      </button>
    </Modal>
  );
}
