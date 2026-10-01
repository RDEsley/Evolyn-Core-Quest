import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PlantSettings } from '@shared/myplant';
import { MyPlantReminderPanel } from './MyPlantReminderPanel';

const settings: PlantSettings = {
  reminders_enabled: false,
  reminder_start: '08:00',
  reminder_end: '20:00',
  reminder_interval_minutes: 180,
  cup_size_ml: 250,
  daily_water_goal_ml: 2_000,
  water_goal_mode: 'standard',
  custom_phrase_capacity: 5,
  tree_skin_id: 'myplant_tree_classic',
  ground_skin_id: 'myplant_ground_meadow',
  leaf_skin_id: 'myplant_leaves_verdant',
  custom_phrases: [],
};

function renderPanel(onChange = vi.fn(), overrides: Partial<PlantSettings> = {}) {
  return render(<MyPlantReminderPanel settings={{ ...settings, ...overrides }} saving={false} recommendedGoalMl={2300} recommendationPersonalized onChange={onChange} />);
}

describe('MyPlantReminderPanel', () => {
  it('uses the shared switch and sends reminder and time changes', () => {
    const onChange = vi.fn();
    renderPanel(onChange);
    fireEvent.click(screen.getByRole('switch', { name: 'Lembrar de beber água' }));
    expect(onChange).toHaveBeenCalledWith({ reminders_enabled: true });
    fireEvent.change(screen.getByLabelText(/Início/), { target: { value: '09:30' } });
    expect(onChange).toHaveBeenCalledWith({ reminder_start: '09:30' });
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('keeps every frequency and cup option visible as touch-friendly choices', () => {
    const onChange = vi.fn();
    renderPanel(onChange);
    expect(screen.getByRole('group', { name: 'Frequ\u00eancia op\u00e7\u00f5es' })).toBeInTheDocument();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Frequ\u00eancia: 4 h' }));
    expect(onChange).toHaveBeenCalledWith({ reminder_interval_minutes: 240 });
    expect(screen.getByRole('group', { name: 'Meu copo op\u00e7\u00f5es' }).querySelectorAll('button')).toHaveLength(6);
    fireEvent.click(screen.getByRole('button', { name: 'Meu copo: 350 ml' }));
    expect(onChange).toHaveBeenCalledWith({ cup_size_ml: 350 });
  });
  it('selects recommended and custom daily goals', () => {
    const onChange = vi.fn();
    const view = renderPanel(onChange);
    fireEvent.click(screen.getByRole('button', { name: /Recomendada/ }));
    expect(onChange).toHaveBeenCalledWith({ water_goal_mode: 'recommended', daily_water_goal_ml: 2300 });
    view.rerender(<MyPlantReminderPanel settings={{ ...settings, water_goal_mode: 'custom' }} saving={false} recommendedGoalMl={2300} recommendationPersonalized onChange={onChange} />);
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '2600' } });
    fireEvent.blur(screen.getByRole('spinbutton'));
    expect(onChange).toHaveBeenCalledWith({ water_goal_mode: 'custom', daily_water_goal_ml: 2600 });
  });
});
