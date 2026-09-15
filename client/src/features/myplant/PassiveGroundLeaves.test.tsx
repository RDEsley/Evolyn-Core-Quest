import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PassiveGroundLeaves } from './PassiveGroundLeaves';

describe('PassiveGroundLeaves', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders one sprite per five real leaves and settles through animationend', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const collect = vi.fn();
    render(<PassiveGroundLeaves amount={10} busy={false} onCollect={collect} />);

    const sprites = screen.getAllByRole('button');
    expect(sprites).toHaveLength(2);
    expect(sprites[0]).toHaveClass('myplant-ground-leaf--falling');

    fireEvent.animationEnd(sprites[0]!, { animationName: 'myplant-leaf-fall' });
    expect(sprites[0]).toHaveClass('myplant-ground-leaf--rest');
    fireEvent.click(sprites[0]!);
    expect(collect).toHaveBeenCalledOnce();
  });

  it('clears every visual leaf immediately after an optimistic collection', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const view = render(<PassiveGroundLeaves amount={15} busy={false} onCollect={vi.fn()} />);
    expect(screen.getAllByRole('button')).toHaveLength(3);
    view.rerender(<PassiveGroundLeaves amount={0} busy={true} onCollect={vi.fn()} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
