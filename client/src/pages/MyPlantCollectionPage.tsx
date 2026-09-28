import { useEffect, useState } from 'react';
import { Check, Droplets, Sprout, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { PlantCollectionSnapshot } from '@shared/myplant';
import { getMyPlantCollection } from '@/lib/api/plant';
import { MyPlantScene } from '@/features/myplant/MyPlantScene';
import { PageLoader } from '@/components/ui/PageLoader';
import '@/features/myplant/myplant.css';

export function MyPlantCollectionPage() {
  const navigate = useNavigate();
  const [collection, setCollection] = useState<PlantCollectionSnapshot | null>(null);
  const [loadError, setLoadError] = useState(false);
  useEffect(() => {
    let active = true;
    void getMyPlantCollection()
      .then((data) => { if (active) setCollection(data); })
      .catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, []);

  if (!collection) {
    if (!loadError) return <PageLoader />;
    return (
      <div className="myplant-loading">
        <p>Não foi possível abrir a coleção.</p>
        <button type="button" onClick={() => navigate('/myplant')}>Fechar</button>
      </div>
    );
  }

  const plant = collection.plants.find((item) => item.equipped) ?? collection.plants[0];
  return (
    <main className="myplant-subpage">
      <header className="myplant-subpage__top">
        <div>
          <span>MyPlant</span>
          <h1>Minha coleção</h1>
        </div>
        <button type="button" className="myplant-subpage__close" onClick={() => navigate('/myplant')} aria-label="Fechar">
          <X aria-hidden />
        </button>
      </header>
      {plant ? (
        <section className="myplant-collection-hero">
          <MyPlantScene
            stage={plant.stage}
            growthDay={plant.growth_day}
            seed={plant.planted_at ?? plant.id}
            reaction="idle"
          />
          <div>
            <span><Check aria-hidden /> Equipada</span>
            <h2>{plant.name}</h2>
            <p>Broto Evolyn · Dia {plant.growth_day}</p>
          </div>
        </section>
      ) : null}
      <section className="myplant-stat-grid">
        <article>
          <Droplets aria-hidden />
          <strong>{collection.stats.total_water_ml.toLocaleString('pt-BR')} ml</strong>
          <span>água recebida</span>
        </article>
        <article>
          <Sprout aria-hidden />
          <strong>{collection.stats.days_grown}</strong>
          <span>dias de crescimento</span>
        </article>
      </section>
      <section className="myplant-panel myplant-collection-pots">
        <h2>Vasos</h2>
        {collection.pots.map((pot) => (
          <article className="myplant-choice myplant-choice--selected" key={pot.key}>
            <span className="myplant-pot-swatch" />
            <span>
              <strong>{pot.name}</strong>
              <small>{pot.equipped ? 'Equipado' : 'Disponível'}</small>
            </span>
            {pot.equipped ? <Check aria-hidden /> : null}
          </article>
        ))}
      </section>
      <p className="myplant-collection-note">
        Sua coleção mostra apenas itens que você realmente possui. Novas espécies e vasos não fazem parte desta versão.
      </p>
    </main>
  );
}
