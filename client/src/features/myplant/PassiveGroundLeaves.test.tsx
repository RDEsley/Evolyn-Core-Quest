import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PassiveGroundLeaves } from './PassiveGroundLeaves';

describe('PassiveGroundLeaves', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders one sprite per five real leaves and settles through animationend', () => {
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
    expect(collect).toHaveBeenCalledOnce();
    const origins = collect.mock.calls[0]?.[0] as Array<{ rect: { left: number }; tone: string }>;
    expect(origins).toHaveLength(2);
    expect(origins[0]?.rect.left).toBe(120);
  });

  it('clears every visual leaf immediately after an optimistic collection', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const view = render(<PassiveGroundLeaves amount={15} busy={false} onCollect={vi.fn()} />);
    expect(screen.getAllByRole('button')).toHaveLength(3);
    view.rerender(<PassiveGroundLeaves amount={0} busy={true} onCollect={vi.fn()} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
