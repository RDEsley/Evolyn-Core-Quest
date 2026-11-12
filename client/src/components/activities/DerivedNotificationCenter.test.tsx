import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DerivedNotificationCenter } from './DerivedNotificationCenter';
import { clearReminderSources } from '@/lib/reminder-sources';
import { ReminderCenter } from './ReminderCenter';

vi.mock('@/context/confirmation-dialog-context', () => ({ useConfirmation: () => ({ confirmAction: async () => true }) }));
import type { ActivityRecord } from '@shared/activities';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  authUser: null as Record<string, unknown> | null,
  canDeliver: true,
  capability: 'granted',
  ensureCanEnableReminder: vi.fn(async () => true),
  openSettings: vi.fn(),
  updateAbTrainingReminderV2: vi.fn(async () => ({})),
  getNutritionProfile: vi.fn(async () => null),
  getWeightLogs: vi.fn(async () => ({ latest: null })),
  getNutritionDay: vi.fn(async () => ({ skipped_meals: [] })),
  upsertNutritionProfile: vi.fn(),
}));

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mocks.authUser, applyUser: vi.fn() }) }));
vi.mock('@/hooks/useEnsureReminderPermission', () => ({
  useEnsureReminderPermission: () => ({
    canDeliverReminders: mocks.canDeliver,
    capability: mocks.capability,
    ensureCanEnableReminder: mocks.ensureCanEnableReminder,
    openSettings: mocks.openSettings,
  }),
}));
vi.mock('@/hooks/useUserPreferences', () => ({
  useUserPreferences: () => ({ persistPreferencesStrict: vi.fn(async () => undefined) }),
}));
vi.mock('@/lib/api/users', () => ({ updateAbTrainingReminderV2: mocks.updateAbTrainingReminderV2 }));
vi.mock('@/lib/api/nutrition', () => ({
  getNutritionProfile: mocks.getNutritionProfile,
  getWeightLogs: mocks.getWeightLogs,
  getNutritionDay: mocks.getNutritionDay,
  upsertNutritionProfile: mocks.upsertNutritionProfile,
}));
vi.mock('@/lib/game-toast', () => ({ showGameToast: vi.fn() }));

const activity: ActivityRecord = {
  id: 'walk',
  user_id: 'qa-user',
  name: 'Caminhar',
  category: 'corpo',
  template_id: null,
  icon: 'activity',
  color: 'emerald',
  metric_kind: 'none',
  metric_unit: null,
  goal_value: null,
  minimum_value: null,
  schedule: { kind: 'daily', weekdays: [0, 1, 2, 3, 4, 5, 6], times: ['08:00'] },
  reminder: { enabled: false, offset_min: 0, follow_up: false },
  sort_order: 0,
  archived_at: null,
  legacy_id: null,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

function trainingUser() {
  return {
    id: 'qa-user',
    ab_training_profile_v2: {
      version: 2,
      intensity: 'moderado',
      experience: 'intermediario',
      training_days: [1, 3, 5],
      volume: 'equilibrado',
      rest_seconds: 30,
      training_reminder: { enabled: false, time: '18:00' },
    },
  };
}

describe('DerivedNotificationCenter', () => {
  beforeEach(() => {
    clearReminderSources();
    mocks.authUser = trainingUser();
    mocks.canDeliver = true;
    mocks.capability = 'granted';
    mocks.ensureCanEnableReminder.mockClear();
    mocks.ensureCanEnableReminder.mockResolvedValue(true);
    mocks.updateAbTrainingReminderV2.mockClear();
    mocks.updateAbTrainingReminderV2.mockResolvedValue(trainingUser());
    mocks.getNutritionProfile.mockClear();
    mocks.getNutritionProfile.mockResolvedValue(null);
    mocks.getWeightLogs.mockClear();
    mocks.getWeightLogs.mockResolvedValue({ latest: null });
    mocks.getNutritionDay.mockClear();
    mocks.getNutritionDay.mockResolvedValue({ skipped_meals: [] });
  });

  it('keeps an unavailable permission from enabling a source toggle', async () => {
    mocks.canDeliver = false;
    mocks.capability = 'denied';
    mocks.ensureCanEnableReminder.mockResolvedValue(false);
    const updateActivity = vi.fn(async () => activity);
    render(<DerivedNotificationCenter activities={[activity]} updateActivity={updateActivity} />);

    const toggle = await screen.findByRole('switch', { name: 'Ativar Caminhar' });
    expect(toggle).not.toBeChecked();
    expect(toggle).toHaveClass('game-switch');
    expect(screen.getByText('Notificações do Sistema')).toBeInTheDocument();
    expect(screen.getByText(/permissão foi negada/i)).toBeInTheDocument();
    expect(screen.queryByText(/rotinas salvas/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Filtros')).not.toBeInTheDocument();

    fireEvent.click(toggle);
    await waitFor(() => expect(mocks.ensureCanEnableReminder).toHaveBeenCalled());
    expect(toggle).not.toBeChecked();
    expect(updateActivity).not.toHaveBeenCalled();
  });

  it('keeps reminder source requests cached across parent updates', async () => {
    const view = render(<DerivedNotificationCenter activities={[]} updateActivity={vi.fn(async () => activity)} />);
    await screen.findByRole('heading', { name: 'Notificações do Sistema' });

    view.rerender(<DerivedNotificationCenter activities={[activity]} updateActivity={vi.fn(async () => activity)} />);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Editar Caminhar' })).toBeInTheDocument());
    expect(mocks.getNutritionProfile).toHaveBeenCalledTimes(1);
    expect(mocks.getWeightLogs).toHaveBeenCalledTimes(1);
    expect(mocks.getNutritionDay).toHaveBeenCalledTimes(1);
  });

  it('updates only the activity notification object when enabling its switch', async () => {
    const updateActivity = vi.fn(async () => ({ ...activity, reminder: { ...activity.reminder, enabled: true } }));
    render(<DerivedNotificationCenter activities={[activity]} updateActivity={updateActivity} />);

    fireEvent.click(await screen.findByRole('switch', { name: 'Ativar Caminhar' }));
    await waitFor(() => expect(updateActivity).toHaveBeenCalledWith('walk', {
      reminder: { enabled: true, offset_min: 0, follow_up: false },
    }));
  });

  it('edits training time in this center and sends no training-day changes', async () => {
    render(<MemoryRouter><DerivedNotificationCenter activities={[]} updateActivity={vi.fn(async () => activity)} /></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: 'Editar Hora de Treinar' }));
    fireEvent.change(screen.getByLabelText('Horário'), { target: { value: '18:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar horário' }));
    await waitFor(() => expect(mocks.updateAbTrainingReminderV2).toHaveBeenCalledWith({
      enabled: false,
      time: '18:30',
    }));
    expect(screen.getByText(/Nos seus dias de treino: Seg, Qua, Sex/)).toBeInTheDocument();
  });

  it('saves a weight cadence and time through the nutrition notification source', async () => {
    const profile = {
      preferences: {
        weight_reminder: { cadence: 'daily', time: '08:00', weekdays: [0], day_of_month: 1 },
        meal_reminders: [],
      },
    };
    mocks.getNutritionProfile.mockResolvedValue(profile as never);
    mocks.upsertNutritionProfile.mockResolvedValue({ preferences: profile.preferences } as never);
    render(<MemoryRouter><DerivedNotificationCenter activities={[]} updateActivity={vi.fn(async () => activity)} /></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: 'Editar Registrar Peso' }));
    fireEvent.change(screen.getByLabelText('Frequência'), { target: { value: 'weekly' } });
    fireEvent.change(screen.getByLabelText('Horário'), { target: { value: '08:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar frequência' }));

    await waitFor(() => expect(mocks.upsertNutritionProfile).toHaveBeenCalledWith({
      preferences: {
        weight_reminder: expect.objectContaining({ cadence: 'weekly', time: '08:30' }),
      },
    }));
    expect(screen.getByRole('heading', { name: 'Editar notificação' })).toBeInTheDocument();
  });

  it('persists meal notification edits without leaving the center', async () => {
    const meal = { meal_type: 'breakfast', label: 'Café da manhã', time: '08:00', weekdays: [1, 2, 3, 4, 5], enabled: true };
    const preferences = { weight_reminder: { cadence: 'off', time: '08:00', weekdays: [0], day_of_month: 1 }, meal_reminders: [meal] };
    mocks.getNutritionProfile.mockResolvedValue({ preferences } as never);
    mocks.upsertNutritionProfile.mockResolvedValue({ preferences } as never);
    render(<MemoryRouter><DerivedNotificationCenter activities={[]} updateActivity={vi.fn(async () => activity)} /></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: 'Editar Café da manhã' }));
    fireEvent.change(screen.getByLabelText('Horário'), { target: { value: '09:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar horário' }));

    await waitFor(() => expect(mocks.upsertNutritionProfile).toHaveBeenCalledWith({
      preferences: {
        meal_reminders: [{ ...meal, time: '09:00' }],
      },
    }));
    expect(screen.getByRole('heading', { name: 'Editar notificação' })).toBeInTheDocument();
  });

  it('keeps system notification cards in the same order when a meal reminder is toggled', async () => {
    const meal = { meal_type: 'breakfast', label: 'Café da manhã', time: '09:00', weekdays: [1, 2, 3, 4, 5], enabled: true };
    const preferences = {
      weight_reminder: { cadence: 'daily', time: '08:00', weekdays: [0], day_of_month: 1 },
      meal_reminders: [meal],
    };
    mocks.getNutritionProfile.mockResolvedValue({ preferences } as never);
    mocks.upsertNutritionProfile.mockImplementation(async (patch: { preferences?: Record<string, unknown> }) => ({
      preferences: { ...preferences, ...patch.preferences },
    }) as never);
    const view = render(<MemoryRouter><DerivedNotificationCenter activities={[]} updateActivity={vi.fn(async () => activity)} /></MemoryRouter>);
    const order = () => Array.from(view.container.querySelectorAll('.personal-notification-card--derived .personal-notification-card__derived-title'))
      .map((title) => title.textContent);

    const before = await waitFor(() => {
      expect(order()).toHaveLength(3);
      return order();
    });
    fireEvent.click(screen.getByRole('switch', { name: 'Desativar Café da manhã' }));

    await waitFor(() => expect(screen.getByRole('switch', { name: 'Ativar Café da manhã' })).toBeInTheDocument());
    expect(order()).toEqual(before);
  });


  it('does not ask notification permission again when editing an already-enabled schedule', async () => {
    mocks.authUser = {
      ...trainingUser(),
      ab_training_profile_v2: {
        ...trainingUser().ab_training_profile_v2,
        training_reminder: { enabled: true, time: '18:00' },
      },
    };
    mocks.canDeliver = false;
    mocks.capability = 'denied';
    render(<MemoryRouter><DerivedNotificationCenter activities={[]} updateActivity={vi.fn(async () => activity)} /></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: 'Editar Hora de Treinar' }));
    fireEvent.change(screen.getByLabelText('Horário'), { target: { value: '18:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar horário' }));

    await waitFor(() => expect(mocks.updateAbTrainingReminderV2).toHaveBeenCalledWith({ enabled: true, time: '18:30' }));
    expect(mocks.ensureCanEnableReminder).not.toHaveBeenCalled();
  });

  it('shows custom notifications without filters and keeps delete inside the editor', async () => {
    const now = new Date().toISOString();
    mocks.authUser = {
      id: 'qa-user',
      preferencias: {
        lembretes_personalizados: [{
          version: 2,
          id: 'custom-water',
          title: 'Beber água',
          message: 'Pausa para beber água.',
          icon: 'water',
          color: 'sky',
          sound: 'app_default',
          schedule: { kind: 'recurring', times: ['09:00'], weekdays: [0, 1, 2, 3, 4, 5, 6] },
          enabled: true,
          createdAt: now,
          updatedAt: now,
        }, {
          version: 2,
          id: 'custom-walk',
          title: 'Alongar',
          message: '',
          icon: 'neutral',
          color: 'violet',
          sound: 'app_default',
          schedule: { kind: 'recurring', times: ['20:00'], weekdays: [0, 1, 2, 3, 4, 5, 6] },
          enabled: true,
          createdAt: now,
          updatedAt: now,
        }],
      },
    };
    render(<MemoryRouter><ReminderCenter activities={[]} updateActivity={vi.fn(async () => activity)} /></MemoryRouter>);

    expect(await screen.findByText('Minhas notificações')).toBeInTheDocument();
    expect(screen.getByText('Beber água')).toBeInTheDocument();
    expect(screen.getByText('Alongar')).toBeInTheDocument();
    expect(screen.queryByText('Filtros')).not.toBeInTheDocument();
    expect(screen.queryByText('Rotinas salvas')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Excluir Beber água' })).not.toBeInTheDocument();
    const personalHeading = screen.getByRole('heading', { name: 'Minhas notificações' });
    const derivedHeading = await screen.findByRole('heading', { name: 'Notificações do Sistema' });
    expect(personalHeading.compareDocumentPosition(derivedHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(personalHeading.closest('section')).not.toBe(derivedHeading.closest('section'));
    expect(screen.getByRole('switch', { name: 'Desativar Beber água' })).toHaveClass('game-switch');
    expect(screen.getByRole('switch', { name: 'Desativar Alongar' })).toHaveClass('game-switch');

    fireEvent.click(screen.getByRole('button', { name: 'Editar Beber água' }));
    expect(screen.getByRole('button', { name: /excluir notificação/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog', { name: 'Editar notificação' })).not.toBeInTheDocument();
  });
});
