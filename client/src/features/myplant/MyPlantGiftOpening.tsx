import { useEffect, useState } from 'react';
import { Gift, X } from 'lucide-react';
import type { PlantGiftKind } from '@shared/myplant';
import { GameLeafIcon, GoldenLeafIcon } from '@/components/ui/CurrencyIcon';
import { LottieView } from '@/components/ui/LottieView';
import { Modal } from '@/components/ui/Modal';
import { useLottieAsset } from '@/hooks/useLottieAsset';

const GIFT_LOTTIE_URL = '/assets/Gift.json';

interface Receipt {
  kind: PlantGiftKind;
  leaves: number;
  goldenLeaves: number;
  preview?: boolean;
}

export function MyPlantGiftOpening({ receipt, onClose }: { receipt: Receipt | null; onClose: () => void }) {
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const animation = useLottieAsset(GIFT_LOTTIE_URL, receipt !== null && !reducedMotion);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(query.matches);
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  const title = receipt?.kind === 'mega' ? 'Mega Gift aberto!' : 'Presente aberto!';
  const hasReward = (receipt?.leaves ?? 0) > 0 || (receipt?.goldenLeaves ?? 0) > 0;

  return (
    <Modal open={receipt !== null} onClose={onClose} labelledBy="myplant-gift-title" panelClassName="myplant-gift-modal">
      {receipt ? (
        <section className="myplant-gift-opening" aria-describedby="myplant-gift-description">
          <button type="button" className="myplant-gift-opening__close" onClick={onClose} aria-label="Fechar recibo do presente">
            <X size={19} aria-hidden="true" />
          </button>
          <div className="myplant-gift-opening__animation" aria-hidden="true">
            {animation && !reducedMotion ? <LottieView data={animation} loop={false} contain /> : <Gift size={48} />}
          </div>
          <p className="myplant-gift-opening__eyebrow">{receipt.preview ? 'Prévia local · sem gravação' : 'Recompensa confirmada'}</p>
          <h2 id="myplant-gift-title">{title}</h2>
          <p id="myplant-gift-description" className="myplant-gift-opening__description">
            {receipt.preview
              ? 'Este recibo é apenas visual. Nenhum saldo foi alterado.'
              : hasReward ? 'O conteúdo já foi adicionado à sua carteira.' : 'Este presente não tinha itens para creditar.'}
          </p>
          {hasReward ? (
            <div className="myplant-gift-opening__rewards" aria-live="polite">
              {receipt.leaves > 0 ? <span><GameLeafIcon size={20} aria-hidden /> +{receipt.leaves} Folhas</span> : null}
              {receipt.goldenLeaves > 0 ? <span><GoldenLeafIcon size={20} aria-hidden /> +{receipt.goldenLeaves} Folhas douradas</span> : null}
            </div>
          ) : null}
          <button type="button" className="myplant-gift-opening__action" onClick={onClose}>Continuar cuidando</button>
        </section>
      ) : null}
    </Modal>
  );
}
