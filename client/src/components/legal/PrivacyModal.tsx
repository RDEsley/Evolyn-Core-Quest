import { Modal } from '@/components/ui/Modal';

interface Props { open: boolean; onClose: () => void }

export function PrivacyModal({ open, onClose }: Props) {
  return (
    <Modal open={open} onClose={onClose} labelledBy="privacy-title">
      <div className="max-h-[62vh] overflow-y-auto pr-2 text-stone-700">
        <p className="text-xs font-extrabold uppercase tracking-wide text-amber-700">
          Rascunho para beta · sujeito à revisão jurídica
        </p>
        <h2 id="privacy-title" className="mt-2 text-xl font-extrabold text-stone-900">
          Política de Privacidade
        </h2>
        <div className="mt-4 space-y-4 text-sm leading-relaxed">
          <p>O Evolyn usa os dados necessários para operar sua conta e as funções escolhidas por você.</p>
          <section><h3 className="font-bold text-stone-900">Dados tratados</h3><p>Nome, email, perfil, atividades, treinos, progresso, preferências e, quando informados, dados de alimentação, peso, altura e idade.</p></section>
          <section><h3 className="font-bold text-stone-900">Recursos opcionais</h3><p>Notificações, Google Agenda e integrações do dispositivo só são usados quando ativados. Tokens de integração ficam no servidor e podem ser revogados ao desconectar.</p></section>
          <section><h3 className="font-bold text-stone-900">Armazenamento local</h3><p>O aplicativo guarda sessão e estados temporários no dispositivo. Dados pessoais locais são vinculados à conta ou limpos na troca de sessão quando aplicável.</p></section>
          <section><h3 className="font-bold text-stone-900">Doações</h3><p>A doação por Pix é feita no aplicativo do seu banco. O Evolyn não coleta dados de pagamento e não registra quem doou; como em qualquer Pix, o recebedor vê no próprio extrato o nome de quem pagou. O app conta, só no seu aparelho, quantas vezes foi aberto, apenas para mostrar o convite de apoio uma única vez.</p></section>
          <section><h3 className="font-bold text-stone-900">Controle</h3><p>Você pode ajustar permissões, desconectar integrações e solicitar a exclusão da conta nas Configurações.</p></section>
          <section><h3 className="font-bold text-stone-900">Contato</h3><p>Para dúvidas de privacidade: fateeightcontato@gmail.com.</p></section>
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="mt-4 w-full rounded-xl border border-stone-300 py-3 font-bold text-stone-700 hover:bg-stone-50"
      >
        Fechar
      </button>
    </Modal>
  );
}
