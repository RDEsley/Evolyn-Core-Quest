import { useEffect, useState } from 'react';
import { Check, MessageCircle, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { PlantHomeSnapshot } from '@shared/myplant';
import { getMyPlantHome, renameMyPlant } from '@/lib/api/plant';
import { MyPlantScene } from '@/features/myplant/MyPlantScene';
import { MyPlantLoader } from '@/features/myplant/MyPlantLoader';
import {
  PLANT_SPEECH_MAX_CHARS,
  PLANT_SPEECH_MAX_LINES,
  canPlantSpeak,
  loadPlantSpeechLines,
  updatePlantSpeechLine,
} from '@/features/myplant/plant-speech';
import '@/features/myplant/myplant.css';

type Tab = 'plant' | 'pot' | 'scene' | 'details';

export function MyPlantCustomizePage() {
  const navigate = useNavigate();
  const [snapshot, setSnapshot] = useState<PlantHomeSnapshot | null>(null);
  const [tab, setTab] = useState<Tab>('details');
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [speechLines, setSpeechLines] = useState(() => loadPlantSpeechLines());
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draftLine, setDraftLine] = useState('');

  useEffect(() => {
    let active = true;
    void getMyPlantHome().then((data) => {
      if (!active) return;
      setSnapshot(data); setName(data.display_name);
    }).catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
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
      setSnapshot({ ...snapshot, display_name: result.name });
      setName(result.name);
      setMessage('Nome salvo.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Não foi possível salvar.'); }
    finally { setSaving(false); }
  };

  const beginEditSpeech = (index: number) => {
    setEditingIndex(index);
    setDraftLine(speechLines[index] ?? '');
  };

  const saveSpeechEdit = () => {
    if (editingIndex === null) return;
    try {
      const next = updatePlantSpeechLine(editingIndex, draftLine, speechLines);
      setSpeechLines(next);
      setEditingIndex(null);
      setDraftLine('');
      setMessage('Fala atualizada.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível salvar a fala.');
    }
  };

  if (!snapshot) {
    if (!loadError) return <MyPlantLoader label="Abrindo a personalização…" />;
    return (
      <div className="myplant-loading">
        <p>Não foi possível abrir a personalização.</p>
        <button type="button" onClick={() => navigate('/myplant')}>Fechar</button>
      </div>
    );
  }

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'details', label: 'Detalhes' },
    { id: 'plant', label: 'Planta' },
    { id: 'pot', label: 'Vaso' },
    { id: 'scene', label: 'Cenário' },
  ];
  const speechUnlocked = canPlantSpeak(snapshot.stage);

  return (
    <main className="myplant-subpage">
      <header className="myplant-subpage__top">
        <div>
          <span>MyPlant</span>
          <h1>Personalizar</h1>
        </div>
        <button type="button" className="myplant-subpage__close" onClick={() => navigate('/myplant')} aria-label="Fechar">
          <X aria-hidden />
        </button>
      </header>
      <div className="myplant-custom-preview">
        <MyPlantScene stage={snapshot.stage} reaction="idle" />
      </div>
      <nav className="myplant-tabs" aria-label="Categorias de personalização">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-current={tab === item.id ? 'page' : undefined}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      <section className="myplant-choice-list">
        {tab === 'plant' ? (
          <article className="myplant-choice myplant-choice--selected">
            <span className="myplant-choice__icon myplant-choice__icon--plant" aria-hidden />
            <span><strong>Broto Evolyn</strong><small>Sua única planta, crescendo com você.</small></span>
            <Check aria-hidden />
          </article>
        ) : null}
        {tab === 'pot' ? (
          <article className="myplant-choice myplant-choice--selected">
            <span className="myplant-pot-swatch" />
            <span><strong>Vaso natural</strong><small>Equipado</small></span>
            <Check aria-hidden />
          </article>
        ) : null}
        {tab === 'scene' ? (
          <article className="myplant-choice myplant-choice--selected">
            <span className="myplant-scene-swatch" />
            <span><strong>Jardim Evolyn</strong><small>Muda com o horário do dia.</small></span>
            <Check aria-hidden />
          </article>
        ) : null}
        {tab === 'details' ? (
          <>
            <div className="myplant-name-form">
              <label htmlFor="plant-name">Nome da planta</label>
              <input id="plant-name" value={name} maxLength={24} onChange={(event) => setName(event.target.value)} />
              <small>2 a 24 caracteres. Letras, números, espaços, ponto, hífen e apóstrofo.</small>
              <button type="button" disabled={saving || name.trim() === snapshot.display_name} onClick={() => void saveName()}>
                {saving ? 'Salvando…' : 'Salvar nome'}
              </button>
              {message ? <p role="status">{message}</p> : null}
            </div>
            <section className="myplant-speech-panel" aria-label="Falas da plantinha">
              <header className="myplant-speech-panel__head">
                <MessageCircle aria-hidden strokeWidth={2.5} />
                <div>
                  <strong>Falas da plantinha</strong>
                  <small>Regue a planta para ela falar{speechUnlocked ? '' : ' (a partir do estágio D3)'}</small>
                </div>
              </header>
              <ul className="myplant-speech-panel__list">
                {speechLines.slice(0, PLANT_SPEECH_MAX_LINES).map((line, index) => (
                  <li key={`speech-${index}`}>
                    {editingIndex === index ? (
                      <div className="myplant-speech-panel__edit">
                        <input
                          value={draftLine}
                          maxLength={PLANT_SPEECH_MAX_CHARS}
                          aria-label={`Editar fala ${index + 1}`}
                          onChange={(event) => setDraftLine(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') saveSpeechEdit();
                            if (event.key === 'Escape') {
                              setEditingIndex(null);
                              setDraftLine('');
                            }
                          }}
                          autoFocus
                        />
                        <small>{draftLine.trim().length}/{PLANT_SPEECH_MAX_CHARS}</small>
                        <button type="button" onClick={saveSpeechEdit}>Salvar</button>
                        <button
                          type="button"
                          className="is-ghost"
                          onClick={() => {
                            setEditingIndex(null);
                            setDraftLine('');
                          }}
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button type="button" className="myplant-speech-panel__row" onClick={() => beginEditSpeech(index)}>
                        <span>“{line}”</span>
                        <small>Editar</small>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          </>
        ) : null}
      </section>
    </main>
  );
}
