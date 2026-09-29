import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { NextUp } from './NextUp';

describe('NextUp readiness', () => {
  it('reserves the section while the day summary is loading instead of claiming nothing is pending', () => {
    render(<MemoryRouter><NextUp items={[]} ready={false} /></MemoryRouter>);

    expect(screen.getByRole('region', { name: 'A seguir' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Nada pendente')).not.toBeInTheDocument();
  });

  it('shows a local retry when the optional day summary is unavailable', () => {
    const onRetry = vi.fn();
    render(<MemoryRouter><NextUp items={[]} unavailable onRetry={onRetry} /></MemoryRouter>);

    expect(screen.getByText('Resumo indisponível')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(onRetry).toHaveBeenCalledOnce();
    expect(screen.queryByText('Nada pendente')).not.toBeInTheDocument();
  });
});
