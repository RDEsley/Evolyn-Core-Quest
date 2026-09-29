import { useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { resolvePlantStage } from '@shared/myplant';
import { Modal } from '@/components/ui/Modal';
import { resolvePlantTreeGrowth } from './tree3d/tree-growth-model';

const QUICK_DAYS = [0, 3, 6, 10, 15, 20, 25, 30] as const;

export function MyPlantTreeLab({
  isAdmin,
  realGrowthDay,
  ageLabel,
  previewDay,
  onPreviewChange,
}: {
  isAdmin: boolean;
  realGrowthDay: number;
  ageLabel: string;
  previewDay: number | null;
  onPreviewChange: (day: number | null) => void;
}) {
  const [open, setOpen] = useState(false);
  if (!isAdmin) return null;
  const selectedDay = previewDay ?? realGrowthDay;
  const stage = resolvePlantStage(selectedDay);
  const model = resolvePlantTreeGrowth(selectedDay, stage);

  return (
    <>
      <button type="button" className="myplant-tree-lab-trigger" onClick={() => setOpen(true)}>
        <SlidersHorizontal size={15} aria-hidden /> Prévia admin
      </button>
      <Modal open={open} onClose={() => setOpen(false)} variant="bare" panelClassName="myplant-tree-lab-modal" labelledBy="myplant-tree-lab-title">
        <section className="myplant-tree-lab" aria-describedby="myplant-tree-lab-description">
          <header><div><span>Ferramenta visual · sem gravação</span><h2 id="myplant-tree-lab-title">Tree Lab</h2></div><button type="button" onClick={() => setOpen(false)} aria-label="Fechar Tree Lab"><X size={20} aria-hidden /></button></header>
          <p id="myplant-tree-lab-description">A prévia muda apenas esta tela. Recompensas, água e idade real permanecem intactas.</p>
          <div className="myplant-tree-lab__current" role="status"><strong>{previewDay === null ? 'Estado real' : `Prévia admin · Dia ${selectedDay}`}</strong><span>Dia visual {selectedDay}/30 · fase {model.phase + 1} · {stage.toUpperCase()}</span><small>Idade real: {ageLabel}</small></div>
          <label htmlFor="myplant-growth-preview">Dia de crescimento visual <output>{selectedDay}</output></label>
          <input id="myplant-growth-preview" type="range" min={0} max={30} step={1} value={selectedDay} onChange={(event) => onPreviewChange(Number(event.target.value))} />
          <div className="myplant-tree-lab__chips" aria-label="Dias de prévia rápida">
            {QUICK_DAYS.map((day) => <button type="button" key={day} className={selectedDay === day ? 'is-selected' : ''} aria-pressed={selectedDay === day} onClick={() => onPreviewChange(day)}>{day}</button>)}
          </div>
          <button type="button" className="myplant-tree-lab__reset" onClick={() => onPreviewChange(null)}>Voltar ao estado real</button>
        </section>
      </Modal>
    </>
  );
}
