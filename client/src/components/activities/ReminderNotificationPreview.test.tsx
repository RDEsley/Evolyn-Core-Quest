import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReminderNotificationPreview } from './ReminderNotificationPreview';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock('@/lib/platform/native-runtime', () => ({ selectionHaptic: vi.fn() }));

const draft = {
  title: 'Pausa', message: '', icon: 'neutral' as const, color: 'neutral' as const,
  recurrence: 'interval' as const, times: ['14:17'], onceDate: '',
  weekdays: [0, 1, 2, 3, 4, 5, 6], intervalMinutes: 90, intervalStart: '08:00', intervalEnd: '20:00',
  sound: 'silent' as const,
};

describe('interval reminder editor', () => {
  it('shows the actual interval window rather than an ignored principal time', () => {
    render(<ReminderNotificationPreview draft={draft} onChange={vi.fn()} unlockedPacks={[]} />);
    expect(screen.getByText('A cada 90 min')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Janela diária de 08:00 até 20:00/ }));
    expect(screen.getByLabelText('Intervalo')).toHaveValue('90');
    expect(screen.getByLabelText('Começa às')).toHaveValue('08:00');
    expect(screen.getByLabelText('Fim exclusivo')).toHaveValue('20:00');
    expect(screen.queryByLabelText('Horário principal')).not.toBeInTheDocument();
  });

  it('keeps the editable principal time for fixed daily reminders', () => {
    const onChange = vi.fn();
    render(<ReminderNotificationPreview draft={{ ...draft, recurrence: 'daily' }} onChange={onChange} unlockedPacks={[]} />);
    fireEvent.change(screen.getByLabelText('Horário principal'), { target: { value: '09:30' } });
    expect(onChange).toHaveBeenCalledWith({ times: ['09:30'] });
  });
});
