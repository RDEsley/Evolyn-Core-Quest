import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SaveWorkoutModal } from './SaveWorkoutModal';

describe('SaveWorkoutModal', () => {
  it('locks duplicate submissions while a save is pending', async () => {
    let finishSave!: (saved: boolean) => void;
    const onSave = vi.fn(() => new Promise<boolean>((resolve) => { finishSave = resolve; }));
    const onClose = vi.fn();

    render(<SaveWorkoutModal open defaultName="Treino QA" onClose={onClose} onSave={onSave} />);
    const button = screen.getByRole('button', { name: 'Salvar treino' });
    fireEvent.click(button);
    fireEvent.click(button);

    expect(onSave).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Salvando…' })).toBeDisabled();

    await act(async () => finishSave(true));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
