import { Leaf, Pause, Sparkles } from 'lucide-react';
import type { PlantHomeSnapshot } from '@shared/myplant';
import { formatPlantProductionRate } from './plant-production';

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

/** A taxa vem da espécie real; skins e dias de cuidado não inventam bônus. */
export function MyPlantProductionCard({ snapshot, boostActive }: { snapshot: PlantHomeSnapshot; boostActive: boolean }) {
  const production = snapshot.production;
  if (!production || !Number.isFinite(production.base_leaves_per_day) || production.base_leaves_per_day < 0) return null;
  const count = Math.max(0, Number(snapshot.passive.accrued_total) || 0);
  const cap = Math.max(1, Number(snapshot.passive.cap) || 1);
  const full = count >= cap;
  const multiplier = boostActive ? snapshot.boost.multiplier : 1;
  const base = formatPlantProductionRate(production.base_leaves_per_day);
  const rate = formatPlantProductionRate(full ? 0 : production.base_leaves_per_day * multiplier);
  const fill = Math.min(100, Math.max(0, count / cap * 100));

  return (
    <section className={`myplant-production${full ? ' myplant-production--full' : ''}`} aria-labelledby="myplant-production-title">
      <div className="myplant-production__heading">
        <span className="myplant-production__icon" aria-hidden><Leaf strokeWidth={2.5} /></span>
        <div><h2 id="myplant-production-title">Status da árvore</h2><p>{production.species_name}</p></div>
        {full ? <span className="myplant-production__badge"><Pause size={12} aria-hidden />Cheio</span>
          : boostActive ? <span className="myplant-production__badge"><Sparkles size={12} aria-hidden />{multiplier}× Boost</span> : null}
      </div>
      <div className="myplant-production__stats">
        <div className="myplant-production__rate"><strong>{rate.value}<small>{rate.unit}</small></strong><span>Folhas geradas no jardim</span></div>
        <div className="myplant-production__capacity"><span>No chão</span><strong>{count}<small>/{cap}</small></strong></div>
      </div>
      <div className="myplant-production__track" role="meter" aria-label="Capacidade de folhas no chão" aria-valuemin={0} aria-valuemax={cap} aria-valuenow={Math.min(count, cap)}><span style={{ width: `${fill}%` }} /></div>
      <p className="myplant-production__note">{full ? 'Colha as folhas para retomar a produção.' : `Taxa base: ${base.value}${base.unit} · ${number.format(production.base_leaves_per_day)} por dia.`}</p>
    </section>
  );
}
