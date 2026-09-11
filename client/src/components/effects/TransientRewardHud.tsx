import { useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { TopNavbar } from '@/components/layout/TopNavbar';
import { UserAvatar } from '@/components/profile/UserAvatar';
import { AnimatedTitleText } from '@/components/ui/AnimatedTitleText';
import { useApp } from '@/hooks/useApp';
import { useAuth } from '@/hooks/useAuth';
import { useWalletLandingTweens } from '@/hooks/useWalletLandingTweens';
import { resolveEquippedTitle } from '@/lib/cosmetic-title';
import { resolveIdentityBorder } from '@/lib/identity-border';
import { resolveCosmeticos, xpProgressFromTotal } from '@/types';
import { hasNavbarXpBarTarget } from '@/lib/xp-bar-target-registry';
import {
  XP_EARNED_EVENT,
  XP_ORB_LANDED_EVENT,
  type XpEarnedDetail,
  type XpOrbLandedDetail,
} from '@/lib/xp-orbs';

/**
 * HUD temporário espelhando a TopNavbar quando ela não está montada (player, etc.).
 */
export function TransientRewardHud() {
  const { stats, user: appUser } = useApp();
  const { user: authUser } = useAuth();
  const user = appUser ?? authUser;
  const cosmeticos = resolveCosmeticos(user?.cosmeticos, user?.gamificacao.nivel_xp);
  const reduceMotion = Boolean(useReducedMotion());
  const [visible, setVisible] = useState(false);
  const hideTimer = useRef<number | undefined>(undefined);
  const flightRef = useRef(0);
  const wallet = useWalletLandingTweens({
    leaves: cosmeticos.moedas,
    golden: user?.gems ?? 0,
    reduceMotion,
    enabled: visible,
  });
  const [xpDisplayOffset, setXpDisplayOffset] = useState(0);
  const [xpLandPulse, setXpLandPulse] = useState(0);
  const landPulseTimer = useRef<number | undefined>(undefined);
  const landGroupTimer = useRef<number | undefined>(undefined);
  const pendingLands = useRef(0);

  useEffect(() => {
    const flashLand = () => {
      setXpLandPulse((n) => n + 1);
      if (landPulseTimer.current) window.clearTimeout(landPulseTimer.current);
      landPulseTimer.current = window.setTimeout(() => setXpLandPulse(0), 420);
    };

    const onXpEarned = (event: Event) => {
      const detail = (event as CustomEvent<XpEarnedDetail>).detail;
      const amount = detail?.amount ?? 0;
      if (amount <= 0) return;
      if (hasNavbarXpBarTarget()) return;
      if (detail?.target === 'daily-meta') return;

      flightRef.current += 1;
      flushSync(() => {
        setVisible(true);
        setXpDisplayOffset((prev) => prev - amount);
      });
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };

    const onLanded = (event: Event) => {
      const amount = (event as CustomEvent<XpOrbLandedDetail>).detail?.amount ?? 0;
      if (amount <= 0) return;
      if (hasNavbarXpBarTarget()) return;

      setXpDisplayOffset((prev) => Math.min(0, prev + amount));
      pendingLands.current += 1;
      if (landGroupTimer.current) window.clearTimeout(landGroupTimer.current);
      landGroupTimer.current = window.setTimeout(() => {
        if (pendingLands.current > 0) flashLand();
        pendingLands.current = 0;
      }, 70);

      flightRef.current = Math.max(0, flightRef.current - 1);
      if (flightRef.current === 0) {
        hideTimer.current = window.setTimeout(() => {
          setVisible(false);
          setXpDisplayOffset(0);
          setXpLandPulse(0);
        }, 900);
      }
    };

    window.addEventListener(XP_EARNED_EVENT, onXpEarned);
    window.addEventListener(XP_ORB_LANDED_EVENT, onLanded);
    return () => {
      window.removeEventListener(XP_EARNED_EVENT, onXpEarned);
      window.removeEventListener(XP_ORB_LANDED_EVENT, onLanded);
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
      if (landPulseTimer.current) window.clearTimeout(landPulseTimer.current);
      if (landGroupTimer.current) window.clearTimeout(landGroupTimer.current);
    };
  }, []);

  if (typeof document === 'undefined' || !user) return null;

  const xpTotal = (stats?.nivel_xp ?? user.gamificacao.nivel_xp ?? 0) + xpDisplayOffset;
  const { level, xpInLevel, xpToNext, isMaxLevel } = xpProgressFromTotal(xpTotal);
  const firstName = user.nome?.split(' ')[0] ?? 'Atleta';
  const identityBorder = resolveIdentityBorder(cosmeticos);
  const resolvedTitle = resolveEquippedTitle(cosmeticos.titulo_equipado);

  return createPortal(
    <AnimatePresence>
      {visible && (
        <motion.div
          className="transient-reward-hud"
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.22 }}
          aria-hidden
        >
          <TopNavbar
            userName={firstName}
            userLevel={level}
            userXp={xpInLevel}
            xpMax={xpToNext}
            isMaxLevel={isMaxLevel}
            unclaimedLevelRewards={stats?.unclaimed_level_rewards ?? 0}
            doriasAmount={wallet.leavesDisplayed}
            gemsAmount={wallet.goldenDisplayed}
            avatar={
              <UserAvatar
                nome={firstName}
                avatarUrl={user.avatar_url}
                moldura={identityBorder.moldura}
                borderLoja={identityBorder.borderLoja}
                size="sm"
                className="top-navbar__identity-avatar"
              />
            }
            userTitle={<AnimatedTitleText title={resolvedTitle} className="top-navbar__title truncate" />}
            coinsEarnedPulse={wallet.leavesPulse}
            gemsEarnedPulse={wallet.goldenPulse}
            xpLandPulse={xpLandPulse}
          />
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
