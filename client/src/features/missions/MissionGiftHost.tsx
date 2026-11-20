import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MISSION_GIFT_LABEL, type MissionGiftTier } from '@shared/economy/mission-gift';
import { LOOT_RARITY_LABEL } from '@shared/economy/loot-box';
import { PET_BY_ID, resolvePetId } from '@shared/pets';
import { Broto } from '@/components/ui/Broto';
import { CountUp } from '@/components/ui/CountUp';
import { GameLeafIcon } from '@/components/ui/CurrencyIcon';
import { UserAvatar } from '@/components/profile/UserAvatar';
import { useAuth } from '@/hooks/useAuth';
import { claimMissionGift } from '@/lib/api/rewards';
import { getErrorMessage } from '@/lib/api-errors';
import { COSMETIC_BY_ID } from '@/lib/cosmetics-meta';
import { showGameToast } from '@/lib/game-toast';
import { emitLeafFlight } from '@/lib/leaf-flight';
import {
  MISSION_GIFT_OPEN_EVENT,
  QUESTS_CHANGED_EVENT,
  markMissionGiftCollected,
  missionGiftItems,
  type MissionGiftItem,
  type MissionGiftRequest,
} from '@/lib/mission-gift-ui';
import { playHarvestReveal, playUnlock } from '@/lib/sounds';
import { successHaptic } from '@/lib/platform/native-runtime';
import type { IUserDocument } from '@/types';
import { GiftBox } from './GiftBox';
import '@/styles/mission-gift.css';

type Phase = 'ready' | 'opening' | 'reveal' | 'summary';

/** Depois de quanto tempo parado aparece o "Toque para abrir". */
const HINT_DELAY_MS = 2000;
/** O presente chacoalha pelo menos este tempo antes de abrir (mesmo com resposta rápida). */
const MIN_SHAKE_MS = 750;

function reduceMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function ItemView({ item, user }: { item: MissionGiftItem; user: IUserDocument | null }) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (item.kind !== 'leaves') return undefined;
    const id = window.setTimeout(() => setValue(item.amount), 80);
    return () => window.clearTimeout(id);
  }, [item]);

  if (item.kind === 'leaves') {
    return (
      <div className="mgift-item mgift-item--leaves">
        <GameLeafIcon size={88} animated />
        <strong className="mgift-item__amount">
          +<CountUp value={value} duration={700} />
        </strong>
        <span className="mgift-item__label">Folhas</span>
      </div>
    );
  }
  if (item.kind === 'pet') {
    const petId = resolvePetId(item.cosmeticId.replace(/^pet_/, ''));
    return (
      <div className="mgift-item mgift-item--pet" data-rarity="secreto">
        <Broto pet={petId} mood="party" size={120} className="broto--hop" idle={false} />
        <span className="mgift-item__rarity">Pet secreto</span>
        <strong className="mgift-item__name">{PET_BY_ID[petId].nome}</strong>
      </div>
    );
  }
  return (
    <div className="mgift-item mgift-item--border" data-rarity={item.rarity}>
      <UserAvatar nome={user?.nome ?? 'Você'} avatarUrl={user?.avatar_url} borderLoja={item.cosmeticId} size="lg" />
      <span className="mgift-item__rarity">{LOOT_RARITY_LABEL[item.rarity]}</span>
      <strong className="mgift-item__name">Borda {COSMETIC_BY_ID[item.cosmeticId]?.nome ?? ''}</strong>
    </div>
  );
}

function itemLabel(item: MissionGiftItem): string {
  if (item.kind === 'leaves') return `${item.amount} Folhas`;
  if (item.kind === 'pet') return `Pet ${PET_BY_ID[resolvePetId(item.cosmeticId.replace(/^pet_/, ''))].nome}`;
  return `Borda ${COSMETIC_BY_ID[item.cosmeticId]?.nome ?? ''}`;
}

/**
 * Tela do presente de missão: o presente pula até a pessoa tocar; abre, mostra as
 * Folhas juntas e depois cada recompensa diferente, com um contador das que faltam.
 */
export function MissionGiftHost() {
  const { user, applyUser } = useAuth();
  const [request, setRequest] = useState<MissionGiftRequest | null>(null);
  const [phase, setPhase] = useState<Phase>('ready');
  const [items, setItems] = useState<MissionGiftItem[]>([]);
  const [index, setIndex] = useState(0);
  const [hint, setHint] = useState(false);
  const claimedUser = useRef<IUserDocument | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<MissionGiftRequest>).detail;
      if (!detail || busy.current) return;
      claimedUser.current = null;
      setItems([]);
      setIndex(0);
      setHint(false);
      setPhase('ready');
      setRequest(detail);
    };
    window.addEventListener(MISSION_GIFT_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(MISSION_GIFT_OPEN_EVENT, onOpen);
  }, []);

  // "Toque para abrir" só aparece se a pessoa demorar.
  useEffect(() => {
    if (!request || phase !== 'ready') return undefined;
    const id = window.setTimeout(() => setHint(true), HINT_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [request, phase]);

  const close = useCallback(() => {
    const total = items.reduce((sum, item) => sum + (item.kind === 'leaves' ? item.amount : 0), 0);
    if (claimedUser.current) {
      applyUser(claimedUser.current);
      if (total > 0) emitLeafFlight(total, 'leaf');
      window.dispatchEvent(new Event(QUESTS_CHANGED_EVENT));
    }
    busy.current = false;
    setRequest(null);
  }, [applyUser, items]);

  const open = useCallback(async () => {
    if (!request || phase !== 'ready' || busy.current) return;
    busy.current = true;
    setPhase('opening');
    setHint(false);
    const started = Date.now();
    try {
      const rewards = request.questId && !request.preview
        ? await claimMissionGift(request.questId).then((result) => {
            claimedUser.current = result.user;
            markMissionGiftCollected(request.questId!);
            return result.rewards;
          })
        : (request.preview ?? []);
      const wait = reduceMotion() ? 0 : Math.max(0, MIN_SHAKE_MS - (Date.now() - started));
      window.setTimeout(() => {
        const list = missionGiftItems(rewards);
        setItems(list);
        setIndex(0);
        setPhase('reveal');
        void successHaptic();
        if (list[0]?.kind === 'leaves') playHarvestReveal('leaves');
        else playUnlock();
      }, wait);
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível abrir o presente.'), { variant: 'error' });
      busy.current = false;
      setRequest(null);
    }
  }, [phase, request]);

  const next = useCallback(() => {
    if (phase !== 'reveal') return;
    if (index + 1 < items.length) {
      setIndex(index + 1);
      playUnlock();
      return;
    }
    if (items.length > 1) setPhase('summary');
    else close();
  }, [close, index, items.length, phase]);

  useEffect(() => {
    if (!request) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && (phase === 'ready' || phase === 'summary')) {
        if (phase === 'ready') {
          setRequest(null);
          busy.current = false;
        } else close();
      }
      if ((event.key === 'Enter' || event.key === ' ') && phase === 'reveal') {
        event.preventDefault();
        next();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close, next, phase, request]);

  if (!request) return null;
  const tier: MissionGiftTier = request.tier;
  const remaining = Math.max(0, items.length - index - 1);
  const current = items[index];

  return createPortal(
    <div className="mgift ev" data-tier={tier} role="dialog" aria-modal="true" aria-label={MISSION_GIFT_LABEL[tier]}>
      <div className="mgift__rays" aria-hidden />
      {phase === 'ready' || phase === 'opening' ? (
        <button type="button" className="mgift__stage" onClick={() => void open()} aria-label="Abrir o presente" autoFocus>
          <p className="mgift__eyebrow">{request.title}</p>
          <h2 className="mgift__title">{MISSION_GIFT_LABEL[tier]}</h2>
          <span className={`mgift__box${phase === 'opening' ? ' is-opening' : ''}`}>
            <GiftBox tier={tier} size={190} />
          </span>
          <span className={`mgift__hint${hint ? ' is-on' : ''}`} aria-live="polite">
            {hint ? 'Toque para abrir' : ''}
          </span>
        </button>
      ) : null}

      {phase === 'reveal' && current ? (
        <button type="button" className="mgift__stage mgift__stage--reveal" onClick={next} aria-label={remaining > 0 ? 'Próxima recompensa' : 'Continuar'} autoFocus>
          <span className="mgift__burst" aria-hidden />
          <span key={index} className="mgift__reveal" aria-live="assertive">
            <ItemView item={current} user={user} />
          </span>
          {remaining > 0 ? (
            <span className="mgift__counter" aria-label={`Faltam ${remaining} recompensas`}>
              <GiftBox tier={tier} size={44} />
              <b>{remaining}</b>
            </span>
          ) : (
            <span className="mgift__hint is-on">Toque para continuar</span>
          )}
        </button>
      ) : null}

      {phase === 'summary' ? (
        <div className="mgift__summary">
          <h2 className="mgift__title">Você ganhou</h2>
          <ul>
            {items.map((item, i) => (
              <li key={i}>{itemLabel(item)}</li>
            ))}
          </ul>
          <button type="button" className="mgift__done" onClick={close} autoFocus>
            Continuar
          </button>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
