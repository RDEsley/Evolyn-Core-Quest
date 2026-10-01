import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GameSwitch } from './GameSwitch';

const soundMocks = vi.hoisted(() => ({ playClick: vi.fn() }));
vi.mock('@/lib/sounds', () => soundMocks);

describe('GameSwitch', () => {
  it('plays one click cue when enabled and is silent when disabled', () => {
    const onCheckedChange = vi.fn();
    const { rerender } = render(<GameSwitch checked={false} onCheckedChange={onCheckedChange} ariaLabel="Ativar som" />);

    fireEvent.click(screen.getByRole('switch', { name: 'Ativar som' }));
    expect(soundMocks.playClick).toHaveBeenCalledOnce();
    expect(onCheckedChange).toHaveBeenCalledWith(true);

    soundMocks.playClick.mockClear();
    rerender(<GameSwitch checked={false} onCheckedChange={onCheckedChange} ariaLabel="Ativar som" disabled />);
    fireEvent.click(screen.getByRole('switch', { name: 'Ativar som' }));
    expect(soundMocks.playClick).not.toHaveBeenCalled();
    expect(onCheckedChange).toHaveBeenCalledOnce();
  });
});
