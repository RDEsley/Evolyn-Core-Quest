import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NutritionProfile } from '@shared/nutrition';
import { NutritionSetupWizard } from './NutritionSetupWizard';

const mocks = vi.hoisted(() => ({
  user: {
    id: 'u1',
    idade: 21,
    altura_cm: 176,
    peso_kg: 50.5,
    simulacao_definicao: { sexo: 'masculino', gordura_meta_pct: 12 },
  } as Record<string, unknown>,
  updateMe: vi.fn(),
  upsert: vi.fn(),
  sync: vi.fn(),
  ensure: vi.fn(),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: mocks.user, applyUser: vi.fn(), refreshUser: vi.fn(async () => undefined) }),
}));
vi.mock('@/hooks/useEnsureReminderPermission', () => ({
  useEnsureReminderPermission: () => ({ ensureCanEnableReminder: mocks.ensure }),
}));
vi.mock('@/hooks/useLottieAsset', () => ({ useLottieAsset: () => null }));
vi.mock('@/lib/api/users', () => ({ updateMe: mocks.updateMe }));
vi.mock('@/lib/api/nutrition', () => ({ upsertNutritionProfile: mocks.upsert }));
vi.mock('@/features/routine/plan-sync', () => ({
  syncNutritionToRoutine: mocks.sync,
  describeSync: () => null,
}));
vi.mock('@/lib/game-toast', () => ({ showGameToast: vi.fn() }));
vi.mock('@/lib/sounds', () => ({ playClick: vi.fn() }));

function mount(onCompleted = vi.fn()) {
  render(<NutritionSetupWizard open mode="first" profile={null} onClose={vi.fn()} onCompleted={onCompleted} />);
  return onCompleted;
}

const next = () => fireEvent.click(screen.getByRole('button', { name: /Continuar/ }));

describe('NutritionSetupWizard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateMe.mockImplementation(async (body) => ({ ...mocks.user, ...body }));
    mocks.upsert.mockResolvedValue({ setup_completed_at: '2026-12-02' } as NutritionProfile);
    mocks.sync.mockResolvedValue({ created: 0, updated: 0 });
    mocks.ensure.mockResolvedValue(true);
  });

  it('nada vem marcado: objetivo precisa ser escolhido', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    for (const radio of screen.getAllByRole('radio')) expect(radio).toHaveAttribute('aria-checked', 'false');
    next();
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha um objetivo');
  });

  it('pessoa magra consegue concluir "ganhar" com atividade escolhida', async () => {
    const onCompleted = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    fireEvent.click(screen.getByRole('radio', { name: /Ganhar peso ou massa/ }));
    next();
    expect(screen.getByLabelText('Peso')).toHaveValue('50.5');
    next();
    next();
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha o nível');
    fireEvent.click(screen.getByRole('radio', { name: /Moderado/ }));
    next();
    next();
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha como você come');
    fireEvent.click(screen.getByRole('radio', { name: /Como de tudo/ }));
    fireEvent.click(screen.getByRole('button', { name: /Sem lactose/ }));
    next();
    next();
    expect(screen.getByText(/kcal por dia/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar plano' }));

    await waitFor(() => expect(onCompleted).toHaveBeenCalled());
    expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({
      goal: 'gain',
      target_mode: 'estimated',
      activity_factor: 1.55,
      setup_completed: true,
      preferences: expect.objectContaining({
        diet_style: 'omnivore',
        lactose_free: true,
        allergies: ['Lactose'],
        planned_meal_slots: ['breakfast', 'lunch', 'snack', 'dinner'],
      }),
    }));
  });

  it('"só acompanhar" pula corpo e atividade e não mexe no perfil', async () => {
    const onCompleted = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    fireEvent.click(screen.getByRole('radio', { name: /Só quero acompanhar/ }));
    next();
    expect(screen.getByText('Como você come?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /Vegano/ }));
    next();
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar plano' }));
    await waitFor(() => expect(onCompleted).toHaveBeenCalled());
    expect(mocks.updateMe).not.toHaveBeenCalled();
    expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({ goal: 'track', target_mode: 'none' }));
  });

  it('sem permissão de notificação, salva com o lembrete de pesagem desligado', async () => {
    mocks.ensure.mockResolvedValue(false);
    const onCompleted = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    fireEvent.click(screen.getByRole('radio', { name: /Só quero acompanhar/ }));
    next();
    fireEvent.click(screen.getByRole('radio', { name: /Como de tudo/ }));
    next();
    fireEvent.click(screen.getByRole('radio', { name: 'Todo dia' }));
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar plano' }));
    await waitFor(() => expect(onCompleted).toHaveBeenCalled());
    expect(mocks.upsert.mock.calls[0]![0].preferences.weight_reminder.cadence).toBe('off');
  });

  it('Continuar funciona no primeiro toque com o campo de peso em foco', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    fireEvent.click(screen.getByRole('radio', { name: /Ganhar peso ou massa/ }));
    next();
    const peso = screen.getByLabelText('Peso');
    peso.focus();
    fireEvent.change(peso, { target: { value: '72' } });
    const button = screen.getByRole('button', { name: /Continuar/ });
    const down = new Event('pointerdown', { bubbles: true, cancelable: true });
    Object.assign(down, { pointerType: 'touch', button: 0 });
    button.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    fireEvent.click(button);
    expect(document.activeElement).not.toBe(peso);
    expect(screen.getByRole('radio', { name: /Moderado/ })).toBeInTheDocument();
  });
});
