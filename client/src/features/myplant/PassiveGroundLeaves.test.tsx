import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PassiveGroundLeaves } from './PassiveGroundLeaves';

describe('PassiveGroundLeaves', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('renders one sprite per five real leaves and settles through animationend', () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 120,
      y: 420,
      left: 120,
      top: 420,
      right: 148,
      bottom: 448,
      width: 28,
      height: 28,
      toJSON: () => ({}),
    } as DOMRect);
    const collect = vi.fn();
    render(<PassiveGroundLeaves amount={10} busy={false} onCollect={collect} />);

    const sprites = screen.getAllByRole('button');
    expect(sprites).toHaveLength(2);
    expect(sprites[0]).toHaveClass('myplant-ground-leaf--falling');

    fireEvent.animationEnd(sprites[0]!, { animationName: 'myplant-leaf-fall' });
    expect(sprites[0]).toHaveClass('myplant-ground-leaf--rest');
    fireEvent.click(sprites[0]!);
    act(() => {
      vi.advanceTimersByTime(1_300);
    });
    expect(collect).toHaveBeenCalledOnce();
    const origins = collect.mock.calls[0]?.[0] as Array<{ rect: { left: number }; tone: string }>;
    expect(origins).toHaveLength(2);
    expect(origins[0]?.rect.left).toBe(120);
  });

  it('collects several touched leaves with one claim after the short idle window', () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const collect = vi.fn();
    render(<PassiveGroundLeaves amount={15} busy={false} onCollect={collect} />);
    const sprites = screen.getAllByRole('button');

    fireEvent.click(sprites[0]!);
    fireEvent.click(sprites[1]!);
    expect(collect).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1_300);
    });
    expect(collect).toHaveBeenCalledOnce();
  });

  it('supports dragging across a second leaf without creating another claim', () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const collect = vi.fn();
    const view = render(<PassiveGroundLeaves amount={15} busy={false} onCollect={collect} />);
    const layer = view.container.querySelector('.myplant-ground-leaves')!;
    const sprites = screen.getAllByRole('button');
    const previousElementFromPoint = document.elementFromPoint;
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: () => sprites[1],
    });

    fireEvent.pointerDown(sprites[0]!, { pointerId: 1, buttons: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(layer, { pointerId: 1, buttons: 1, clientX: 20, clientY: 20 });
    fireEvent.pointerUp(layer, { pointerId: 1 });
    act(() => {
      vi.advanceTimersByTime(1_300);
    });

    expect(view.container.querySelectorAll('.myplant-ground-leaf--collecting')).toHaveLength(0);
    expect(view.container.querySelectorAll('.myplant-ground-leaf--rest')).toHaveLength(3);
    expect(collect).toHaveBeenCalledOnce();
    if (previousElementFromPoint) {
      Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: previousElementFromPoint });
    } else {
      Reflect.deleteProperty(document, 'elementFromPoint');
    }
  });

  it('always exits harvest mode after the safety timeout', () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const collect = vi.fn();
    const view = render(<PassiveGroundLeaves amount={15} busy={false} onCollect={collect} />);
    const layer = view.container.querySelector('.myplant-ground-leaves')!;
    const leaf = screen.getAllByRole('button')[0]!;

    fireEvent.pointerDown(leaf, { pointerId: 1, buttons: 1 });
    for (let index = 0; index < 4; index += 1) {
      act(() => {
        vi.advanceTimersByTime(800);
      });
      fireEvent.pointerMove(layer, { pointerId: 1, buttons: 1 });
    }
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(collect).toHaveBeenCalledOnce();
  });

  it('allows a second harvest after the previous claim is rolled back', () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const collect = vi.fn();
    const view = render(<PassiveGroundLeaves amount={10} busy={false} onCollect={collect} />);
    fireEvent.click(screen.getAllByRole('button')[0]!);
    act(() => {
      vi.advanceTimersByTime(1_300);
    });
    expect(collect).toHaveBeenCalledOnce();

    view.rerender(<PassiveGroundLeaves amount={10} busy={false} onCollect={collect} />);
    fireEvent.click(screen.getAllByRole('button')[0]!);
    act(() => {
      vi.advanceTimersByTime(1_300);
    });
    expect(collect).toHaveBeenCalledTimes(2);
  });

  it('keeps server-provided golden leaves visually distinct', () => {
    render(<PassiveGroundLeaves amount={5} goldenAmount={1} busy={false} onCollect={vi.fn()} />);
    expect(screen.getByRole('button')).toHaveClass('myplant-ground-leaf--golden');
  });

  it('clears every visual leaf immediately after an optimistic collection', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const view = render(<PassiveGroundLeaves amount={15} busy={false} onCollect={vi.fn()} />);
    expect(screen.getAllByRole('button')).toHaveLength(3);
    view.rerender(<PassiveGroundLeaves amount={0} busy={true} onCollect={vi.fn()} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
