import { useEffect, useState } from 'react';
import { ArrowLeft, HeartHandshake, X } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import {
  CARD_AFTER_VISITS,
  INVITE_AFTER_VISITS,
  INVITE_LOCK_MS,
  cardHidden,
  countVisit,
  donationInviteAllowed,
  hideCard,
  inviteSeen,
  markInviteSeen,
} from '@/lib/donation-invite';
import { HeartArt, WaveArt } from './DonationArt';
import { SupportModal } from './SupportModal';

type Step = 'ask' | 'thanks';

const PRIMARY =
  'flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 font-bold text-white transition hover:bg-emerald-700 disabled:cursor-default disabled:opacity-50';
const SECONDARY =
  'flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-stone-300 font-bold text-stone-700 transition hover:bg-stone-50 disabled:cursor-default disabled:opacity-50';

/**
 * Convite de doação: um cartão no fim do Início e uma janela que abre sozinha uma única vez,
 * depois de algumas visitas. Dispensar o cartão abre a janela mais uma vez e o esconde.
 * Doar nunca dá XP, Folhas nem itens — o convite só leva à janela de apoio.
 */
export function DonationInvite({ showCard }: { showCard: boolean }) {
  const [card, setCard] = useState(false);
  const [step, setStep] = useState<Step | null>(null);
  const [unlocked, setUnlocked] = useState<Step | null>(null);
  const [support, setSupport] = useState(false);

  useEffect(() => {
    if (!donationInviteAllowed()) return;
    const visits = countVisit();
    const timer = window.setTimeout(() => {
      setCard(visits >= CARD_AFTER_VISITS && !cardHidden());
      if (visits < INVITE_AFTER_VISITS || inviteSeen()) return;
      // Tutorial, presente diário ou celebração na tela: o convite fica para a próxima visita.
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      markInviteSeen();
      setStep('ask');
    }, 4000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!step) return;
    const timer = window.setTimeout(() => setUnlocked(step), INVITE_LOCK_MS);
    return () => {
      window.clearTimeout(timer);
      setUnlocked(null);
    };
  }, [step]);

  const locked = unlocked !== step;

  const dismissCard = () => {
    hideCard();
    markInviteSeen();
    setCard(false);
    setStep('ask');
  };

  const openSupport = () => {
    setStep(null);
    setSupport(true);
  };

  return (
    <>
      {card && showCard && (
        <aside
          aria-label="Apoiar o Evolyn"
          className="mt-6 flex items-center gap-3 rounded-2xl border border-stone-200 bg-white/90 p-3 pl-4 text-stone-700"
        >
          <HeartHandshake size={22} className="shrink-0 text-emerald-700" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-extrabold text-stone-900">O Evolyn te ajuda?</p>
            <button
              type="button"
              onClick={() => setSupport(true)}
              className="min-h-8 cursor-pointer text-sm font-bold text-emerald-700 hover:underline"
            >
              Ajudar com uma doação
            </button>
          </div>
          <button
            type="button"
            aria-label="Dispensar o convite de apoio"
            onClick={dismissCard}
            className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl text-stone-500 hover:bg-stone-100"
          >
            <X size={18} />
          </button>
        </aside>
      )}

      <Modal
        open={step !== null}
        onClose={() => undefined}
        disableDismiss
        autoFocus={false}
        labelledBy="donation-invite-title"
      >
        {step === 'thanks' ? (
          <div className="text-center text-stone-700">
            <HeartArt className="mx-auto size-36" />
            <h2 id="donation-invite-title" className="mt-2 text-xl font-extrabold text-stone-900">
              Tudo bem, obrigado mesmo assim!
            </h2>
            <p className="mt-2 text-sm leading-relaxed">
              Fique à vontade para usar o Evolyn de graça, sempre que quiser. Saber que ele ajuda a
              sua evolução já faz valer a pena.
            </p>
            <p className="mt-2 text-sm leading-relaxed">
              Se um dia quiser apoiar, é só abrir <strong>Opções → Apoiar o Evolyn</strong>.
            </p>
            <div className="mt-5 grid gap-2">
              <button type="button" disabled={locked} onClick={() => setStep(null)} className={PRIMARY}>
                Tudo bem
              </button>
              <button type="button" onClick={() => setStep('ask')} className={SECONDARY}>
                <ArrowLeft size={16} /> Voltar
              </button>
            </div>
          </div>
        ) : (
          <div className="text-center text-stone-700">
            <WaveArt className="mx-auto h-36 w-[10.3rem]" />
            <h2 id="donation-invite-title" className="mt-2 text-xl font-extrabold text-stone-900">
              Que bom ter você por aqui!
            </h2>
            <p className="mt-2 text-sm leading-relaxed">
              Você já abriu o Evolyn algumas vezes, então ele deve estar sendo útil. Fico feliz de
              verdade.
            </p>
            <p className="mt-2 text-sm leading-relaxed">
              Ele é gratuito e vai continuar assim. Mantê-lo no ar e evoluindo dá trabalho e tem
              seus custos. Se quiser ajudar, qualquer valor conta: <strong>R$ 1 já ajuda</strong>.
              Doar não dá XP, Folhas nem itens.
            </p>
            <div className="mt-5 grid gap-2">
              <button type="button" disabled={locked} onClick={openSupport} className={PRIMARY}>
                Quero ajudar
              </button>
              <button type="button" disabled={locked} onClick={() => setStep('thanks')} className={SECONDARY}>
                Agora não
              </button>
            </div>
          </div>
        )}
      </Modal>

      <SupportModal open={support} onClose={() => setSupport(false)} />
    </>
  );
}
