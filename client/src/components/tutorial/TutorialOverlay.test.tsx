import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TutorialOverlay } from './TutorialOverlay';
import { ONBOARDING_TUTORIAL_SLIDES } from './onboarding-tutorial-slides';

const { playClick, playCompleteSet } = vi.hoisted(() => ({ playClick: vi.fn(), playCompleteSet: vi.fn() }));
vi.mock('@/lib/sounds', () => ({ playClick, playCompleteSet }));
vi.mock('framer-motion', async (importOriginal) => ({
  ...await importOriginal<typeof import('framer-motion')>(),
  useReducedMotion: () => true,
}));

describe('Tutorial atual do Evolyn', () => {
  it('mantém o primeiro tutorial obrigatório, acessível e completo até o último passo', async () => {
    const onClose = vi.fn();
    const view = render(<TutorialOverlay open dismissible={false} onClose={onClose} slides={ONBOARDING_TUTORIAL_SLIDES} />);
    expect(screen.getByRole('dialog', { name: 'Seu dia no Evolyn' })).toHaveAttribute('aria-modal', 'true');
    expect(screen.queryByRole('button', { name: 'Fechar tutorial' })).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();

    for (const slide of ONBOARDING_TUTORIAL_SLIDES.slice(1)) {
      fireEvent.click(screen.getByRole('button', { name: 'Próximo passo' }));
      await screen.findByRole('heading', { name: slide.title });
    }
    expect(screen.getByText(/Pontos são a Meta de Atividade, separados do XP/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Entendi!' }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(playCompleteSet).toHaveBeenCalledOnce();
    view.unmount();
    expect(document.body.style.overflow).not.toBe('hidden');
  });

  it('permite fechar a revisão e reinicia no primeiro passo quando reaberta', async () => {
    const onClose = vi.fn();
    const view = render(<TutorialOverlay open onClose={onClose} slides={ONBOARDING_TUTORIAL_SLIDES} />);
    fireEvent.click(screen.getByRole('button', { name: 'Próximo passo' }));
    await screen.findByRole('heading', { name: 'Treine no seu ritmo' });
    fireEvent.click(screen.getByRole('button', { name: 'Fechar tutorial' }));
    expect(onClose).toHaveBeenCalledOnce();
    view.rerender(<TutorialOverlay open={false} onClose={onClose} slides={ONBOARDING_TUTORIAL_SLIDES} />);
    view.rerender(<TutorialOverlay open onClose={onClose} slides={ONBOARDING_TUTORIAL_SLIDES} />);
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Seu dia no Evolyn' })).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Passo anterior' })).toBeDisabled();
  });
});
