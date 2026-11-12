import { useEffect, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { resolvePlantStage, type PlantBoostState, type PlantGiftKind } from '@shared/myplant';
import { Modal } from '@/components/ui/Modal';
import { GameSwitch } from '@/components/ui/GameSwitch';
import { resolvePlantTreeGrowth } from './tree3d/tree-growth-model';
import { createPreviewGift, createPreviewLeaves, EMPTY_MYPLANT_QA_PREVIEW, type MyPlantQaPreview } from './myplant-qa-preview';
import { getBeeBoostRemainingMs } from './bee-boost';
import { playClick } from '@/lib/sounds';
import './myplant-tree-lab-refinement.css';

const QUICK_DAYS = [0, 3, 6, 10, 15, 20, 25, 30] as const;
const GIFT_KINDS: Array<{ kind: PlantGiftKind; label: string }> = [
  { kind: 'evolution', label: 'Presente de evolução' },
  { kind: 'watering', label: 'Presente de rega' },
  { kind: 'mega', label: 'Mega Plant' },
];

function formatRemaining(ms: number): string {
  const total = Math.ceil(ms / 1_000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function createPreviewBoostExpiry(): string {
  return new Date(Date.now() + 5 * 60_000).toISOString();
}

interface Props {
  isAdmin: boolean;
  realGrowthDay: number;
  realBoost: PlantBoostState;
  previewDay: number | null;
  onPreviewChange: (day: number | null) => void;
  preview?: MyPlantQaPreview;
  onPreviewPatch?: (patch: Partial<MyPlantQaPreview>) => void;
  onPreviewReset?: () => void;
  onPreviewModeChange?: (active: boolean) => void;
  onPreviewGiftOpen?: (kind: PlantGiftKind) => void;
  onReplayGrowth?: () => void;
  onOpenChange?: (open: boolean) => void;
}

export function MyPlantTreeLab({
  isAdmin,
  realGrowthDay,
  realBoost,
  previewDay,
  onPreviewChange,
  preview = EMPTY_MYPLANT_QA_PREVIEW,
  onPreviewPatch,
  onPreviewReset,
  onPreviewModeChange,
  onPreviewGiftOpen,
  onReplayGrowth,
  onOpenChange,
}: Props) {
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(0);
  useEffect(() => onOpenChange?.(open), [onOpenChange, open]);
  useEffect(() => {
    if (!open) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [open]);
  if (!isAdmin) return null;
  const selectedDay = previewDay ?? realGrowthDay;
  const stage = resolvePlantStage(selectedDay);
  const model = resolvePlantTreeGrowth(selectedDay, stage);
  const butterflyAvailable = preview.butterflyAvailable ?? realBoost.butterfly_available;
  const isBoostPreview = preview.beeBoostActive !== null;
  const boostRemainingMs = isBoostPreview
    ? preview.beeBoostUntil ? Math.max(0, Date.parse(preview.beeBoostUntil) - now) : 0
    : getBeeBoostRemainingMs(realBoost.boost_until);
  const boostActive = isBoostPreview ? Boolean(preview.beeBoostActive && boostRemainingMs > 0) : boostRemainingMs > 0;
  const nextButterflyCheck = preview.butterflyAvailable === null && realBoost.butterfly_next_check_at
    ? new Date(realBoost.butterfly_next_check_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : null;

  const setBeePreview = (value: string) => {
    const active = value === 'true';
    patchPreview({
      beeBoostActive: value === 'real' ? null : active,
      beeBoostUntil: value === 'real' || !active ? null : createPreviewBoostExpiry(),
    });
  };

  const patchPreview = (patch: Partial<MyPlantQaPreview>) => {
    onPreviewModeChange?.(true);
    onPreviewPatch?.(patch);
  };
  const setDay = (day: number) => {
    onPreviewModeChange?.(true);
    onPreviewChange(day);
  };
  const spawnGift = (kind: PlantGiftKind) => {
    patchPreview({ pendingGifts: [createPreviewGift(kind)] });
  };
  const spawnLeaves = (count: number, tone: 'common' | 'golden' = 'common') => {
    patchPreview({ pendingLeaves: createPreviewLeaves(count, tone) });
  };

  return (
    <>
      <button type="button" className="myplant-tree-lab-trigger" onClick={() => { playClick(); setNow(Date.now()); setOpen(true); }} aria-label="Prévia admin do MyPlant" title="Prévia admin do MyPlant">
        <SlidersHorizontal size={19} aria-hidden />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} variant="bare" overlayClassName="myplant-tree-lab-overlay" panelClassName="myplant-tree-lab-modal" labelledBy="myplant-tree-lab-title">
        <section className="myplant-tree-lab" onClickCapture={(event) => {
          const button = (event.target as HTMLElement).closest('button');
          if (button && !button.disabled && !button.dataset.sfx) playClick();
        }}>
          <header>
            <h2 id="myplant-tree-lab-title">MyPlant QA</h2>
            <button type="button" onClick={() => setOpen(false)} aria-label="Fechar laboratório MyPlant"><X size={20} aria-hidden /></button>
          </header>
          <div className="myplant-tree-lab__current" role="status">
            <span className="myplant-tree-lab__badge">{previewDay === null && !preview.pendingEvolution ? 'Real' : `Prévia · Dia ${selectedDay}`}</span>
            <span className="myplant-tree-lab__badge">Dia {selectedDay}/30 · Fase {model.phase + 1} · {stage.toUpperCase()}</span>
            {preview.pendingEvolution ? <span className="myplant-tree-lab__badge">Evolução pendente</span> : null}
          </div>

          <fieldset className="myplant-tree-lab__group">
            <legend>Crescimento</legend>
            <label htmlFor="myplant-growth-preview">Dia de crescimento visual <output>{selectedDay}</output></label>
            <input id="myplant-growth-preview" type="range" min={0} max={30} step={1} value={selectedDay} onChange={(event) => setDay(Number(event.target.value))} />
            <div className="myplant-tree-lab__chips" aria-label="Dias de prévia rápida">
              {QUICK_DAYS.map((day) => <button type="button" key={day} className={selectedDay === day ? 'is-selected' : ''} aria-pressed={selectedDay === day} onClick={() => setDay(day)}>{day}</button>)}
            </div>
            <div className="myplant-tree-lab__switch"><span>Marcar evolução pendente</span><GameSwitch checked={preview.pendingEvolution} onCheckedChange={(checked) => patchPreview({ pendingEvolution: checked })} ariaLabel="Marcar evolução pendente" /></div>
            <button type="button" data-sfx="event" className="myplant-tree-lab__secondary" onClick={() => { onPreviewModeChange?.(true); onReplayGrowth?.(); }}>Reproduzir prévia de evolução</button>
          </fieldset>

          <fieldset className="myplant-tree-lab__group">
            <legend>Cena e aparência</legend>
            <label>Período do jardim
              <select className="game-select" value={preview.gardenTime ?? 'real'} onChange={(event) => patchPreview({ gardenTime: event.target.value === 'real' ? null : event.target.value as MyPlantQaPreview['gardenTime'] })}>
                <option value="real">Horário atual</option><option value="morning">Manhã</option><option value="day">Dia</option><option value="sunset">Pôr do sol</option><option value="night">Noite</option>
              </select>
            </label>
            <label>Tema da árvore
              <select className="game-select" value={preview.theme ?? 'real'} onChange={(event) => patchPreview({ theme: event.target.value === 'real' ? null : event.target.value as MyPlantQaPreview['theme'] })}>
                <option value="real">Tema atual</option><option value="default">Padrão</option><option value="summer">Verão</option>
              </select>
            </label>
            <label>Tronco
              <select className="game-select" value={preview.appearance.tree_skin_id ?? 'real'} onChange={(event) => patchPreview({ appearance: { tree_skin_id: event.target.value === 'real' ? undefined : event.target.value } })}>
                <option value="real">Aparência equipada</option><option value="default">Clássico</option><option value="myplant_tree_ancient">Antigo</option>
              </select>
            </label>
            <label>Folhas
              <select className="game-select" value={preview.appearance.leaf_skin_id ?? 'real'} onChange={(event) => patchPreview({ appearance: { leaf_skin_id: event.target.value === 'real' ? undefined : event.target.value } })}>
                <option value="real">Aparência equipada</option><option value="default">Verdes</option><option value="myplant_leaves_autumn">Outono</option>
              </select>
            </label>
            <label>Solo e grama
              <select className="game-select" value={preview.appearance.ground_skin_id ?? 'real'} onChange={(event) => patchPreview({ appearance: { ground_skin_id: event.target.value === 'real' ? undefined : event.target.value } })}>
                <option value="real">Aparência equipada</option><option value="default">Prado</option><option value="myplant_ground_bloom">Flores</option>
              </select>
            </label>
            <label>Hidratação visual
              <select className="game-select" value={preview.hydrationProgress === null ? 'real' : String(preview.hydrationProgress)} onChange={(event) => patchPreview({ hydrationProgress: event.target.value === 'real' ? null : Number(event.target.value) })}>
                <option value="real">Estado atual</option><option value="0">Vazia</option><option value="0.25">25%</option><option value="0.5">50%</option><option value="1">Completa</option>
              </select>
            </label>
            <label>Fala da árvore
              <select className="game-select" value={preview.phraseBubble === null ? 'real' : String(preview.phraseBubble)} onChange={(event) => patchPreview({ phraseBubble: event.target.value === 'real' ? null : event.target.value === 'true' })}>
                <option value="real">Comportamento atual</option><option value="true">Mostrar balão</option><option value="false">Ocultar balão</option>
              </select>
            </label>
          </fieldset>

          <fieldset className="myplant-tree-lab__group">
            <legend>Personagens</legend>
            <label>Boost da abelha
              <select className="game-select" value={preview.beeBoostActive === null ? 'real' : String(preview.beeBoostActive)} onChange={(event) => setBeePreview(event.target.value)}>
                <option value="real">Estado atual</option><option value="true">Ativo</option><option value="false">Inativo</option>
              </select>
            </label>
            <label>Borboleta
              <span className="myplant-tree-lab__actions">
                <button type="button" aria-label="Usar disponibilidade real da borboleta" aria-pressed={preview.butterflyAvailable === null} onClick={() => patchPreview({ butterflyAvailable: null, butterflyPreviewCollected: false })}>Estado real</button>
                <button type="button" aria-label="Mostrar borboleta de preview" aria-pressed={preview.butterflyAvailable === true} onClick={() => patchPreview({ butterflyAvailable: true, butterflyPreviewCollected: false })}>Mostrar preview</button>
                <button type="button" aria-label="Ocultar borboleta de preview" aria-pressed={preview.butterflyAvailable === false && !preview.butterflyPreviewCollected} onClick={() => patchPreview({ butterflyAvailable: false, butterflyPreviewCollected: false })}>Ocultar preview</button>
              </span>
            </label>
            <div className="myplant-tree-lab__current" role="status" aria-live="polite">
              <span className="myplant-tree-lab__badge">Borboleta: {preview.butterflyAvailable === null ? butterflyAvailable ? 'disponível' : 'oculta' : preview.butterflyPreviewCollected ? 'coletada no preview' : butterflyAvailable ? 'preview disponível' : 'preview oculta'}</span>
              <span className="myplant-tree-lab__badge">Boost: {boostActive ? 'ativo' : 'inativo'}</span>
              {preview.beeBoostUntil && boostRemainingMs > 0 ? <span className="myplant-tree-lab__badge">Tempo restante: {formatRemaining(boostRemainingMs)}</span> : null}
              {nextButterflyCheck ? <span className="myplant-tree-lab__badge">Próxima checagem: {nextButterflyCheck}</span> : null}
            </div>
          </fieldset>

          <fieldset className="myplant-tree-lab__group">
            <legend>Folhas <span className="myplant-tree-lab__preview-badge">Preview</span></legend>
            <div className="myplant-tree-lab__actions">
              <button type="button" onClick={() => spawnLeaves(1)}>1 Folha</button>
              <button type="button" onClick={() => spawnLeaves(1, 'golden')}>1 Folha dourada</button>
              <button type="button" onClick={() => spawnLeaves(25)}>25 Folhas</button>
              <button type="button" onClick={() => spawnLeaves(50)}>50 Folhas</button>
              <button type="button" onClick={() => spawnLeaves(100)}>Encher chão · 100</button>
              <button type="button" onClick={() => patchPreview({ pendingLeaves: [] })}>Limpar chão</button>
            </div>
            <small className="myplant-tree-lab__preview-badge">{preview.pendingLeaves === null ? 'Real' : `Preview · ${preview.pendingLeaves.length}`}</small>
          </fieldset>

          <fieldset className="myplant-tree-lab__group">
            <legend>Presentes <span className="myplant-tree-lab__preview-badge">Preview</span></legend>
            <div className="myplant-tree-lab__actions">
              {GIFT_KINDS.map(({ kind, label }) => <button type="button" key={kind} onClick={() => spawnGift(kind)}>{label}</button>)}
              <button type="button" onClick={() => patchPreview({ pendingGifts: [] })}>Remover presentes</button>
            </div>
            <div className="myplant-tree-lab__actions">
              {GIFT_KINDS.map(({ kind, label }) => <button type="button" key={kind} className="is-secondary" onClick={() => { patchPreview({ pendingGifts: [createPreviewGift(kind)] }); onPreviewGiftOpen?.(kind); }}>Ver recibo: {label}</button>)}
            </div>
            <small className="myplant-tree-lab__preview-badge">{preview.pendingGifts === null ? 'Real' : `Preview · ${preview.pendingGifts.length}`}</small>
          </fieldset>

          <button type="button" className="myplant-tree-lab__reset" onClick={() => { onPreviewChange(null); onPreviewReset?.(); onPreviewModeChange?.(false); }}>Voltar ao estado real</button>
        </section>
      </Modal>
    </>
  );
}
