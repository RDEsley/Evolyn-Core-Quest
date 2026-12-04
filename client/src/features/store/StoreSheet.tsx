import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Check, Gift, HeartHandshake, Lock, ShoppingBag, Trophy, Volume2, VolumeX } from 'lucide-react';
import { AppSurface } from '@/components/ui/AppSurface';
import { Broto } from '@/components/ui/Broto';
import { BrotoLoader } from '@/components/ui/BrotoLoader';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { GameLeafIcon, GoldenLeafIcon } from '@/components/ui/CurrencyIcon';
import type { EvTone } from '@/components/ui/tone';
import { SupportModal } from '@/components/legal/SupportModal';
import { isPremiumPet } from '@/components/ui/pet-moods';
import { setPetSound, usePetSound } from '@/lib/pet-store';
import { PetPager } from './PetPager';
import { useApp } from '@/hooks/useApp';
import { getErrorMessage } from '@/lib/api-errors';
import { showGameToast } from '@/lib/game-toast';
import { playSuccess, playUnlock, unlockAudioContext } from '@/lib/sounds';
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
import { formatBRL } from '@shared/economy/store';
import { PET_RARITY_LABEL, petUnlockKey, type PetId, type PetRarity } from '@shared/pets';
import '@/styles/ev-store.css';

const RARITY_TONE: Record<PetRarity, EvTone> = {
  comum: 'rotina',
  raro: 'brand',
  epico: 'lilas',
  lendario: 'dourada',
  mitico: 'social',
  secreto: 'perigo',
};

const TABS: Array<{ id: StoreTab; label: string }> = [
  { id: 'pets', label: 'Pets' },
  { id: 'douradas', label: 'Douradas' },
  { id: 'pacotes', label: 'Pacotes' },
];

type PreviewMode = 'idle' | 'loading' | 'party' | 'signature';
const PREVIEW_MODES: Array<{ id: PreviewMode; label: string }> = [
  { id: 'idle', label: 'Parado' },
  { id: 'loading', label: 'Carregando' },
  { id: 'party', label: 'Comemorando' },
];
/** Pets pagos mostram também a apresentação exclusiva. */
const SIGNATURE_MODE: { id: PreviewMode; label: string } = { id: 'signature', label: 'Apresentação' };

type Price = { currency: 'leaves' | 'golden'; value: number } | { currency: 'brl'; value: number };

function priceOf(pet: StorePet): Price | null {
  if (pet.unlock.tipo === 'folhas') return { currency: 'leaves', value: pet.unlock.preco };
  if (pet.unlock.tipo === 'douradas') return { currency: 'golden', value: pet.unlock.preco };
  if (pet.unlock.tipo === 'dinheiro') return { currency: 'brl', value: pet.unlock.price_cents };
  return null;
}

function PriceTag({ currency, value }: Price) {
  if (currency === 'brl') return <span className="store-price store-price--brl">{formatBRL(value)}</span>;
  return (
    <span className={`store-price store-price--${currency}`}>
      {currency === 'leaves' ? <GameLeafIcon size={15} aria-hidden /> : <GoldenLeafIcon size={15} aria-hidden />}
      {value.toLocaleString('pt-BR')}
    </span>
  );
}

interface CheckoutItem {
  id: string;
  nome: string;
  detail: string;
  price_cents: number;
  icon: ReactNode;
}

/** Loja do jogo: pets, troca de Folhas douradas, pacotes e doação. Abre pela carteira, pelo Perfil ou pelo convite do Início. */
export function StoreSheet({ open, initialTab, onClose }: { open: boolean; initialTab: StoreTab; onClose: () => void }) {
  const { applyUser } = useApp();
  // A loja é remontada a cada abertura (ver StoreHost): a aba inicial já nasce certa, sem piscar em "Pets".
  const [tab, setTab] = useState<StoreTab>(initialTab);
  const [state, setState] = useState<StoreState | null>(null);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<PetId | null>(null);
  const [preview, setPreview] = useState<PreviewMode>('idle');
  const petSound = usePetSound();
  const [busy, setBusy] = useState<string | null>(null);
  const [checkout, setCheckout] = useState<CheckoutItem | null>(null);
  const [donate, setDonate] = useState(false);

  const load = useCallback(async () => {
    try {
      setState(await getStore());
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const pets = state?.pets;
  // Os que a pessoa já tem vêm primeiro; depois o resto, na ordem do catálogo (por preço/raridade).
  const sortedPets = useMemo(
    () => [...(pets?.items ?? [])].sort((a, b) => Number(b.owned) - Number(a.owned)),
    [pets],
  );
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

  const pay = (item: CheckoutItem) =>
    run(`pay:${item.id}`, async () => {
      try {
        await startCheckout(item.id);
      } catch (err) {
        showGameToast(getErrorMessage(err, 'Compras com dinheiro chegam em breve.'), { variant: 'info' });
        setCheckout(null);
      }
    });

  const currentPrice = current ? priceOf(current) : null;
  const wallet = (currency: 'leaves' | 'golden') => (currency === 'leaves' ? (pets?.leaves ?? 0) : (pets?.golden ?? 0));
  const affordable =
    currentPrice && currentPrice.currency !== 'brl' ? wallet(currentPrice.currency) >= currentPrice.value : true;

  const action = current ? (
    current.id === pets?.equipped ? (
      <Button block tone="brand" variant="soft" disabled>
        <Check size={18} aria-hidden /> Em uso
      </Button>
    ) : current.owned ? (
      <Button block tone="brand" onClick={() => void choose(current)} disabled={busy !== null}>
        Usar {current.nome}
      </Button>
    ) : currentPrice?.currency === 'brl' ? (
      <>
        <Button
          block
          tone="dourada"
          onClick={() =>
            setCheckout({
              id: petUnlockKey(current.id),
              nome: current.nome,
              detail: `Pet ${PET_RARITY_LABEL[current.raridade]}, seu para sempre`,
              price_cents: currentPrice.value,
              icon: <Broto pet={current.id} size={72} animated={false} />,
            })
          }
        >
          Comprar por {formatBRL(currentPrice.value)}
        </Button>
        {current.unlock.tipo === 'dinheiro' && current.unlock.caixa ? (
          <p className="store-lock">
            <Gift size={16} aria-hidden /> Ou com muita sorte: 0,001% de chance em cada presente das metas.
          </p>
        ) : null}
      </>
    ) : currentPrice ? (
      <Button
        block
        tone={current.unlock.tipo === 'douradas' ? 'dourada' : 'brand'}
        onClick={() => void choose(current)}
        disabled={busy !== null || !affordable}
      >
        {affordable ? (
          <>
            Comprar por <PriceTag {...currentPrice} />
          </>
        ) : (
          <>
            Faltam <PriceTag currency={currentPrice.currency} value={currentPrice.value - wallet(currentPrice.currency)} />
          </>
        )}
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
              <PriceTag currency="leaves" value={pets.leaves} />
              <PriceTag currency="golden" value={pets.golden} />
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
        {!state && !error ? <BrotoLoader label="Abrindo a loja" size={88} /> : null}

        {tab === 'pets' && pets && current ? (
          <section className="store__pets" aria-label="Pets">
            <div className="store-pet-hero" data-tone={RARITY_TONE[current.raridade]} aria-live="polite">
              <div className="store-pet-hero__stage">
                <Broto
                  key={`${current.id}-${preview}`}
                  pet={current.id}
                  mood={preview === 'party' ? 'party' : 'happy'}
                  size={92}
                  className={preview === 'loading' ? 'broto--loading' : preview === 'party' ? 'broto--hop' : ''}
                  idle={preview === 'idle'}
                  interactive={preview === 'idle'}
                  perform={preview === 'signature'}
                />
              </div>
              <div className="store-pet-hero__text">
                <Chip tone={RARITY_TONE[current.raridade]} variant="solid">{PET_RARITY_LABEL[current.raridade]}</Chip>
                <h3 className="ev-title-md">{current.nome}</h3>
                <p>{current.descricao}</p>
              </div>
              <div className="store-pet-hero__modes" role="group" aria-label="Ver animação">
                {(isPremiumPet(current.id) ? [...PREVIEW_MODES, SIGNATURE_MODE] : PREVIEW_MODES).map((mode) => (
                  <button key={mode.id} type="button" aria-pressed={preview === mode.id} onClick={() => setPreview(mode.id)}>
                    {mode.label}
                  </button>
                ))}
                {current.id === 'violinista' ? (
                  <button
                    type="button"
                    className="store-pet-hero__sound"
                    aria-pressed={petSound}
                    aria-label={petSound ? 'Desligar o som do violino' : 'Ligar o som do violino'}
                    title="Som do violino (neste aparelho)"
                    onClick={() => {
                      const next = !petSound;
                      setPetSound(next);
                      if (next) {
                        void unlockAudioContext();
                        setPreview('signature');
                      }
                    }}
                  >
                    {petSound ? <Volume2 size={15} aria-hidden /> : <VolumeX size={15} aria-hidden />}
                  </button>
                ) : null}
              </div>
              <div className="store-pet-hero__action">{action}</div>
            </div>
            <PetPager
              items={sortedPets}
              label="Pets"
              renderItem={(pet) => {
                const price = priceOf(pet);
                const isSelected = pet.id === current.id;
                return (
                    <button
                      type="button"
                      className={`store-pet${isSelected ? ' is-selected' : ''}${pet.owned ? ' is-owned' : ''}`}
                      data-tone={RARITY_TONE[pet.raridade]}
                      aria-pressed={isSelected}
                      aria-label={`${pet.nome}${pet.id === pets.equipped ? ', em uso' : pet.owned ? ', seu' : `, ${pet.unlock_label}`}`}
                      onClick={() => {
                        setSelected(pet.id);
                        setPreview('idle');
                      }}
                    >
                      <Broto pet={pet.id} size={48} animated={false} />
                      <strong>{pet.nome}</strong>
                      {pet.id === pets.equipped ? (
                        <small className="store-pet__state is-on"><Check size={11} aria-hidden /> Em uso</small>
                      ) : pet.owned ? (
                        <small className="store-pet__state">Seu</small>
                      ) : price ? (
                        <PriceTag {...price} />
                      ) : (
                        <small className="store-pet__state"><Lock size={11} aria-hidden /> Conquista</small>
                      )}
                    </button>
                );
              }}
            />
          </section>
        ) : null}

        {tab === 'douradas' && state ? (
          <section className="store__section" aria-label="Folhas douradas">
            <div className="store-info" data-tone="dourada">
              <GoldenLeafIcon size={28} aria-hidden />
              <div>
                <strong>Para que servem as Folhas douradas?</strong>
                <p>Compram os pets mais raros e podem virar Folhas quando você quiser. Elas aparecem, com sorte, na colheita do dia e nas missões do mês.</p>
              </div>
            </div>
            <h3 className="store__subtitle">Trocar por Folhas</h3>
            <ul className="store-offers">
              {state.exchange.map((offer) => (
                <li key={offer.id} className="store-offer">
                  <div>
                    <PriceTag currency="golden" value={offer.golden} />
                    <span className="store-offer__arrow" aria-hidden>→</span>
                    <PriceTag currency="leaves" value={offer.leaves} />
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
                      <button
                        type="button"
                        className={`store-pack store-pack--${currency}`}
                        onClick={() =>
                          setCheckout({
                            id: pack.id,
                            nome: pack.nome,
                            detail: `${pack.amount.toLocaleString('pt-BR')} ${currency === 'leaves' ? 'Folhas' : 'Folhas douradas'}`,
                            price_cents: pack.price_cents,
                            icon: currency === 'leaves' ? <GameLeafIcon size={36} /> : <GoldenLeafIcon size={36} />,
                          })
                        }
                      >
                        {pack.destaque ? <span className="store-pack__badge">{pack.destaque}</span> : null}
                        <span className="store-pack__icon" aria-hidden>
                          {currency === 'leaves' ? <GameLeafIcon size={32} /> : <GoldenLeafIcon size={32} />}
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

        {state ? (
          <aside className="store-donate" data-tone="social" aria-label="Apoiar o Evolyn">
            <span className="store-donate__icon" aria-hidden>
              <HeartHandshake size={24} />
            </span>
            <div>
              <strong>Apoiar o Evolyn</strong>
              <p>Doação voluntária por Pix para quem desenvolve o app. Não é compra: não dá Folhas nem itens.</p>
            </div>
            <Button size="sm" tone="social" onClick={() => setDonate(true)}>
              Doar
            </Button>
          </aside>
        ) : null}

        {checkout ? (
          <div className="store-checkout" role="dialog" aria-modal="true" aria-labelledby="store-checkout-title">
            <div className="store-checkout__card ev-card ev-card--raised">
              <span className="store-pack__icon" aria-hidden>
                {checkout.icon}
              </span>
              <h3 id="store-checkout-title" className="ev-title-md">{checkout.nome}</h3>
              <p>
                {checkout.detail} por <strong>{formatBRL(checkout.price_cents)}</strong>
              </p>
              <Button block tone="brand" disabled={busy !== null} onClick={() => void pay(checkout)}>
                Pagar com Pix ou cartão
              </Button>
              <Button block variant="ghost" onClick={() => setCheckout(null)}>Cancelar</Button>
            </div>
          </div>
        ) : null}
      </div>
      <SupportModal open={donate} onClose={() => setDonate(false)} />
    </AppSurface>
  );
}
