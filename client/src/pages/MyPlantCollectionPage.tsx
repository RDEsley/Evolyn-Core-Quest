import { useEffect, useMemo, useState } from 'react';
import { Check, Droplets, LockKeyhole, Sprout, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { PlantCollectionSnapshot, PlantSkinSlot } from '@shared/myplant';
import { formatPlantAgeLabel, resolvePlantAgeDays } from '@shared/myplant';
import { getMyPlantCollection, updateMyPlantSettings } from '@/lib/api/plant';
import { MyPlantScene } from '@/features/myplant/MyPlantScene';
import { PageLoader } from '@/components/ui/PageLoader';
import { playClick, playEquip, playTabSwitch } from '@/lib/sounds';
import '@/features/myplant/myplant.css';
import '@/features/myplant/myplant-world.css';

const SLOT_LABELS: Record<PlantSkinSlot, string> = {
  tree: 'Árvore',
  ground: 'Terreno',
  leaves: 'Folhas',
};

export function MyPlantCollectionPage() {
  const navigate = useNavigate();
  const [collection, setCollection] = useState<PlantCollectionSnapshot | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [activeSlot, setActiveSlot] = useState<PlantSkinSlot>('tree');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void getMyPlantCollection()
      .then((data) => { if (active) setCollection(data); })
      .catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, []);

  const plant = useMemo(() => collection?.plants.find((item) => item.equipped) ?? collection?.plants[0], [collection]);
  const skins = collection?.skins.filter((skin) => skin.slot === activeSlot) ?? [];

  const equipSkin = async (id: string, slot: PlantSkinSlot) => {
    if (!collection || savingId) return;
    const settingKey = slot === 'tree' ? 'tree_skin_id' : slot === 'ground' ? 'ground_skin_id' : 'leaf_skin_id';
    setSavingId(id);
    setMessage(null);
    try {
      const settings = await updateMyPlantSettings({ [settingKey]: id });
      playEquip();
      setCollection((current) => current ? {
        ...current,
        appearance: {
          tree_skin_id: settings.tree_skin_id,
          ground_skin_id: settings.ground_skin_id,
          leaf_skin_id: settings.leaf_skin_id,
        },
        skins: current.skins.map((skin) => ({ ...skin, equipped: skin.slot === slot ? skin.id === id : skin.equipped })),
      } : current);
      setMessage('Aparência atualizada.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível equipar este visual.');
    } finally {
      setSavingId(null);
    }
  };

  if (!collection) {
    if (!loadError) return <PageLoader />;
    return (
      <div className="myplant-loading">
        <p>Não foi possível abrir a coleção.</p>
        <button type="button" onClick={() => { playClick(); navigate('/myplant'); }}>Fechar</button>
      </div>
    );
  }

  return (
    <main className="myplant-subpage myplant-subpage--collection">
      <header className="myplant-subpage__top">
        <div><span>MyPlant · visuais</span><h1>Coleção</h1><p>Combine a sua árvore, o terreno e as folhas.</p></div>
        <button type="button" className="myplant-subpage__close" onClick={() => { playClick(); navigate('/myplant'); }} aria-label="Voltar para Minha Planta"><X aria-hidden /></button>
      </header>

      {plant ? (
        <section className="myplant-collection-hero" aria-label="Prévia do visual equipado">
          <MyPlantScene stage={plant.stage} growthDay={plant.growth_day} seed={plant.planted_at ?? plant.id} appearance={collection.appearance} reaction="idle" staticRender />
            <div><span><Check aria-hidden /> Prévia equipada</span><h2>{plant.name}</h2><p>Dia {plant.growth_day} · {formatPlantAgeLabel(resolvePlantAgeDays(collection.stats.planted_at))} de vida</p></div>
        </section>
      ) : null}

      <section className="myplant-stat-grid" aria-label="Resumo do seu jardim">
        <article><Droplets aria-hidden /><strong>{collection.stats.total_water_ml.toLocaleString('pt-BR')} ml</strong><span>água recebida</span></article>
        <article><Sprout aria-hidden /><strong>{collection.stats.days_grown}</strong><span>dias de crescimento</span></article>
      </section>

      <section className="myplant-skin-catalog" aria-labelledby="myplant-skins-title">
        <div className="myplant-skin-catalog__heading"><div><span>Visual sem efeito na gameplay</span><h2 id="myplant-skins-title">Visuais da árvore</h2></div><small>{collection.skins.filter((skin) => skin.unlocked).length}/{collection.skins.length} liberados</small></div>
        <div className="myplant-skin-tabs" role="tablist" aria-label="Categoria de visual">
          {(Object.keys(SLOT_LABELS) as PlantSkinSlot[]).map((slot) => (
            <button key={slot} type="button" role="tab" id={`skin-tab-${slot}`} aria-selected={activeSlot === slot} aria-controls="myplant-skin-items" onClick={() => { playTabSwitch(); setActiveSlot(slot); }}>{SLOT_LABELS[slot]}</button>
          ))}
        </div>
        <div className="myplant-skin-grid" id="myplant-skin-items" role="tabpanel" aria-labelledby={`skin-tab-${activeSlot}`}>
          {skins.map((skin) => (
            <article className={`myplant-skin-card${skin.equipped ? ' is-equipped' : ''}${skin.unlocked ? '' : ' is-locked'}`} key={skin.id}>
              <div className={`myplant-skin-preview myplant-skin-preview--${skin.id}`} aria-hidden="true"><span className="myplant-skin-preview__crown" /><span className="myplant-skin-preview__trunk" /><span className="myplant-skin-preview__ground" /><span className="myplant-skin-preview__leaves" /></div>
              <div className="myplant-skin-card__body">
                <div className="myplant-skin-card__title"><h3>{skin.name}</h3><span className={`myplant-rarity myplant-rarity--${skin.rarity}`}>{skin.rarity}</span></div>
                <p>{skin.description}</p>
                <div className="myplant-skin-card__status">
                  {skin.equipped ? <span><Check size={14} aria-hidden /> Equipado</span> : skin.unlocked ? <span>Liberado</span> : <span><LockKeyhole size={13} aria-hidden /> {skin.unlock_label}</span>}
                </div>
                {skin.unlocked && !skin.equipped ? <button type="button" disabled={savingId !== null} onClick={() => { playClick(); void equipSkin(skin.id, skin.slot); }}>{savingId === skin.id ? 'Equipando…' : 'Equipar'}</button> : null}
              </div>
            </article>
          ))}
          {skins.length === 0 ? <p className="myplant-skin-empty">Novos visuais para esta categoria serão adicionados à coleção.</p> : null}
        </div>
      </section>
      {message ? <p className="myplant-subpage-status" role="status">{message}</p> : null}
    </main>
  );
}
