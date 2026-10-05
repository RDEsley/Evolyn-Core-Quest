import { act } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { observeInertAncestors } from './observe-inert-ancestors';

describe('inert background visibility', () => {
  afterEach(() => { document.body.replaceChildren(); vi.unstubAllGlobals(); });

  it('pauses only for inert ancestors and resumes after the overlay closes', async () => {
    const owner = document.createElement('main');
    const decorative = document.createElement('div');
    decorative.setAttribute('aria-hidden', 'true');
    const animation = document.createElement('div');
    owner.append(decorative);
    decorative.append(animation);
    document.body.append(owner);
    const onChange = vi.fn();
    const release = observeInertAncestors(animation, onChange);
    expect(onChange).toHaveBeenLastCalledWith(false);
    await act(async () => { owner.setAttribute('inert', ''); });
    expect(onChange).toHaveBeenLastCalledWith(true);
    await act(async () => { owner.setAttribute('inert', ''); });
    expect(onChange).toHaveBeenCalledTimes(2);
    await act(async () => { owner.removeAttribute('inert'); });
    expect(onChange).toHaveBeenLastCalledWith(false);
    release();
    await act(async () => { owner.setAttribute('inert', ''); });
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it('observes only inert attributes on the element and ancestors', () => {
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal('MutationObserver', class {
      observe = observe;
      disconnect = disconnect;
    });
    const owner = document.createElement('main');
    const animation = document.createElement('div');
    owner.append(animation);
    document.body.append(owner);
    const release = observeInertAncestors(animation, vi.fn());
    expect(observe.mock.calls.map(([node]) => node)).toEqual([animation, owner, document.body, document.documentElement]);
    for (const [, options] of observe.mock.calls) {
      expect(options).toEqual({ attributes: true, attributeFilter: ['inert'] });
    }
    release();
    expect(disconnect).toHaveBeenCalledOnce();
  });

  it('detects an initially blocked owner without requiring MutationObserver', () => {
    vi.stubGlobal('MutationObserver', undefined);
    const owner = document.createElement('main');
    owner.setAttribute('inert', '');
    const animation = document.createElement('div');
    owner.append(animation);
    const onChange = vi.fn();
    const release = observeInertAncestors(animation, onChange);
    expect(onChange).toHaveBeenCalledWith(true);
    expect(() => release()).not.toThrow();
  });
});
