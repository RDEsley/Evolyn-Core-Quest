import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ActivityRecord } from '@shared/activities';
import { RoutineEditorSheet } from './RoutineEditorSheet';

const confirmation = vi.hoisted(() => ({ confirmAction: vi.fn(async () => true) }));
vi.mock('@/context/confirmation-dialog-context', () => ({ useConfirmation: () => confirmation }));

const activity: ActivityRecord = {
  id: 'activity-1',
  user_id: 'qa-user',
  name: 'Ler',
  category: 'mente',
  template_id: null,
  icon: 'book',
  color: 'green',
  metric_kind: 'none',
  metric_unit: null,
  goal_value: null,
  minimum_value: null,
  schedule: { kind: 'unscheduled', weekdays: [], times: [], period: null, once_at: null },
  reminder: { enabled: false, offset_min: 0, follow_up: false },
  sort_order: 0,
  archived_at: null,
  legacy_id: null,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

function Harness({ activities = [activity] }: { activities?: ActivityRecord[] }) {
  const [open, setOpen] = useState(true);
  return (
    <RoutineEditorSheet
      open={open}
      onClose={() => setOpen(false)}
      activities={activities}
      onSubmit={vi.fn(async () => undefined)}
    />
  );
}

describe('RoutineEditorSheet workspace', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, '', window.location.href);
  });

  it('preserves an unsaved routine draft when the user cancels closing', async () => {
    confirmation.confirmAction.mockReset().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const pushState = vi.spyOn(window.history, 'pushState');
    const view = render(<Harness />);
    fireEvent.change(screen.getByPlaceholderText('Ex.: Segunda-feira, Manhã, Pós-treino'), {
      target: { value: 'Rotina da manhã' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Ler/ }));
    view.rerender(<Harness activities={[{ ...activity, name: 'Ler diariamente' }]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(confirmation.confirmAction).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Descartar rotina?',
      variant: 'destructive',
    }));
    expect(screen.getByDisplayValue('Rotina da manhã')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ler/ })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(pushState).toHaveBeenCalledTimes(2));

    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
