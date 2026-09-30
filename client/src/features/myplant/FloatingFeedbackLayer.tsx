import { useEffect } from 'react';
import { CircleAlert, Droplets, Gift, Info, Leaf, Sprout } from 'lucide-react';
import {
  FLOATING_FEEDBACK_MS,
  type FloatingFeedbackItem,
  type FloatingFeedbackKind,
} from './floating-feedback';

const ICONS: Record<FloatingFeedbackKind, typeof Leaf> = {
  water: Droplets,
  leaves: Leaf,
  growth: Sprout,
  reward: Gift,
  info: Info,
  error: CircleAlert,
};

function FloatingToast({
  item,
  index,
  onExpire,
}: {
  item: FloatingFeedbackItem;
  index: number;
  onExpire: (id: string) => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(() => onExpire(item.id), FLOATING_FEEDBACK_MS);
    return () => window.clearTimeout(timer);
  }, [item.id, onExpire]);

  const Icon = ICONS[item.kind] ?? Info;
  const waterOnly = item.kind === 'water';
  return (
    <div
      className={`myplant-float-toast myplant-float-toast--${item.kind}`}
      style={{ '--float-i': index } as React.CSSProperties}
      role="status"
    >
      {waterOnly ? null : <Icon size={15} aria-hidden />}
      <span>{item.text}</span>
    </div>
  );
}

interface Props {
  items: FloatingFeedbackItem[];
  onExpire: (id: string) => void;
}

export function FloatingFeedbackLayer({ items, onExpire }: Props) {
  if (items.length === 0) return null;
  return (
    <div className="myplant-float-layer" aria-live="polite">
      {items.map((item, index) => (
        <FloatingToast key={item.id} item={item} index={index} onExpire={onExpire} />
      ))}
    </div>
  );
}
