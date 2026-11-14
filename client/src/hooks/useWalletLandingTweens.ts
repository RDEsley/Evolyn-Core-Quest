import { useEffect, useRef, useState } from 'react';
import {
  LEAF_FLIGHT_EVENT,
  LEAF_FLIGHT_CANCELLED_EVENT,
  type LeafFlightDetail,
  type LeafFlightTone,
} from '@/lib/leaf-flight';
import { WALLET_CHANGED_EVENT, type WalletChangedDetail } from '@/lib/wallet-events';
import {
  resolveAuthoritativeWalletTarget,
  walletBalanceAtProgress,
  walletBalanceTweenDuration,
} from '@/lib/wallet-balance-animation';

type Currency = WalletChangedDetail['currency'];

function currencyForTone(tone: LeafFlightTone): Currency {
  return tone === 'golden' ? 'golden_leaves' : 'leaves';
}

interface ChannelState {
  prop: number;
  displayed: number | null;
  authoritative: number | null;
  holdingFlight: boolean;
  pendingDelta: number;
  /** Último aumento do saldo vindo do servidor: o voo pode começar antes ou depois dele. */
  lastRise?: { from: number; at: number };
  animFrame?: number;
  releaseTimer?: number;
  pulseTimer?: number;
  queueTimer?: number;
}

/** Tempo até as folhas pousarem na pill (o voo leva ~0,8 s). */
const FLIGHT_RELEASE_MS = 1100;

function createChannel(prop: number): ChannelState {
  return {
    prop,
    displayed: null,
    authoritative: null,
    holdingFlight: false,
    pendingDelta: 0,
  };
}

/**
 * Segura o saldo visual durante o voo e faz tween no pouso (WALLET_CHANGED).
 * Valor autoritativo continua vindo do servidor via props + balanceAfter.
 */
export function useWalletLandingTweens(options: {
  leaves: number;
  golden: number;
  reduceMotion: boolean;
  /** Transient HUD: só anima enquanto visível. */
  enabled?: boolean;
}): {
  leavesDisplayed: number;
  goldenDisplayed: number;
  leavesPulse: number | null;
  goldenPulse: number | null;
} {
  const { leaves, golden, reduceMotion, enabled = true } = options;
  const [leavesOverride, setLeavesOverride] = useState<number | null>(null);
  const [goldenOverride, setGoldenOverride] = useState<number | null>(null);
  const [leavesPulse, setLeavesPulse] = useState<number | null>(null);
  const [goldenPulse, setGoldenPulse] = useState<number | null>(null);

  const leavesCh = useRef(createChannel(leaves));
  const goldenCh = useRef(createChannel(golden));
  const enabledRef = useRef(enabled);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    const ch = leavesCh.current;
    if (leaves > ch.prop) ch.lastRise = { from: ch.prop, at: performance.now() };
    ch.prop = leaves;
    if (ch.animFrame != null || ch.holdingFlight || ch.authoritative == null) return;
    const matches = ch.authoritative === leaves;
    ch.displayed = matches ? null : ch.authoritative;
    setLeavesOverride(matches ? null : ch.authoritative);
    if (matches) ch.authoritative = null;
  }, [leaves]);

  useEffect(() => {
    const ch = goldenCh.current;
    if (golden > ch.prop) ch.lastRise = { from: ch.prop, at: performance.now() };
    ch.prop = golden;
    if (ch.animFrame != null || ch.holdingFlight || ch.authoritative == null) return;
    const matches = ch.authoritative === golden;
    ch.displayed = matches ? null : ch.authoritative;
    setGoldenOverride(matches ? null : ch.authoritative);
    if (matches) ch.authoritative = null;
  }, [golden]);

  useEffect(() => {
    const leavesChannel = leavesCh.current;
    const goldenChannel = goldenCh.current;

    const channelFor = (currency: Currency) =>
      currency === 'leaves' ? leavesChannel : goldenChannel;

    const setOverride = (currency: Currency, value: number | null) => {
      if (currency === 'leaves') setLeavesOverride(value);
      else setGoldenOverride(value);
    };

    const setPulse = (currency: Currency, value: number | null) => {
      if (currency === 'leaves') setLeavesPulse(value);
      else setGoldenPulse(value);
    };

    const clearAnim = (ch: ChannelState) => {
      if (ch.animFrame != null) {
        window.cancelAnimationFrame(ch.animFrame);
        ch.animFrame = undefined;
      }
    };

    const holdForFlight = (tone: LeafFlightTone, amount: number) => {
      if (!enabledRef.current || amount <= 0) return;
      const currency = currencyForTone(tone);
      const ch = channelFor(currency);
      clearAnim(ch);
      // Se o saldo novo já chegou (applyUser renderizou antes do voo), segura o anterior;
      // se ainda não chegou, o saldo atual já é o anterior.
      const risenJustNow = ch.lastRise != null && performance.now() - ch.lastRise.at < 2500;
      const heldSafe = ch.displayed ?? (risenJustNow ? ch.lastRise!.from : ch.prop);
      ch.holdingFlight = true;
      ch.displayed = heldSafe;
      setOverride(currency, heldSafe);
      // Nem todo voo é seguido de WALLET_CHANGED (colheita, missões): no pouso, solta o saldo
      // segurado e anima até o valor que o servidor já devolveu.
      if (ch.releaseTimer) window.clearTimeout(ch.releaseTimer);
      ch.releaseTimer = window.setTimeout(() => {
        ch.releaseTimer = undefined;
        if (!ch.holdingFlight) return;
        const held = ch.displayed ?? ch.prop;
        if (ch.prop > held) {
          runTween(currency, { currency, delta: ch.prop - held, balanceAfter: ch.prop, source: 'reward' });
          return;
        }
        ch.holdingFlight = false;
        ch.displayed = null;
        setOverride(currency, null);
      }, reduceMotion ? 0 : FLIGHT_RELEASE_MS);
    };

    const runTween = (currency: Currency, detail: WalletChangedDetail) => {
      if (!enabledRef.current) return;
      const ch = channelFor(currency);
      clearAnim(ch);
      if (ch.releaseTimer) {
        window.clearTimeout(ch.releaseTimer);
        ch.releaseTimer = undefined;
      }
      ch.holdingFlight = false;
      const from = ch.displayed ?? ch.prop;
      const target = resolveAuthoritativeWalletTarget(ch.authoritative, detail);
      ch.authoritative = target;
      const duration = walletBalanceTweenDuration(reduceMotion);
      if (duration === 0 || from === target) {
        ch.displayed = target;
        setOverride(currency, target);
        if (ch.prop === target) {
          ch.displayed = null;
          ch.authoritative = null;
          setOverride(currency, null);
        }
      } else {
        const startedAt = performance.now();
        const animate = (now: number) => {
          const progress = Math.min(1, (now - startedAt) / duration);
          const next = walletBalanceAtProgress(from, target, progress);
          ch.displayed = next;
          setOverride(currency, next);
          if (progress < 1) {
            ch.animFrame = window.requestAnimationFrame(animate);
            return;
          }
          ch.animFrame = undefined;
          ch.displayed = target;
          setOverride(currency, ch.prop === target ? null : target);
          if (ch.prop === target) {
            ch.displayed = null;
            ch.authoritative = null;
          }
        };
        ch.animFrame = window.requestAnimationFrame(animate);
      }

      ch.pendingDelta += detail.delta;
      if (ch.queueTimer) window.clearTimeout(ch.queueTimer);
      ch.queueTimer = window.setTimeout(() => {
        const delta = ch.pendingDelta;
        ch.pendingDelta = 0;
        if (ch.pulseTimer) window.clearTimeout(ch.pulseTimer);
        setPulse(currency, delta);
        ch.pulseTimer = window.setTimeout(() => setPulse(currency, null), 1800);
      }, 90);
    };

    const onFlight = (event: Event) => {
      const detail = (event as CustomEvent<LeafFlightDetail>).detail;
      if (!detail || detail.amount <= 0) return;
      holdForFlight(detail.tone, detail.amount);
    };

    const onFlightCancelled = () => {
      for (const [currency, ch] of [['leaves', leavesChannel], ['golden_leaves', goldenChannel]] as const) {
        if (!ch.holdingFlight) continue;
        ch.holdingFlight = false;
        ch.displayed = null;
        ch.authoritative = null;
        setOverride(currency, null);
      }
    };

    const onWalletChanged = (event: Event) => {
      const detail = (event as CustomEvent<WalletChangedDetail>).detail;
      if (!detail || detail.delta === 0) return;
      if (detail.currency !== 'leaves' && detail.currency !== 'golden_leaves') return;
      runTween(detail.currency, detail);
    };

    const onCoinsEarned = (event: Event) => {
      if (!enabledRef.current) return;
      const amount = (event as CustomEvent<{ amount: number }>).detail?.amount ?? 0;
      if (amount <= 0) return;
      clearAnim(leavesChannel);
      leavesChannel.authoritative = null;
      leavesChannel.displayed = null;
      leavesChannel.holdingFlight = false;
      setLeavesOverride(null);
      if (leavesChannel.pulseTimer) window.clearTimeout(leavesChannel.pulseTimer);
      setLeavesPulse(amount);
      leavesChannel.pulseTimer = window.setTimeout(() => setLeavesPulse(null), 2200);
    };

    window.addEventListener(LEAF_FLIGHT_EVENT, onFlight);
    window.addEventListener(LEAF_FLIGHT_CANCELLED_EVENT, onFlightCancelled);
    window.addEventListener(WALLET_CHANGED_EVENT, onWalletChanged);
    window.addEventListener('abdoria:coins-earned', onCoinsEarned);
    return () => {
      window.removeEventListener(LEAF_FLIGHT_EVENT, onFlight);
      window.removeEventListener(LEAF_FLIGHT_CANCELLED_EVENT, onFlightCancelled);
      window.removeEventListener(WALLET_CHANGED_EVENT, onWalletChanged);
      window.removeEventListener('abdoria:coins-earned', onCoinsEarned);
      for (const ch of [leavesChannel, goldenChannel]) {
        clearAnim(ch);
        if (ch.releaseTimer) window.clearTimeout(ch.releaseTimer);
        if (ch.pulseTimer) window.clearTimeout(ch.pulseTimer);
        if (ch.queueTimer) window.clearTimeout(ch.queueTimer);
      }
    };
  }, [reduceMotion]);

  return {
    leavesDisplayed: leavesOverride ?? leaves,
    goldenDisplayed: goldenOverride ?? golden,
    leavesPulse,
    goldenPulse,
  };
}
