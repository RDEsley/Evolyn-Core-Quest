import { resolveFoodEmoji, FOOD_EMOJI_FALLBACK } from '@shared/nutrition';

/** Emoji decorativo (aria-hidden) — o nome acessível fica no texto ao lado. */
export function FoodEmojiMark({
  emoji,
  name,
  name_fold,
  className,
}: {
  emoji?: string | null;
  name?: string | null;
  name_fold?: string | null;
  className?: string;
}) {
  const resolved = resolveFoodEmoji({ emoji, name, name_fold }) || FOOD_EMOJI_FALLBACK;
  return (
    <span className={className ? `food-emoji ${className}` : 'food-emoji'} aria-hidden="true">
      {resolved}
    </span>
  );
}
