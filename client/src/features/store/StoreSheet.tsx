import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Gift, Lock, ShoppingBag, Sparkles, Trophy } from 'lucide-react';
import { AppSurface } from '@/components/ui/AppSurface';
import { Broto } from '@/components/ui/Broto';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { GameLeafIcon } from '@/components/ui/CurrencyIcon';
import type { EvTone } from '@/components/ui/tone';
import { useApp } from '@/hooks/useApp';
import { getErrorMessage } from '@/lib/api-errors';
import { showGameToast } from '@/lib/game-toast';
import { playSuccess, playUnlock } from '@/lib/sounds';
import {
  buyPet,
  equipPet,
  exchangeGolden,
  getStore,
  startCheckout,
  type StorePet,
  type StoreState,
  type StoreTab,
} from '@/lib/api/store';
import { formatBRL, type PaidPack } from '@shared/economy/store';
import { PET_RARITY_LABEL, type PetId, type PetRarity } from '@shared/pets';
import '@/styles/ev-store.css';

const RARITY_TONE: Record<PetRarity, EvTone> = {
  comum: 'rotina',
  raro: 'brand',
  epico: 'lilas',
  lendario: 'dourada',
  mitico: 'social',
};

const TABS: Array<{ id: StoreTab; label: string }> = [
  { id: 'pets', label: 'Pets' },
  { id: 'douradas', label: 'Douradas' },
  { id: 'pacotes', label: 'Pacotes' },
];

function priceOf(pet: StorePet) {
  if (pet.unlock.tipo === 'folhas') return { currency: 'leaves' as const, value: pet.unlock.preco };
  if (pet.unlock.tipo === 'douradas') return { currency: 'golden' as const, value: pet.unlock.preco };
  return null;
}

function Price({ currency, value }: { currency: 'leaves' | 'golden'; value: number }) {
  return (
    <span className={`store-price store-price--${currency}`}>
      {currency === 'leaves' ? <GameLeafIcon size={14} aria-hidden /> : <Sparkles size={13} aria-hidden />}
      {value.toLocaleString('pt-BR')}
    </span>
  );
}

/** Loja do jogo: pets, troca de Folhas douradas e pacotes. Abre pela carteira, pelo Perfil ou pelo convite do Início. */
export function StoreSheet({ open, initialTab, onClose }: { open: boolean; initialTab: StoreTab; onClose: () => void }) {
  const { applyUser } = useApp();
  const [tab, setTab] = useState<StoreTab>(initialTab);
  const [state, setState] = useState<StoreState | null>(null);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<PetId | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [checkout, setCheckout] = useState<PaidPack | null>(null);

  const load = useCallback(async () => {
    try {
      setState(await getStore());
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setCheckout(null);
    void load();
  }, [open, initialTab, load]);

  const pets = state?.pets;
  const current = useMemo(() => {
    const id = selected ?? pets?.equipped ?? 'classico';
    return pets?.items.find((pet) => pet.id === id) ?? null;
  }, [pets, selected]);

  const run = async (key: string, action: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    try {
      await action();
    } catch (err) {
      showGameToast(getErrorMessage(err, 'Não foi possível concluir agora.'), { variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const choose = (pet: StorePet) =>
    run(`pet:${pet.id}`, async () => {
      const result = pet.owned ? await equipPet(pet.id) : await buyPet(pet.id);
      applyUser(result.user);
      if (pet.owned) playSuccess();
      else playUnlock();
      showGameToast(pet.owned ? `${pet.nome} agora é seu assistente!` : `${pet.nome} é seu! Já está te acompanhando.`, { variant: 'success' });
      await load();
    });

  const exchange = (offerId: string) =>
    run(`ex:${offerId}`, async () => {
      const result = await exchangeGolden(offerId);
      applyUser(result.user);
      playSuccess();
      showGameToast(`+${result.offer.leaves.toLocaleString('pt-BR')} Folhas na carteira!`, { variant: 'success' });
      await load();
    });

  const pay = (pack: PaidPack) =>
    run(`pack:${pack.id}`, async () => {
      try {
        await startCheckout(pack.id);
      } catch (err) {
        showGameToast(getErrorMessage(err, 'Compras com dinheiro chegam em breve.'), { variant: 'info' });
        setCheckout(null);
      }
    });

  const action = current ? (
    current.id === pets?.equipped ? (
      <Button block tone="brand" variant="soft" disabled>
        <Check size={18} aria-hidden /> Em uso
      </Button>
    ) : current.owned ? (
      <Button block tone="brand" onClick={() => void choose(current)} disabled={busy !== null}>
        Usar {current.nome}
      </Button>
    ) : priceOf(current) ? (
      <Button
        block
        tone={current.unlock.tipo === 'douradas' ? 'dourada' : 'brand'}
        onClick={() => void choose(current)}
        disabled={
          busy !== null ||
          (priceOf(current)!.currency === 'leaves' ? (pets?.leaves ?? 0) : (pets?.golden ?? 0)) < priceOf(current)!.value
        }
      >
        Comprar por <Price {...priceOf(current)!} />
      </Button>
    ) : (
      <p className="store-lock">
        <Trophy size={16} aria-hidden /> {current.unlock_label}
      </p>
    )
  ) : null;

  return (
    <AppSurface open={open} onClose={onClose} labelledBy="store-title" className="ev store-sheet" coverBottomNav showCloseButton>
      <div className="store">
        <header className="store__head">
          <h2 id="store-title" className="ev-title-lg">
            <ShoppingBag size={22} aria-hidden /> Loja
          </h2>
          {pets ? (
            <div className="store__wallet" aria-label="Seu saldo">
              <Price currency="leaves" value={pets.leaves} />
              <Price currency="golden" value={pets.golden} />
            </div>
          ) : null}
        </header>

        <div className="ev-seg" role="tablist" aria-label="Seções da loja" data-tone="dourada">
          {TABS.map((item) => (
            <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className="ev-seg__item" onClick={() => setTab(item.id)}>
              {item.label}
            </button>
          ))}
        </div>

        {error && !state ? <p className="store__hint">Não foi possível abrir a loja agora. Confira a conexão.</p> : null}
        {!state && !error ? <p className="store__hint">Carregando…</p> : null}

        {tab === 'pets' && pets && current ? (
          <section className="store__pets" aria-label="Pets">
            <div className="store-pet-hero" data-tone={RARITY_TONE[current.raridade]}>
              <Broto pet={current.id} mood={current.owned ? 'happy' : 'wink'} size={128} />
              <div className="store-pet-hero__text">
                <Chip tone={RARITY_TONE[current.raridade]} variant="solid">{PET_RARITY_LABEL[current.raridade]}</Chip>
                <h3 className="ev-title-md">{current.nome}</h3>
                <p>{current.descricao}</p>
                {action}
              </div>
            </div>
            <ul className="store-pet-grid">
              {pets.items.map((pet) => {
                const price = priceOf(pet);
                const isSelected = pet.id === current.id;
                return (
                  <li key={pet.id}>
                    <button
                      type="button"
                      className={`store-pet${isSelected ? ' is-selected' : ''}${pet.owned ? ' is-owned' : ''}`}
                      data-tone={RARITY_TONE[pet.raridade]}
                      aria-pressed={isSelected}
                      aria-label={`${pet.nome}${pet.id === pets.equipped ? ', em uso' : pet.owned ? ', seu' : `, ${pet.unlock_label}`}`}
                      onClick={() => setSelected(pet.id)}
                    >
                      <Broto pet={pet.id} size={58} animated={false} />
                      <strong>{pet.nome}</strong>
                      {pet.id === pets.equipped ? (
                        <small className="store-pet__state is-on"><Check size={11} aria-hidden /> Em uso</small>
                      ) : pet.owned ? (
                        <small className="store-pet__state">Seu</small>
                      ) : price ? (
                        <Price {...price} />
                      ) : (
                        <small className="store-pet__state"><Lock size={11} aria-hidden /> Conquista</small>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {tab === 'douradas' && state ? (
          <section className="store__section" aria-label="Folhas douradas">
            <div className="store-info" data-tone="dourada">
              <Sparkles size={22} aria-hidden />
              <div>
                <strong>Para que servem as Folhas douradas?</strong>
                <p>Compram os pets mais raros e podem virar Folhas quando você quiser. Elas aparecem na colheita, nos presentes das metas e nas missões do mês.</p>
              </div>
            </div>
            <h3 className="store__subtitle">Trocar por Folhas</h3>
            <ul className="store-offers">
              {state.exchange.map((offer) => (
                <li key={offer.id} className="store-offer">
                  <div>
                    <Price currency="golden" value={offer.golden} />
                    <span className="store-offer__arrow" aria-hidden>→</span>
                    <Price currency="leaves" value={offer.leaves} />
                    {offer.bonus ? <Chip tone="brand" variant="solid">{offer.bonus}</Chip> : null}
                  </div>
                  <Button size="sm" tone="dourada" disabled={busy !== null || state.pets.golden < offer.golden} onClick={() => void exchange(offer.id)}>
                    Trocar
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {tab === 'pacotes' && state ? (
          <section className="store__section" aria-label="Pacotes">
            {!state.payments_enabled ? (
              <div className="store-info" data-tone="rotina">
                <Gift size={22} aria-hidden />
                <div>
                  <strong>Pacotes chegando</strong>
                  <p>Em breve dá para comprar Folhas e Folhas douradas com Pix ou cartão. Tudo continua possível de graça, jogando.</p>
                </div>
              </div>
            ) : null}
            {(['leaves', 'golden'] as const).map((currency) => (
              <div key={currency}>
                <h3 className="store__subtitle">{currency === 'leaves' ? 'Folhas' : 'Folhas douradas'}</h3>
                <ul className="store-packs">
                  {state.packs.filter((pack) => pack.currency === currency).map((pack) => (
                    <li key={pack.id}>
                      <button type="button" className={`store-pack store-pack--${currency}`} onClick={() => setCheckout(pack)}>
                        {pack.destaque ? <span className="store-pack__badge">{pack.destaque}</span> : null}
                        <span className="store-pack__icon" aria-hidden>
                          {currency === 'leaves' ? <GameLeafIcon size={30} /> : <Sparkles size={28} />}
                        </span>
                        <strong>{pack.amount.toLocaleString('pt-BR')}</strong>
                        <small>{pack.nome}</small>
                        <span className="store-pack__price">{formatBRL(pack.price_cents)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ) : null}

        {checkout ? (
          <div className="store-checkout" role="dialog" aria-modal="true" aria-labelledby="store-checkout-title">
            <div className="store-checkout__card ev-card ev-card--raised">
              <span className="store-pack__icon" aria-hidden>
                {checkout.currency === 'leaves' ? <GameLeafIcon size={34} /> : <Sparkles size={30} />}
              </span>
              <h3 id="store-checkout-title" className="ev-title-md">{checkout.nome}</h3>
              <p>
                {checkout.amount.toLocaleString('pt-BR')} {checkout.currency === 'leaves' ? 'Folhas' : 'Folhas douradas'} por{' '}
                <strong>{formatBRL(checkout.price_cents)}</strong>
              </p>
              <Button block tone="brand" disabled={busy !== null} onClick={() => void pay(checkout)}>
                Pagar com Pix ou cartão
              </Button>
              <Button block variant="ghost" onClick={() => setCheckout(null)}>Cancelar</Button>
            </div>
          </div>
        ) : null}
      </div>
    </AppSurface>
  );
}
