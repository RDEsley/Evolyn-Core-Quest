import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  ACTIVITY_REWARD_SETTLE_REDUCED_MS,
  waitActivityRewardFlights,
} from '../../client/src/lib/activity-reward-settle.js';
import {
  META_ORB_EVENT,
  META_ORB_LANDED_EVENT,
  XP_EARNED_EVENT,
  XP_ORB_LANDED_EVENT,
} from '../../client/src/lib/xp-orbs.js';

beforeAll(() => {
  if (typeof globalThis.window === 'undefined') {
    const target = new EventTarget();
    (globalThis as { window: EventTarget & typeof globalThis }).window = Object.assign(target, globalThis);
  }
  if (typeof globalThis.CustomEvent === 'undefined') {
    class NodeCustomEvent<T = unknown> extends Event {
      detail: T;
      constructor(type: string, init?: { detail?: T }) {
        super(type);
        this.detail = init?.detail as T;
      }
    }
    (globalThis as { CustomEvent: typeof CustomEvent }).CustomEvent =
      NodeCustomEvent as unknown as typeof CustomEvent;
  }
});

function dispatch<T>(name: string, detail: T) {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

describe('waitActivityRewardFlights', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('resolve após pousos de XP navbar + meta orb', async () => {
    const done = waitActivityRewardFlights({ safetyMs: 5000 });

    dispatch(XP_EARNED_EVENT, { amount: 30, originRect: null, target: 'navbar' });
    dispatch(META_ORB_EVENT, { amount: 30, originRect: null });

    dispatch(XP_ORB_LANDED_EVENT, { amount: 15 });
    dispatch(XP_ORB_LANDED_EVENT, { amount: 15 });
    dispatch(META_ORB_LANDED_EVENT, { amount: 30 });

    await expect(done).resolves.toBeUndefined();
  });

  it('não resolve só com XP parcial — espera o restante ou safety', async () => {
    vi.useFakeTimers();
    const done = waitActivityRewardFlights({ safetyMs: 1000 });
    let settled = false;
    void done.then(() => {
      settled = true;
    });

    dispatch(XP_EARNED_EVENT, { amount: 30, originRect: null, target: 'navbar' });
    dispatch(META_ORB_EVENT, { amount: 30, originRect: null });
    dispatch(XP_ORB_LANDED_EVENT, { amount: 10 });
    dispatch(META_ORB_LANDED_EVENT, { amount: 30 });

    await vi.advanceTimersByTimeAsync(50);
    expect(settled).toBe(false);

    dispatch(XP_ORB_LANDED_EVENT, { amount: 20 });
    await Promise.resolve();
    expect(settled).toBe(true);
    await done;
  });

  it('safety timeout libera mesmo sem eventos', async () => {
    vi.useFakeTimers();
    let settled = false;
    void waitActivityRewardFlights({
      reduceMotion: true,
      safetyMs: ACTIVITY_REWARD_SETTLE_REDUCED_MS,
    }).then(() => {
      settled = true;
    });
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(ACTIVITY_REWARD_SETTLE_REDUCED_MS);
    expect(settled).toBe(true);
  });
});

describe('leaf pulse tone', () => {
  it('emitLeafPulse preserva tone golden vs leaf', async () => {
    const { emitLeafPulse } = await import('../../client/src/lib/daily-gift-ui.js');
    const seen: Array<string | undefined> = [];
    const onPulse = (event: Event) => {
      seen.push((event as CustomEvent<{ tone?: string }>).detail?.tone);
    };
    window.addEventListener('evolyn:leaf-pulse', onPulse);
    emitLeafPulse(3, 'golden');
    emitLeafPulse(2, 'leaf');
    window.removeEventListener('evolyn:leaf-pulse', onPulse);
    expect(seen).toEqual(['golden', 'leaf']);
  });
});
