import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GameButton } from './GameButton';

const soundMocks = vi.hoisted(() => ({ playClick: vi.fn() }));
vi.mock('@/lib/sounds', () => soundMocks);

describe('GameButton click feedback', () => {
  it('plays one sound for an enabled click and none while disabled', () => {
    const onClick = vi.fn();
    const { rerender } = render(<GameButton onClick={onClick}>Salvar</GameButton>);

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(soundMocks.playClick).toHaveBeenCalledOnce();
    expect(onClick).toHaveBeenCalledOnce();

    soundMocks.playClick.mockClear();
    onClick.mockClear();
    rerender(<GameButton onClick={onClick} disabled>Salvar</GameButton>);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(soundMocks.playClick).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
  });
});
