import { useEffect, useRef, useState } from 'react';
import { Check, Plus, RotateCcw, Sprout, Trash2, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  DEFAULT_MYPLANT_PHRASES,
  DEFAULT_CUSTOM_PLANT_PHRASE_CAPACITY,
  MAX_CUSTOM_PLANT_PHRASE_LENGTH,
  MAX_CUSTOM_PLANT_PHRASES,
  formatPlantAgeLabel,
  resolvePlantAgeDays,
  type PlantHomeSnapshot,
} from '@shared/myplant';
import { getMyPlantHome, getMyPlantPhraseSlotCatalog, purchaseMyPlantPhraseSlot, renameMyPlant, updateMyPlantSettings } from '@/lib/api/plant';
import { useAuth } from '@/hooks/useAuth';
import { emitWalletChanged } from '@/lib/wallet-events';
import { MyPlantScene } from '@/features/myplant/MyPlantScene';
import { PageLoader } from '@/components/ui/PageLoader';
import '@/features/myplant/myplant.css';
import '@/features/myplant/myplant-world.css';

export function MyPlantCustomizePage() {
  const navigate = useNavigate();
  const { applyUser } = useAuth();
  const purchaseKey = useRef<string | null>(null);
  const [snapshot, setSnapshot] = useState<PlantHomeSnapshot | null>(null);
  const [slotCatalog, setSlotCatalog] = useState<Awaited<ReturnType<typeof getMyPlantPhraseSlotCatalog>> | null>(null);
  const [name, setName] = useState('');
  const [phrases, setPhrases] = useState<string[]>([...DEFAULT_MYPLANT_PHRASES]);
  const [savingName, setSavingName] = useState(false);
  const [savingPhrases, setSavingPhrases] = useState(false);
  const [purchasingSlot, setPurchasingSlot] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([getMyPlantHome(), getMyPlantPhraseSlotCatalog().catch(() => null)])
      .then(([data, catalog]) => {
        if (!active) return;
        setSnapshot(data);
        setSlotCatalog(catalog);
        setName(data.display_name);
        setPhrases(data.settings.custom_phrases.length > 0 ? data.settings.custom_phrases : [...DEFAULT_MYPLANT_PHRASES]);
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!message) return undefined;
    const timer = window.setTimeout(() => setMessage(null), 2_400);
    return () => window.clearTimeout(timer);
  }, [message]);

  const saveName = async () => {
    if (!snapshot || savingName) return;
    setSavingName(true);
    try {
      const result = await renameMyPlant(snapshot.plant_id, name);
      setSnapshot((current) => current ? { ...current, display_name: result.name } : current);
      setName(result.name);
      setMessage('Nome salvo.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível salvar o nome.');
    } finally {
      setSavingName(false);
    }
  };

  const savePhrases = async (next = phrases) => {
    if (!snapshot || savingPhrases) return;
    const normalized = next.map((phrase) => phrase.trim()).filter(Boolean);
    const capacity = snapshot.settings.custom_phrase_capacity ?? DEFAULT_CUSTOM_PLANT_PHRASE_CAPACITY;
    if (normalized.length > capacity) {
      setMessage(`Sua árvore tem ${capacity} espaços para frases. Libere mais um para adicionar outras.`);
      return;
    }
    if (normalized.length > MAX_CUSTOM_PLANT_PHRASES || normalized.some((phrase) => Array.from(phrase).length > MAX_CUSTOM_PLANT_PHRASE_LENGTH)) {
      setMessage(`Use até ${MAX_CUSTOM_PLANT_PHRASES} frases de até ${MAX_CUSTOM_PLANT_PHRASE_LENGTH} caracteres.`);
      return;
    }
    setSavingPhrases(true);
    try {
      const settings = await updateMyPlantSettings({ custom_phrases: normalized });
      setSnapshot((current) => current ? { ...current, settings } : current);
      setPhrases(settings.custom_phrases.length > 0 ? settings.custom_phrases : [...DEFAULT_MYPLANT_PHRASES]);
      setMessage('Frases da árvore salvas.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível salvar as frases.');
    } finally {
      setSavingPhrases(false);
    }
  };

  const purchaseNextPhraseSlot = async () => {
    if (!snapshot || !slotCatalog || purchasingSlot || savingPhrases) return;
    const nextSlot = snapshot.settings.custom_phrase_capacity + 1;
    const price = slotCatalog.prices.find((item) => item.slot === nextSlot);
    if (!price || nextSlot > slotCatalog.max_capacity) return;
    const currencyLabel = price.currency === 'leaves' ? 'Folhas' : 'Folhas douradas';
    const formattedPrice = new Intl.NumberFormat('pt-BR').format(price.amount);
    if (!window.confirm(`Liberar o espaço ${nextSlot} para uma frase custa ${formattedPrice} ${currencyLabel}. Deseja continuar?`)) return;

    setPurchasingSlot(true);
    try {
      const key = purchaseKey.current ?? (purchaseKey.current = crypto.randomUUID());
      const result = await purchaseMyPlantPhraseSlot(key);
      if (result.status === 'insufficient_balance') {
        setMessage(`Saldo insuficiente. O próximo espaço custa ${formattedPrice} ${currencyLabel}.`);
        return;
      }
      if (result.status === 'max_capacity') {
        setMessage('Sua árvore já tem todos os espaços disponíveis.');
        setSlotCatalog((current) => current ? { ...current, capacity: result.phrase_capacity } : current);
        return;
      }

      purchaseKey.current = null;
      setSnapshot((current) => current ? { ...current, settings: result.settings } : current);
      setSlotCatalog((current) => current ? { ...current, capacity: result.settings.custom_phrase_capacity } : current);
      setPhrases((current) => current.length < result.settings.custom_phrase_capacity ? [...current, ''] : current);
      if (result.user) applyUser(result.user);
      if (result.wallet_event) emitWalletChanged(result.wallet_event);
      setMessage(result.status === 'purchased' ? 'Novo espaço liberado.' : 'Compra recuperada e espaço liberado.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível liberar o espaço agora.');
    } finally {
      setPurchasingSlot(false);
    }
  };

  const restoreDefaultPhrases = () => {
    const currentPhrases = phrases.map((phrase) => phrase.trim()).filter(Boolean);
    const isDefault = JSON.stringify(currentPhrases) === JSON.stringify(DEFAULT_MYPLANT_PHRASES);
    if (!isDefault && !window.confirm('Restaurar as frases padrão? Suas frases personalizadas serão substituídas.')) return;
    setPhrases([...DEFAULT_MYPLANT_PHRASES]);
  };

  if (!snapshot) {
    if (!loadError) return <PageLoader />;
    return (
      <div className="myplant-loading">
        <p>Não foi possível abrir a personalização.</p>
        <button type="button" onClick={() => navigate('/myplant')}>Voltar</button>
      </div>
    );
  }

  const ageLabel = formatPlantAgeLabel(resolvePlantAgeDays(snapshot.planted_at));
  const phraseCount = phrases.filter((phrase) => phrase.trim().length > 0).length;
  const phraseCapacity = snapshot.settings.custom_phrase_capacity ?? DEFAULT_CUSTOM_PLANT_PHRASE_CAPACITY;
  const nextSlotPrice = slotCatalog?.prices.find((item) => item.slot === phraseCapacity + 1);
  return (
    <main className="myplant-subpage myplant-subpage--customize">
      <header className="myplant-subpage__top">
        <div>
          <span>MyPlant · {ageLabel}</span>
          <h1>Personalizar árvore</h1>
          <p>Um nome e algumas palavras para deixar o jardim com a sua cara.</p>
        </div>
        <button type="button" className="myplant-subpage__close" onClick={() => navigate('/myplant')} aria-label="Voltar para Minha Planta">
          <X aria-hidden />
        </button>
      </header>

      <section className="myplant-custom-preview" aria-label={`Prévia da árvore ${snapshot.display_name}`}>
        <MyPlantScene
          stage={snapshot.stage}
          growthDay={snapshot.growth_day}
          seed={snapshot.planted_at ?? snapshot.plant_id}
          appearance={snapshot.settings}
          reaction="idle"
          staticRender
        />
        <div className="myplant-custom-preview__caption"><Sprout size={15} aria-hidden /> {snapshot.display_name}</div>
      </section>

      <section className="myplant-name-form" aria-labelledby="myplant-name-title">
        <div className="myplant-name-form__intro">
          <Sprout size={19} aria-hidden />
          <div>
            <h2 id="myplant-name-title">Nome da sua árvore</h2>
            <p>Ela já vive há {ageLabel}; o crescimento visual continua ligado à sua constância.</p>
          </div>
        </div>
        <label htmlFor="plant-name">Nome</label>
        <input id="plant-name" value={name} maxLength={24} onChange={(event) => setName(event.target.value)} />
        <small>2 a 24 caracteres. Letras, números, espaços, ponto, hífen e apóstrofo.</small>
        <button type="button" disabled={savingName || name.trim() === snapshot.display_name} onClick={() => void saveName()}>
          <Check size={16} aria-hidden /> {savingName ? 'Salvando…' : 'Salvar nome'}
        </button>
      </section>

      <section className="myplant-phrases-form" aria-labelledby="myplant-phrases-title">
        <div className="myplant-phrases-form__heading">
          <div><span>Pequenas mensagens, sem áudio</span><h2 id="myplant-phrases-title">Frases da árvore</h2></div>
          <span>{phraseCount}/{phraseCapacity}</span>
        </div>
        <p>Uma frase aparece de vez em quando durante o cuidado. Você pode trocar ou restaurar as frases padrão.</p>
        <div className="myplant-phrase-list">
          {phrases.map((phrase, index) => (
            <label className="myplant-phrase-row" key={index}>
              <span>Frase {index + 1}</span>
              <input
                value={phrase}
                maxLength={MAX_CUSTOM_PLANT_PHRASE_LENGTH}
                onChange={(event) => setPhrases((current) => current.map((item, itemIndex) => itemIndex === index ? event.target.value : item))}
                aria-label={`Frase ${index + 1} da árvore`}
              />
              <small>{Array.from(phrase).length}/{MAX_CUSTOM_PLANT_PHRASE_LENGTH}</small>
              <button type="button" onClick={() => setPhrases((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remover frase ${index + 1}`}>
                <Trash2 size={16} aria-hidden />
              </button>
            </label>
          ))}
        </div>
        <div className="myplant-phrases-form__actions">
          <button
            type="button"
            className="myplant-phrases-form__secondary"
            disabled={phrases.length >= phraseCapacity || savingPhrases || purchasingSlot}
            onClick={() => setPhrases((current) => [...current, ''])}
          >
            <Plus size={16} aria-hidden /> Adicionar frase
          </button>
          <button type="button" className="myplant-phrases-form__reset" onClick={restoreDefaultPhrases} aria-label="Restaurar frases padrão" title="Restaurar frases padrão">
            <RotateCcw size={16} aria-hidden />
            Restaurar padrão
          </button>
          <button type="button" disabled={savingPhrases || purchasingSlot} onClick={() => void savePhrases()}>
            <Check size={16} aria-hidden /> {savingPhrases ? 'Salvando…' : 'Salvar frases'}
          </button>
        </div>
        {nextSlotPrice ? (
          <button type="button" className="myplant-phrase-slot-purchase" disabled={purchasingSlot || savingPhrases} onClick={() => void purchaseNextPhraseSlot()}>
            <Plus size={17} aria-hidden />
            {purchasingSlot ? 'Liberando espaço…' : `Liberar espaço ${phraseCapacity + 1} · ${new Intl.NumberFormat('pt-BR').format(nextSlotPrice.amount)} ${nextSlotPrice.currency === 'leaves' ? 'Folhas' : 'Folhas douradas'}`}
          </button>
        ) : null}
      </section>
      {message ? <p className="myplant-subpage-status" role="status">{message}</p> : null}
    </main>
  );
}
