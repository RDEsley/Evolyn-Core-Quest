import { useState } from 'react';
import type { PlantBoostState } from '@shared/myplant';
import { LottieView } from '@/components/ui/LottieView';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { activateMyPlantBoost } from '@/lib/api/plant';
import { MYPLANT_BUTTERFLY_LOTTIE } from './myplant-assets';

interface Props {
  boost: PlantBoostState;
  onBoost: (active: boolean) => void;
  onMessage: (message: string) => void;
  onRefresh: () => Promise<void>;
}

export function MyPlantButterfly({ boost, onBoost, onMessage, onRefresh }: Props) {
  const data = useLottieAsset(MYPLANT_BUTTERFLY_LOTTIE, true);
  const [busy, setBusy] = useState(false);
  if (!boost.butterfly_available || !data) return null;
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
  return <button type="button" className="myplant-butterfly" onClick={() => void claim()} disabled={busy} aria-label="Encontrar a borboleta e ganhar cinco minutos de boost"><LottieView data={data} loop speed={0.9} contain /><span>Boost surpresa</span></button>;
}
