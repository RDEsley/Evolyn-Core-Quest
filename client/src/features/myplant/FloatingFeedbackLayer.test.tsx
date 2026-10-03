import { StrictMode } from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FloatingFeedbackLayer } from './FloatingFeedbackLayer';
import { FLOATING_FEEDBACK_MS } from './floating-feedback';
import pageStyles from './myplant.css?raw';
import worldStyles from './myplant-world.css?raw';

describe('FloatingFeedbackLayer', () => {
  afterEach(() => vi.useRealTimers());

  it('renders the water amount once in StrictMode without a second icon or label', () => {
    render(
      <StrictMode>
        <FloatingFeedbackLayer
          items={[{ id: 'water-500', kind: 'water', text: '+500 ml' }]}
          onExpire={vi.fn()}
        />
      </StrictMode>,
    );

    expect(screen.getAllByText('+500 ml')).toHaveLength(1);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status').querySelector('svg')).toBeNull();
  });

  it('keeps the real stylesheet cascade from drawing a second water amount as a solid shadow', () => {
    expect(pageStyles).toContain('.myplant-float-toast');
    expect(worldStyles).toContain('.myplant-float-toast--water');
    const style = document.createElement('style');
    style.textContent = `${pageStyles}\n${worldStyles}`;
    document.head.append(style);
    try {
      render(
        <FloatingFeedbackLayer
          items={[{ id: 'water-500', kind: 'water', text: '+500 ml' }]}
          onExpire={vi.fn()}
        />,
      );

      expect(getComputedStyle(screen.getByRole('status')).textShadow).toBe('none');
    } finally {
      style.remove();
    }
  });

  it('expires a water confirmation once after the StrictMode effect replay', () => {
    vi.useFakeTimers();
    const onExpire = vi.fn();
    render(
      <StrictMode>
        <FloatingFeedbackLayer
          items={[{ id: 'water-500', kind: 'water', text: '+500 ml' }]}
          onExpire={onExpire}
        />
      </StrictMode>,
    );

    act(() => vi.advanceTimersByTime(FLOATING_FEEDBACK_MS));
    expect(onExpire).toHaveBeenCalledExactlyOnceWith('water-500');
  });

  it('cancels the previous timer when a new watering replaces it', () => {
    vi.useFakeTimers();
    const onExpire = vi.fn();
    const view = render(
      <FloatingFeedbackLayer
        items={[{ id: 'first-water', kind: 'water', text: '+250 ml' }]}
        onExpire={onExpire}
      />,
    );
    act(() => vi.advanceTimersByTime(500));
    view.rerender(
      <FloatingFeedbackLayer
        items={[{ id: 'second-water', kind: 'water', text: '+500 ml' }]}
        onExpire={onExpire}
      />,
    );

    expect(screen.queryByText('+250 ml')).not.toBeInTheDocument();
    expect(screen.getAllByText('+500 ml')).toHaveLength(1);
    act(() => vi.advanceTimersByTime(FLOATING_FEEDBACK_MS));
    expect(onExpire).toHaveBeenCalledExactlyOnceWith('second-water');
  });
});
