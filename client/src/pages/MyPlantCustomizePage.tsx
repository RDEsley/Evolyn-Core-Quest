import { useEffect, useState } from 'react';
import { Check, Sprout, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { PlantHomeSnapshot } from '@shared/myplant';
import { getMyPlantHome, renameMyPlant } from '@/lib/api/plant';
import { MyPlantScene } from '@/features/myplant/MyPlantScene';
import { PageLoader } from '@/components/ui/PageLoader';
import '@/features/myplant/myplant.css';

export function MyPlantCustomizePage() {
  const navigate = useNavigate();
  const [snapshot, setSnapshot] = useState<PlantHomeSnapshot | null>(null);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let active = true;
    void getMyPlantHome()
      .then((data) => {
        if (!active) return;
        setSnapshot(data);
        setName(data.display_name);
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
    const timer = window.setTimeout(() => setMessage(null), 1_800);
    return () => window.clearTimeout(timer);
  }, [message]);

  const saveName = async () => {
    if (!snapshot || saving) return;
    setSaving(true);
    try {
      const result = await renameMyPlant(snapshot.plant_id, name);
      setSnapshot((current) => current ? { ...current, display_name: result.name } : current);
      setName(result.name);
      setMessage('Nome salvo.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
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

  return (
    <main className="myplant-subpage">
      <header className="myplant-subpage__top">
        <div>
          <span>MyPlant</span>
          <h1>Personalizar árvore</h1>
        </div>
        <button type="button" className="myplant-subpage__close" onClick={() => navigate('/myplant')} aria-label="Fechar">
          <X aria-hidden />
        </button>
      </header>
      <div className="myplant-custom-preview">
        <MyPlantScene
          stage={snapshot.stage}
          growthDay={snapshot.growth_day}
          seed={snapshot.planted_at ?? snapshot.plant_id}
          reaction="idle"
        />
      </div>
      <section className="myplant-name-form" aria-labelledby="myplant-name-title">
        <div className="myplant-name-form__intro">
          <Sprout size={19} aria-hidden />
          <div>
            <h2 id="myplant-name-title">Nome da sua árvore</h2>
            <p>A aparência cresce com a sua jornada de 30 dias.</p>
          </div>
        </div>
        <label htmlFor="plant-name">Nome</label>
        <input id="plant-name" value={name} maxLength={24} onChange={(event) => setName(event.target.value)} />
        <small>2 a 24 caracteres. Letras, números, espaços, ponto, hífen e apóstrofo.</small>
        <button type="button" disabled={saving || name.trim() === snapshot.display_name} onClick={() => void saveName()}>
          <Check size={16} aria-hidden /> {saving ? 'Salvando…' : 'Salvar nome'}
        </button>
        {message ? <p role="status">{message}</p> : null}
      </section>
    </main>
  );
}
