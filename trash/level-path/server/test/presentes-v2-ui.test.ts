import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const nextUp = readFileSync(
  new URL('../../client/src/features/home/NextUp.tsx', import.meta.url),
  'utf8',
);
const activities = readFileSync(
  new URL('../../client/src/pages/ActivitiesPage.tsx', import.meta.url),
  'utf8',
);
const overlay = readFileSync(
  new URL('../../client/src/components/effects/DailyGiftOverlay.tsx', import.meta.url),
  'utf8',
);
const caminho = readFileSync(
  new URL('../../client/src/features/home/HomeCaminhoSection.tsx', import.meta.url),
  'utf8',
);

describe('Home gift navigation', () => {
  it('does not claim or open overlay from Home', () => {
    expect(nextUp).toContain('/atividades?focus=presente-diario');
    expect(nextUp).toContain('Ir até o presente');
    expect(nextUp).not.toContain('requestDailyGiftOpen');
    expect(nextUp).not.toContain('requestGiftOpen');
    expect(nextUp).not.toContain('claimDailyGift');
  });

  it('Activities focuses the real gift icon without auto-open', () => {
    expect(activities).toContain("DAILY_GIFT_FOCUS = 'presente-diario'");
    expect(activities).toContain('focusDailyGift');
    expect(activities).not.toContain('requestDailyGiftOpen');
  });
});

describe('Daily gift XP reveal', () => {
  it('prioritizes xp amount over type and shows floating +N from server amount', () => {
    expect(overlay).toContain('(reward.xp ?? 0) > 0');
    expect(overlay).toContain('rewardNumericAmount');
    expect(overlay).toContain('FloatingRewardAmount');
    expect(overlay).toContain('rewardStaticLabel');
  });
});

describe('Home Caminho card', () => {
  it('makes the whole card one current-level link with a decorative CTA', () => {
    expect(caminho.match(/<Link\b/g)).toHaveLength(1);
    expect(caminho.match(/<\/Link>/g)).toHaveLength(1);
    expect(caminho).toContain('to="/progresso/niveis"');
    expect(caminho).toContain('state={{ focusLevel: currentLevel }}');
    expect(caminho).toContain('className="home-caminho"');
    expect(caminho).toMatch(/<span className="home-caminho__cta">[\s\S]*?<\/span>/);
    expect(caminho).not.toMatch(/<(?:button|a|NavLink|GameButton)\b/);
    expect(caminho).not.toContain('Ver caminho');
  });
});
