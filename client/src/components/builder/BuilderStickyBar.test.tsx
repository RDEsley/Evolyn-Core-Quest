import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BuilderStickyBar } from './BuilderStickyBar';

describe('BuilderStickyBar', () => {
  it('uses the contextual save action instead of a training action', () => {
    const onSave = vi.fn();

    render(
      <BuilderStickyBar
        exerciseCount={3}
        estimatedMinutes={18}
        disabled={false}
        onStart={vi.fn()}
        mode="save"
        onSave={onSave}
      />,
    );

    expect(screen.getByRole('region', { name: 'Salvar treino personalizado' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar treino' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Treinar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retomar treino' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Salvar treino' }));
    expect(onSave).toHaveBeenCalledOnce();
  });

  it('keeps the resume action in the training tab', () => {
    const onResume = vi.fn();

    render(
      <BuilderStickyBar
        exerciseCount={3}
        estimatedMinutes={18}
        disabled={false}
        onStart={vi.fn()}
        resumeAvailable
        onResume={onResume}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Retomar treino' }));
    expect(onResume).toHaveBeenCalledOnce();
  });
});
