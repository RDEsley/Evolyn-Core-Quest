import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PassiveGroundLeaves } from './PassiveGroundLeaves';

describe('PassiveGroundLeaves', () => {
  const leaves = [
    { id: 'common-1', tone: 'common' as const, created_at: '2026-09-29T10:00:00Z' },
    { id: 'golden-1', tone: 'golden' as const, created_at: '2026-09-29T10:01:00Z' },
  ];

  it('offers a clean pointer CTA that enables rake mode without claiming untouched leaves', () => {
    const onStartRaking = vi.fn();
    const onCollectAll = vi.fn();
    render(<PassiveGroundLeaves leaves={leaves} busy={false} raking={false} selectedCount={0} onStartRaking={onStartRaking} onCancelRaking={vi.fn()} onCollectAll={onCollectAll} />);
    const button = screen.getByRole('button', { name: /Colher 2 Folhas, incluindo 1 Folha Dourada disponíveis/i });
    expect(button).toHaveTextContent('Colher');
    expect(button.querySelector('b')).toBeNull();
    expect(button).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(button, { detail: 1 });
    expect(onStartRaking).toHaveBeenCalledOnce();
    expect(onCollectAll).not.toHaveBeenCalled();
  });

  it('keeps a keyboard action that calls the same batch claim path for the available IDs', () => {
    const onCollectAll = vi.fn();
    render(<PassiveGroundLeaves leaves={leaves} busy={false} raking={false} selectedCount={0} onStartRaking={vi.fn()} onCancelRaking={vi.fn()} onCollectAll={onCollectAll} />);
    const button = screen.getByRole('button', { name: /Colher 2 Folhas/i });
    fireEvent.click(button);
    expect(onCollectAll).toHaveBeenCalledWith(['common-1', 'golden-1'], []);
  });

  it('hides the action when nothing is claimable and disables while busy', () => {
    const props = { busy: false, raking: false, selectedCount: 0, onStartRaking: vi.fn(), onCancelRaking: vi.fn(), onCollectAll: vi.fn() };
    const { rerender } = render(<PassiveGroundLeaves leaves={[]} {...props} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    rerender(<PassiveGroundLeaves leaves={leaves} {...props} busy />);
    expect(screen.getByRole('button', { name: /Colher 2 Folhas/i })).toBeDisabled();
  });

  it('keeps the claim label while camera mode disables collection', () => {
    render(<PassiveGroundLeaves leaves={leaves} busy={false} disabled raking={false} selectedCount={0} onStartRaking={vi.fn()} onCancelRaking={vi.fn()} onCollectAll={vi.fn()} />);
    const button = screen.getByRole('button', { name: /Colher 2 Folhas/i });
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent('Colher');
    expect(button).not.toHaveTextContent('Colhendo');
  });
});
