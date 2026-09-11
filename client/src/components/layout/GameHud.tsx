import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import { UserAvatar } from '@/components/profile/UserAvatar';
import { TopNavbar } from '@/components/layout/TopNavbar';
import { useApp } from '@/hooks/useApp';
import { useAuth } from '@/hooks/useAuth';
import { AnimatedTitleText } from '@/components/ui/AnimatedTitleText';
import { resolveEquippedTitle } from '@/lib/cosmetic-title';
import { resolveIdentityBorder } from '@/lib/identity-border';
import { resolveCosmeticos, xpProgressFromTotal } from '@/types';
import {
  XP_EARNED_EVENT,
  XP_ORB_LANDED_EVENT,
  type XpEarnedDetail,
  type XpOrbLandedDetail,
} from '@/lib/xp-orbs';
import { WALLET_CHANGED_EVENT, type WalletChangedDetail } from '@/lib/wallet-events';
import {
  resolveAuthoritativeWalletTarget,
  walletBalanceAtProgress,
  walletBalanceTweenDuration,
} from '@/lib/wallet-balance-animation';

export function GameHud() {
  const navigate = useNavigate();
  const { stats, user: appUser } = useApp();
  const { user: authUser } = useAuth();
  const user = appUser ?? authUser;
  const cosmeticos = resolveCosmeticos(user?.cosmeticos, user?.gamificacao.nivel_xp);
  const reduceMotion = Boolean(useReducedMotion());
  const [coinsEarnedPulse, setCoinsEarnedPulse] = useState<number | null>(null);
  const [leafBalanceOverride, setLeafBalanceOverride] = useState<number | null>(null);
  const coinsPulseTimer = useRef<number | undefined>(undefined);
  const walletQueueTimer = useRef<number | undefined>(undefined);
  const walletAnimationFrame = useRef<number | undefined>(undefined);
  const leafBalanceProp = useRef(cosmeticos.moedas);
  const leafBalanceDisplayed = useRef<number | null>(null);
  const authoritativeLeafBalance = useRef<number | null>(null);
  const pendingLeafDelta = useRef(0);
  // Segura a barra de XP no valor de ANTES do ganho (offset negativo) até as
  // bolinhas (XpOrbLayer) irem "pousando" — cada pouso devolve um pedaço via
  // XP_ORB_LANDED_EVENT, subindo a barra na ordem de chegada em vez de pular
  // direto pro total novo.
  const [xpDisplayOffset, setXpDisplayOffset] = useState(0);
  const [xpLandPulse, setXpLandPulse] = useState(0);
  const landPulseTimer = useRef<number | undefined>(undefined);
  const landGroupTimer = useRef<number | undefined>(undefined);
  const pendingLands = useRef(0);

  useEffect(() => {
    leafBalanceProp.current = cosmeticos.moedas;
    if (walletAnimationFrame.current != null || authoritativeLeafBalance.current == null) return;
    const matchesAuthoritative = authoritativeLeafBalance.current === cosmeticos.moedas;
    leafBalanceDisplayed.current = matchesAuthoritative ? null : authoritativeLeafBalance.current;
    setLeafBalanceOverride(matchesAuthoritative ? null : authoritativeLeafBalance.current);
  }, [cosmeticos.moedas]);

  useEffect(() => {
    const onCoinsEarned = (event: Event) => {
      const amount = (event as CustomEvent<{ amount: number }>).detail?.amount ?? 0;
      if (amount <= 0) return;
      if (walletAnimationFrame.current != null) {
        window.cancelAnimationFrame(walletAnimationFrame.current);
        walletAnimationFrame.current = undefined;
      }
      authoritativeLeafBalance.current = null;
      leafBalanceDisplayed.current = null;
      setLeafBalanceOverride(null);
      if (coinsPulseTimer.current) window.clearTimeout(coinsPulseTimer.current);
      setCoinsEarnedPulse(amount);
      coinsPulseTimer.current = window.setTimeout(() => setCoinsEarnedPulse(null), 2200);
    };
    window.addEventListener('abdoria:coins-earned', onCoinsEarned);
    const onWalletChanged = (event: Event) => {
      const detail = (event as CustomEvent<WalletChangedDetail>).detail;
      if (!detail || detail.currency !== 'leaves' || detail.delta === 0) return;

      if (walletAnimationFrame.current != null) {
        window.cancelAnimationFrame(walletAnimationFrame.current);
        walletAnimationFrame.current = undefined;
      }
      const from = leafBalanceDisplayed.current ?? leafBalanceProp.current;
      const target = resolveAuthoritativeWalletTarget(authoritativeLeafBalance.current, detail);
      authoritativeLeafBalance.current = target;
      const duration = walletBalanceTweenDuration(reduceMotion);
      if (duration === 0 || from === target) {
        leafBalanceDisplayed.current = target;
        setLeafBalanceOverride(target);
      } else {
        const startedAt = performance.now();
        const animate = (now: number) => {
          const progress = Math.min(1, (now - startedAt) / duration);
          const next = walletBalanceAtProgress(from, target, progress);
          leafBalanceDisplayed.current = next;
          setLeafBalanceOverride(next);
          if (progress < 1) {
            walletAnimationFrame.current = window.requestAnimationFrame(animate);
            return;
          }
          walletAnimationFrame.current = undefined;
          leafBalanceDisplayed.current = target;
          setLeafBalanceOverride(
            leafBalanceProp.current === target ? null : target,
          );
          if (leafBalanceProp.current === target) {
            leafBalanceDisplayed.current = null;
          }
        };
        walletAnimationFrame.current = window.requestAnimationFrame(animate);
      }

      pendingLeafDelta.current += detail.delta;
      if (walletQueueTimer.current) window.clearTimeout(walletQueueTimer.current);
      walletQueueTimer.current = window.setTimeout(() => {
        const delta = pendingLeafDelta.current;
        pendingLeafDelta.current = 0;
        if (coinsPulseTimer.current) window.clearTimeout(coinsPulseTimer.current);
        setCoinsEarnedPulse(delta);
        coinsPulseTimer.current = window.setTimeout(() => setCoinsEarnedPulse(null), 1800);
      }, 90);
    };
    window.addEventListener(WALLET_CHANGED_EVENT, onWalletChanged);
    return () => {
      window.removeEventListener('abdoria:coins-earned', onCoinsEarned);
      window.removeEventListener(WALLET_CHANGED_EVENT, onWalletChanged);
      if (coinsPulseTimer.current) window.clearTimeout(coinsPulseTimer.current);
      if (walletQueueTimer.current) window.clearTimeout(walletQueueTimer.current);
      if (walletAnimationFrame.current != null) {
        window.cancelAnimationFrame(walletAnimationFrame.current);
      }
    };
  }, [reduceMotion]);

  useEffect(() => {
    const flashLand = () => {
      setXpLandPulse((n) => n + 1);
      if (landPulseTimer.current) window.clearTimeout(landPulseTimer.current);
      landPulseTimer.current = window.setTimeout(() => setXpLandPulse(0), 420);
    };

    const onXpEarned = (event: Event) => {
      const detail = (event as CustomEvent<XpEarnedDetail>).detail;
      const amount = detail?.amount ?? 0;
      if (amount <= 0 || detail?.target === 'daily-meta') return;
      setXpDisplayOffset((prev) => prev - amount);
    };
    const onOrbLanded = (event: Event) => {
      const amount = (event as CustomEvent<XpOrbLandedDetail>).detail?.amount ?? 0;
      if (amount <= 0) return;
      setXpDisplayOffset((prev) => Math.min(0, prev + amount));
      // Agrupa pousos próximos numa única sequência de glow/micro-scale.
      pendingLands.current += 1;
      if (landGroupTimer.current) window.clearTimeout(landGroupTimer.current);
      landGroupTimer.current = window.setTimeout(() => {
        if (pendingLands.current > 0) flashLand();
        pendingLands.current = 0;
      }, 70);
    };
    window.addEventListener(XP_EARNED_EVENT, onXpEarned);
    window.addEventListener(XP_ORB_LANDED_EVENT, onOrbLanded);
    return () => {
      window.removeEventListener(XP_EARNED_EVENT, onXpEarned);
      window.removeEventListener(XP_ORB_LANDED_EVENT, onOrbLanded);
      if (landPulseTimer.current) window.clearTimeout(landPulseTimer.current);
      if (landGroupTimer.current) window.clearTimeout(landGroupTimer.current);
    };
  }, []);

  const xpTotal = (stats?.nivel_xp ?? user?.gamificacao.nivel_xp ?? 0) + xpDisplayOffset;
  const { level, xpInLevel, xpToNext, isMaxLevel } = xpProgressFromTotal(xpTotal);
  const firstName = user?.nome?.split(' ')[0] ?? 'Atleta';
  const identityBorder = resolveIdentityBorder(cosmeticos);
  const resolvedTitle = resolveEquippedTitle(cosmeticos.titulo_equipado);

  return (
    <TopNavbar
      userName={firstName}
      userLevel={level}
      userXp={xpInLevel}
      xpMax={xpToNext}
      isMaxLevel={isMaxLevel}
      unclaimedLevelRewards={stats?.unclaimed_level_rewards ?? 0}
      doriasAmount={leafBalanceOverride ?? cosmeticos.moedas}
      gemsAmount={user?.gems ?? 0}
      avatar={
        <UserAvatar
          nome={firstName}
          avatarUrl={user?.avatar_url}
          moldura={identityBorder.moldura}
          borderLoja={identityBorder.borderLoja}
          size="sm"
          className="top-navbar__identity-avatar"
        />
      }
      userTitle={<AnimatedTitleText title={resolvedTitle} className="top-navbar__title truncate" />}
      coinsEarnedPulse={coinsEarnedPulse}
      xpLandPulse={xpLandPulse}
      onProfileClick={() => {
        // Sem scroll-restoration global no app: sem isso, o Perfil montava
        // na MESMA posição de rolagem da página anterior, em vez de abrir
        // do topo (o esperado ao entrar numa página nova pelo avatar/nome).
        window.scrollTo(0, 0);
        navigate('/perfil');
      }}
    />
  );
}
