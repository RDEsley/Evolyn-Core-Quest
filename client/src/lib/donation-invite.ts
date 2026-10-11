import { Capacitor } from '@capacitor/core';

// Convite de doação. Tudo fica só neste aparelho: quem limpa os dados do app volta a ver o
// convite. O Evolyn continua sem saber se alguém doou.
const VISITS_KEY = 'evolyn:visits';
const VISIT_COUNTED_KEY = 'evolyn:visit-counted';
const INVITE_SEEN_KEY = 'evolyn:donation-invite-seen';
const CARD_HIDDEN_KEY = 'evolyn:donation-card-hidden';

/** O cartão no fim do Início aparece a partir desta visita. */
export const CARD_AFTER_VISITS = 3;
/** A janela abre sozinha a partir desta visita, uma única vez. */
export const INVITE_AFTER_VISITS = 5;
/** Tempo em que os botões da janela ficam travados, para a pessoa ler antes de tocar. */
export const INVITE_LOCK_MS = 2000;

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Sem armazenamento o convite só não é lembrado.
  }
}

/** Lojas nativas restringem pagamento fora do sistema delas: lá o convite não aparece. */
export const donationInviteAllowed = () => !Capacitor.isNativePlatform();

/** Conta uma visita por abertura do app (não por tela) e devolve o total. */
export function countVisit() {
  const visits = Number(read(VISITS_KEY)) || 0;
  try {
    if (sessionStorage.getItem(VISIT_COUNTED_KEY) !== null) return visits;
    sessionStorage.setItem(VISIT_COUNTED_KEY, '1');
  } catch {
    return visits;
  }
  write(VISITS_KEY, String(visits + 1));
  return visits + 1;
}

export const inviteSeen = () => read(INVITE_SEEN_KEY) === '1';
export const markInviteSeen = () => write(INVITE_SEEN_KEY, '1');
export const cardHidden = () => read(CARD_HIDDEN_KEY) === '1';
export const hideCard = () => write(CARD_HIDDEN_KEY, '1');

/** Quem já copiou o código Pix não precisa mais ser convidado. */
export function settleInvite() {
  markInviteSeen();
  hideCard();
}
