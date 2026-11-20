import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import { TopNavbar } from '@/components/layout/TopNavbar';
import { useApp } from '@/hooks/useApp';
import { useAuth } from '@/hooks/useAuth';
import { useWalletLandingTweens } from '@/hooks/useWalletLandingTweens';
import { resolveCosmeticos, xpProgressFromTotal } from '@/types';
import {
  XP_EARNED_EVENT,
  XP_ORB_LANDED_EVENT,
  type XpEarnedDetail,
  type XpOrbLandedDetail,
} from '@/lib/xp-orbs';

export function GameHud({ below }: { below?: React.ReactNode } = {}) {
  const navigate = useNavigate();
  const { stats, user: appUser } = useApp();
  const { user: authUser } = useAuth();
  const user = appUser ?? authUser;
  const cosmeticos = resolveCosmeticos(user?.cosmeticos, user?.gamificacao.nivel_xp);
  const reduceMotion = Boolean(useReducedMotion());
  const wallet = useWalletLandingTweens({
    leaves: cosmeticos.moedas,
    golden: user?.gems ?? 0,
    reduceMotion,
  });
  // Segura a barra de XP no valor de ANTES do ganho (offset negativo) até as
  // bolinhas (XpOrbLayer) irem "pousando" — cada pouso devolve um pedaço via
  // XP_ORB_LANDED_EVENT, subindo a barra na ordem de chegada em vez de pular
  // direto pro total novo.
  const [xpDisplayOffset, setXpDisplayOffset] = useState(0);
  const [xpLandPulse, setXpLandPulse] = useState(0);
  const landPulseTimer = useRef<number | undefined>(undefined);
  const landGroupTimer = useRef<number | undefined>(undefined);
  const pendingLands = useRef(0);
  const offsetSafetyTimer = useRef<number | undefined>(undefined);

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
      setXpDisplayOffset((prev) => prev - amount);
      // Rede de segurança: se as bolinhas não pousarem (aba em segundo plano, layer ausente), a barra
      // não pode ficar presa no valor antigo — foi o que escondia o nível novo logo após subir de nível.
      if (offsetSafetyTimer.current) window.clearTimeout(offsetSafetyTimer.current);
      offsetSafetyTimer.current = window.setTimeout(() => setXpDisplayOffset(0), 4500);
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
      if (offsetSafetyTimer.current) window.clearTimeout(offsetSafetyTimer.current);
    };
  }, []);

  // `stats` pode estar defasado depois de um ganho; o usuário atualizado pela resposta da API vale mais.
  const xpTotal = Math.max(stats?.nivel_xp ?? 0, user?.gamificacao.nivel_xp ?? 0) + xpDisplayOffset;
  const { level, xpInLevel, xpToNext, isMaxLevel } = xpProgressFromTotal(xpTotal);

  return (
    <TopNavbar
      level={level}
      xpInLevel={xpInLevel}
      xpToNext={xpToNext}
      isMaxLevel={isMaxLevel}
      streak={user?.gamificacao.semanas_atual ?? 0}
      streakUnit="sem"
      leaves={wallet.leavesDisplayed}
      golden={wallet.goldenDisplayed}
      leavesPulse={wallet.leavesPulse}
      goldenPulse={wallet.goldenPulse}
      xpLandPulse={xpLandPulse}
      onLevelClick={() => {
        window.scrollTo(0, 0);
        navigate('/perfil');
      }}
      below={below}
    />
  );
}
