import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Gift } from 'lucide-react';
import { GameLeafIcon, GoldenLeafIcon } from '@/components/ui/CurrencyIcon';
import { formatWalletAmount } from '@/lib/format-wallet-amount';
import { resolveBannerAppearance } from '@/lib/banner-appearance';
import {
  registerXpBarTarget,
  XP_BAR_TARGET_PRIORITY,
} from '@/lib/xp-bar-target-registry';

export interface TopNavbarProps {
  userName: string;
  userLevel: number;
  userXp: number;
  xpMax: number;
  isMaxLevel?: boolean;
  unclaimedLevelRewards?: number;
  doriasAmount: number;
  /** Folhas douradas na UI; o contrato interno permanece `gemsAmount` por compatibilidade. */
  gemsAmount?: number;
  avatarUrl?: string | null;
  /** Equipped profile banner; default preserves the standard navbar. */
  bannerId?: string | null;
  /** Sobrescreve avatarUrl quando presente (ex.: CosmeticAvatar). */
  avatar?: ReactNode;
  /** Nó pronto (ex.: <AnimatedTitleText>) — já traz sua própria classe/animação. */
  userTitle?: ReactNode;
  coinsEarnedPulse?: number | null;
  /** Pulso +N nas Folhas douradas (pouso / wallet-changed). */
  gemsEarnedPulse?: number | null;
  /** Incrementa a cada grupo de pousos de XP orbs — dispara glow/micro-scale. */
  xpLandPulse?: number;
  onProfileClick?: () => void;
  /** Ações extras à direita (legado — inbox saiu da navbar). */
  actions?: ReactNode;
}

interface ResourcePillProps {
  icon: ReactNode;
  amount: number;
  label: string;
  pulse?: number | null;
  tone: 'leaf' | 'golden';
}

function ResourcePill({ icon, amount, label, pulse, tone }: ResourcePillProps) {
  const pillRef = useRef<HTMLDivElement>(null);
  const reduceMotion = Boolean(useReducedMotion());

  useEffect(() => {
    const onPulse = (event: Event) => {
      const detail = (event as CustomEvent<{ amount?: number; tone?: string }>).detail;
      // Sem tone no detail: só a pill de Folhas (legado leaf-pulse). Com tone: match estrito.
      const eventTone = detail?.tone ?? (event.type === 'evolyn:leaf-pulse' ? 'leaf' : undefined);
      if (eventTone !== tone) return;
      const el = pillRef.current;
      if (!el || reduceMotion) return;
      el.classList.remove('top-navbar__pill--leaf-hit');
      void el.offsetWidth;
      el.classList.add('top-navbar__pill--leaf-hit');
    };
    window.addEventListener('evolyn:leaf-pulse', onPulse);
    window.addEventListener('evolyn:leaf-flight-landed', onPulse);
    return () => {
      window.removeEventListener('evolyn:leaf-pulse', onPulse);
      window.removeEventListener('evolyn:leaf-flight-landed', onPulse);
    };
  }, [reduceMotion, tone]);

  return (
    <div
      ref={pillRef}
      className={`top-navbar__pill top-navbar__pill--${tone}`}
      role="group"
      aria-label={`${formatWalletAmount(amount)} ${label}`}
      {...(tone === 'leaf'
        ? { 'data-leaf-target': '' }
        : tone === 'golden'
          ? { 'data-golden-leaf-target': '' }
          : {})}
    >
      <div className="top-navbar__pill-icon" aria-hidden>
        {icon}
      </div>
      <span className="top-navbar__pill-value">{formatWalletAmount(amount)}</span>
      <AnimatePresence mode="popLayout">
        {pulse != null && pulse !== 0 && (
          <motion.span
            key={`${pulse}-${amount}`}
            className={`top-navbar__pill-pulse${pulse < 0 ? ' top-navbar__pill-pulse--spend' : ''}`}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: reduceMotion ? 0 : -8 }}
            exit={{ opacity: 0, y: reduceMotion ? 0 : -16 }}
          >
            {pulse > 0 ? '+' : ''}{pulse}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}

export function TopNavbar({
  userName,
  userLevel,
  userXp,
  xpMax,
  isMaxLevel = false,
  unclaimedLevelRewards = 0,
  doriasAmount,
  gemsAmount = 0,
  avatarUrl,
  bannerId,
  avatar,
  userTitle,
  coinsEarnedPulse,
  gemsEarnedPulse,
  xpLandPulse = 0,
  onProfileClick,
  actions,
}: TopNavbarProps) {
  const xpPct = isMaxLevel ? 100 : xpMax > 0 ? Math.min(100, (userXp / xpMax) * 100) : 0;
  const banner = resolveBannerAppearance(bannerId);
  const reduceMotion = Boolean(useReducedMotion());
  const xpTrackRef = useRef<HTMLDivElement>(null);

  useEffect(() => registerXpBarTarget(xpTrackRef.current, XP_BAR_TARGET_PRIORITY.navbar), []);

  const avatarNode =
    avatar ??
    (avatarUrl ? (
      <img src={avatarUrl} alt="" className="top-navbar__avatar-img" />
    ) : (
      <span className="top-navbar__avatar-fallback">{userName.charAt(0).toUpperCase()}</span>
    ));

  const landClass =
    xpLandPulse > 0
      ? reduceMotion
        ? ' top-navbar__xp-track--land-glow'
        : ' top-navbar__xp-track--land'
      : '';

  return (
    <header className={`top-navbar fixed top-0 right-0 left-0 z-50 md:left-64${banner.isDefault ? '' : ` top-navbar--skinned ${banner.className}`}`}>
      <div className="top-navbar__inner flex items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
        <button
          type="button"
          className="top-navbar__profile flex min-w-0 flex-1 items-center gap-2.5 text-left sm:gap-3"
          onClick={onProfileClick}
          aria-label={
            unclaimedLevelRewards > 0
              ? `Ver perfil. ${unclaimedLevelRewards} recompensas de nível disponíveis.`
              : 'Ver perfil'
          }
        >
          <div className="top-navbar__avatar-wrap shrink-0">
            <div className="top-navbar__avatar">{avatarNode}</div>
            <span className="top-navbar__level-badge" aria-label={`Nível ${userLevel}`}>
              {userLevel}
            </span>
            {unclaimedLevelRewards > 0 && (
              <span className="top-navbar__level-reward" aria-hidden>
                <Gift size={10} strokeWidth={2.8} aria-hidden />
              </span>
            )}
          </div>

          <div className="top-navbar__identity min-w-0 flex-1">
            {userTitle}
            <span className="top-navbar__name truncate">{userName}</span>
            <div
              ref={xpTrackRef}
              className={`top-navbar__xp-track${landClass}`}
              data-xp-bar-target
              role="progressbar"
              aria-valuenow={userXp}
              aria-valuemin={0}
              aria-valuemax={isMaxLevel ? undefined : xpMax}
              aria-label={isMaxLevel ? `Nível ${userLevel}, máximo` : `XP ${userXp} de ${xpMax}`}
            >
              <div className="top-navbar__xp-fill" style={{ width: `${xpPct}%` }} />
            </div>
          </div>
        </button>

        <div className="top-navbar__resources flex shrink-0 items-center gap-2.5 sm:gap-3">
          <ResourcePill
            icon={<GameLeafIcon size={22} />}
            amount={doriasAmount}
            label="Folhas"
            pulse={coinsEarnedPulse}
            tone="leaf"
          />
          <ResourcePill
            icon={<GoldenLeafIcon size={21} />}
            amount={gemsAmount}
            label="Folhas douradas"
            pulse={gemsEarnedPulse}
            tone="golden"
          />
          {actions}
        </div>
      </div>
    </header>
  );
}
