import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PassiveGroundLeaves } from './PassiveGroundLeaves';

describe('PassiveGroundLeaves', () => {
  it('offers one accessible action for the server-owned grouped claim', () => {
    const onCollect = vi.fn();
    render(<PassiveGroundLeaves amount={15} goldenAmount={1} busy={false} onCollect={onCollect} />);
    const button = screen.getByRole('button', { name: 'Coletar 15 Folhas, incluindo 1 Folha Dourada' });
    fireEvent.click(button);
    expect(onCollect).toHaveBeenCalledOnce();
    expect(onCollect).toHaveBeenCalledWith([]);
  });

  it('hides the action when nothing is claimable and disables while busy', () => {
    const onCollect = vi.fn();
    const { rerender } = render(<PassiveGroundLeaves amount={0} busy={false} onCollect={onCollect} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    rerender(<PassiveGroundLeaves amount={10} busy onCollect={onCollect} />);
    expect(screen.getByRole('button', { name: 'Coletar 10 Folhas' })).toBeDisabled();
  });
});
