import { Modal } from '@/components/ui/Modal';

interface Props { open: boolean; onClose: () => void }

export function PrivacyModal({ open, onClose }: Props) {
  return (
    <Modal open={open} onClose={onClose} labelledBy="privacy-title">
      <div className="max-h-[62vh] overflow-y-auto pr-2 text-stone-700">
        <p className="text-xs font-extrabold uppercase tracking-wide text-amber-700">
          Versão de 12/11/2026 · sujeita à revisão jurídica
        </p>
        <h2 id="privacy-title" className="mt-2 text-xl font-extrabold text-stone-900">
          Política de Privacidade
        </h2>
        <div className="mt-4 space-y-4 text-sm leading-relaxed">
          <p>O Evolyn usa os dados necessários para operar sua conta e as funções escolhidas por você. O responsável é o desenvolvedor do Evolyn, pessoa física.</p>
          <section><h3 className="font-bold text-stone-900">Dados tratados</h3><p>Nome, email, perfil, rotina (blocos, horários e o que você concluiu), treinos, progresso, preferências, quem você segue e, quando informados, dados de alimentação, peso, altura e idade.</p></section>
          <section><h3 className="font-bold text-stone-900">Onde ficam</h3><p>Os dados da conta ficam no banco de dados do Evolyn (Supabase) e o app é hospedado na Vercel. Não vendemos dados nem usamos anúncios.</p></section>
          <section><h3 className="font-bold text-stone-900">Amigos</h3><p>Pessoas que você adiciona, e quem busca pelo seu nome ou #tag, veem seu perfil público: nome, #tag, foto, descrição, nível, sequência, conquistas, recordes e tempo de treino. Sua rotina, alimentação e dados do corpo não são mostrados a outras pessoas.</p></section>
          <section><h3 className="font-bold text-stone-900">Recursos opcionais</h3><p>Notificações, Google Agenda e integrações do dispositivo só são usados quando ativados. Tokens de integração ficam no servidor e podem ser revogados ao desconectar.</p></section>
          <section><h3 className="font-bold text-stone-900">Armazenamento local</h3><p>Para funcionar sem internet, o app guarda no aparelho uma cópia dos seus dados e as alterações que ainda não foram enviadas. Essa cópia fica separada por conta e é apagada quando você sai da conta.</p></section>
          <section><h3 className="font-bold text-stone-900">Doações</h3><p>A doação por Pix é feita no aplicativo do seu banco. O Evolyn não coleta dados de pagamento e não registra quem doou; como em qualquer Pix, o recebedor vê no próprio extrato o nome de quem pagou. O app conta, só no seu aparelho, quantas vezes foi aberto, apenas para mostrar o convite de apoio uma única vez.</p></section>
          <section><h3 className="font-bold text-stone-900">Seus direitos</h3><p>Você pode ver e corrigir seus dados no app, ajustar permissões, desconectar integrações e excluir a conta nas Configurações. Para outros pedidos previstos na LGPD, fale com a gente.</p></section>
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
