import { useState } from 'react';
import type { PlantBoostState } from '@shared/myplant';
import { activateMyPlantBoost } from '@/lib/api/plant';
import { MyPlantCritter } from './MyPlantCritter';

interface Props {
  boost: PlantBoostState;
  onBoost: (active: boolean) => void;
  onMessage: (message: string) => void;
  onRefresh: () => Promise<void>;
}

export function MyPlantButterfly({ boost, onBoost, onMessage, onRefresh }: Props) {
  const [busy, setBusy] = useState(false);
  if (!boost.butterfly_available) return null;
  const claim = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await activateMyPlantBoost('butterfly', crypto.randomUUID());
      if (result.status === 'butterfly_unavailable') {
        onMessage('A borboleta já voou para longe.');
      } else {
        onBoost(result.active);
        onMessage('Borboleta encontrada! +5 min de boost');
      }
      await onRefresh();
    } catch {
      onMessage('Não foi possível coletar a borboleta.');
    } finally {
      setBusy(false);
    }
  };
  return <button type="button" className="myplant-butterfly" onClick={() => void claim()} disabled={busy} aria-label="Encontrar a borboleta e ganhar cinco minutos de boost"><MyPlantCritter kind="butterfly" /><span>Boost surpresa</span></button>;
}
