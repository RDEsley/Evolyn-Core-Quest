import { useCallback, useEffect, useRef, useState } from 'react';
import type { PetId } from '@shared/pets';
import { PET_IDLE_EXPRESSIONS, PET_TAP_MOODS, isPremiumPet, type BrotoMood } from '../pet-moods';
import type { PetPlay } from './layers';
import { subscribePetEvents, type PetEvent } from '@/lib/pet-store';
import { between, pick } from './pet-runtime';

/**
 * O que o pet está fazendo agora. Cada ação dura um tempo fixo e volta ao repouso;
 * as animações começam e terminam na posição de repouso, então nada "pula".
 */
export type PetActionKind =
  | 'tap'
  | 'cheer'
  | 'celebrate'
  | 'signature'
  | 'rare'
  | 'expression'
  | 'look'
  | 'stretch'
  | 'hop'
  | 'phrase';

/** Partículas que saem do pet em algumas ações. */
export type PetBurst = 'hearts' | 'stars' | 'confetti' | 'notes' | 'sparks' | 'wisps';

export interface PetAct {
  kind: PetActionKind;
  id: number;
  mood: BrotoMood | null;
  play: PetPlay;
  gaze: number;
  burst: PetBurst | null;
  ms: number;
}

/** Estado de fundo do pet: normal, triste (dias parados) ou cansado (muitos dias parados). */
export type PetState = 'idle' | 'sad' | 'tired';

const OPEN_EYE_MOODS = new Set<BrotoMood>(['happy', 'worried', 'angry', 'sad', 'proud', 'surprised']);

function signatureAct(pet: PetId, id: number): PetAct {
  if (pet === 'violinista') return { kind: 'signature', id, mood: 'bliss', play: 'vivace', gaze: 0, burst: 'notes', ms: 5200 };
  if (pet === 'luminho') return { kind: 'signature', id, mood: 'bliss', play: 'off', gaze: 0, burst: 'sparks', ms: 3400 };
  return { kind: 'signature', id, mood: 'laugh', play: 'off', gaze: 0, burst: 'wisps', ms: 3600 };
}

function rareAct(pet: PetId, id: number): PetAct {
  if (pet === 'violinista') return { kind: 'rare', id, mood: 'proud', play: 'off', gaze: 0, burst: 'stars', ms: 2800 };
  if (pet === 'luminho') return { kind: 'rare', id, mood: 'love', play: 'off', gaze: 0, burst: null, ms: 3800 };
  return { kind: 'rare', id, mood: 'surprised', play: 'off', gaze: 0, burst: null, ms: 2600 };
}

interface Options {
  pet: PetId;
  /** Humor de fundo (da tela ou do estado do pet). */
  mood: BrotoMood;
  state: PetState;
  /** Pode se mexer sozinho (animado, na tela, sem "reduzir movimento"). */
  live: boolean;
  /** Faz caretas e gestos sozinho. */
  idle: boolean;
  /** Reage a conquistas do app (eventos). */
  reacts: boolean;
  /** Está na tela (eventos fora da tela são ignorados). */
  visible: boolean;
  /** Vitrine (loja): repete a animação assinatura de um pet pago. */
  perform?: boolean;
}

export function usePetController({ pet, mood, state, live, idle, reacts, visible, perform = false }: Options) {
  const [act, setAct] = useState<PetAct | null>(null);
  const [blink, setBlink] = useState(false);
  const counter = useRef(0);
  const taps = useRef(0);
  const actRef = useRef<PetAct | null>(null);
  const premium = isPremiumPet(pet);

  const start = useCallback((next: Omit<PetAct, 'id'>) => {
    counter.current += 1;
    setAct({ ...next, id: counter.current });
  }, []);

  // Fim de cada ação.
  useEffect(() => {
    actRef.current = act;
    if (!act) return undefined;
    const timer = window.setTimeout(() => setAct((current) => (current?.id === act.id ? null : current)), act.ms);
    return () => window.clearTimeout(timer);
  }, [act]);

  // Trocar de cara sempre passa por uma piscada: a troca não "pula".
  const shownMood = act?.mood ?? mood;
  const lastMood = useRef(shownMood);
  useEffect(() => {
    if (lastMood.current === shownMood) return undefined;
    lastMood.current = shownMood;
    if (!live) return undefined;
    setBlink(true);
    const timer = window.setTimeout(() => setBlink(false), 90);
    return () => window.clearTimeout(timer);
  }, [shownMood, live]);

  // Piscar com ritmo irregular (às vezes duas vezes seguidas).
  const canBlink = live && OPEN_EYE_MOODS.has(shownMood);
  useEffect(() => {
    if (!canBlink) return undefined;
    let timer = 0;
    const schedule = (delay: number) => {
      timer = window.setTimeout(() => {
        setBlink(true);
        timer = window.setTimeout(() => {
          setBlink(false);
          const double = Math.random() < 0.18;
          schedule(double ? 160 : between(state === 'idle' ? 2400 : 3600, state === 'idle' ? 6400 : 8000));
        }, 110);
      }, delay);
    };
    schedule(between(900, 3800));
    return () => window.clearTimeout(timer);
  }, [canBlink, state]);

  // Gestos e caretas sozinho, nunca no mesmo ritmo.
  const canIdle = live && idle && state === 'idle' && mood === 'happy' && act === null;
  useEffect(() => {
    if (!canIdle) return undefined;
    const timer = window.setTimeout(
      () => {
        const roll = Math.random();
        const id = counter.current + 1;
        if (premium && roll < 0.12) {
          counter.current = id;
          setAct(rareAct(pet, id));
          return;
        }
        if (pet === 'violinista' && roll < 0.42) {
          start({ kind: 'phrase', mood: 'bliss', play: 'soft', gaze: 0, burst: null, ms: 2600 });
          return;
        }
        if (roll < 0.55) {
          start({ kind: 'expression', mood: pick(PET_IDLE_EXPRESSIONS[pet]), play: 'off', gaze: 0, burst: null, ms: 1800 });
        } else if (roll < 0.75) {
          start({ kind: 'look', mood: null, play: 'off', gaze: Math.random() < 0.5 ? -3 : 3, burst: null, ms: 1700 });
        } else if (roll < 0.9) {
          start({ kind: 'stretch', mood: null, play: 'off', gaze: 0, burst: null, ms: 1400 });
        } else {
          start({ kind: 'hop', mood: 'laugh', play: 'off', gaze: 0, burst: null, ms: 900 });
        }
      },
      between(5500, 11000),
    );
    return () => window.clearTimeout(timer);
  }, [canIdle, pet, premium, start]);

  // Vitrine: a assinatura em loop, com uma pausa entre uma e outra.
  const canPerform = live && perform && premium && act === null;
  useEffect(() => {
    if (!canPerform) return undefined;
    const timer = window.setTimeout(() => {
      counter.current += 1;
      setAct(signatureAct(pet, counter.current));
    }, 700);
    return () => window.clearTimeout(timer);
  }, [canPerform, pet]);

  const tap = useCallback(() => {
    const current = actRef.current;
    if (current && (current.kind === 'signature' || current.kind === 'rare' || current.kind === 'celebrate')) return;
    if (state !== 'idle') {
      start({ kind: 'cheer', mood: 'surprised', play: 'off', gaze: 0, burst: 'stars', ms: 900 });
      return;
    }
    taps.current += 1;
    if (premium && taps.current % 3 === 0) {
      counter.current += 1;
      setAct(signatureAct(pet, counter.current));
      return;
    }
    const reaction = pick(PET_TAP_MOODS[pet]);
    start({ kind: 'tap', mood: reaction, play: 'off', gaze: 0, burst: reaction === 'love' ? 'hearts' : 'stars', ms: 750 });
  }, [pet, premium, start, state]);

  // Conquistas do app.
  useEffect(() => {
    if (!reacts || !visible) return undefined;
    return subscribePetEvents((event: PetEvent) => {
      if (event === 'milestone' && premium) {
        counter.current += 1;
        setAct(signatureAct(pet, counter.current));
        return;
      }
      start({ kind: 'celebrate', mood: 'party', play: 'off', gaze: 0, burst: 'confetti', ms: event === 'milestone' ? 2600 : 1900 });
    });
  }, [reacts, visible, premium, pet, start]);

  return {
    act,
    mood: shownMood,
    blink,
    gaze: act?.gaze ?? 0,
    play: act?.play ?? 'off',
    tap,
  };
}
