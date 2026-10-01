import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ActivityOccurrence, ActivityRecord } from '@shared/activities';
import { ActivityDetailsSheet } from './ActivityDetailsSheet';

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

const occurrence: ActivityOccurrence = {
  activity_id: activity.id,
  name: activity.name,
  icon: activity.icon,
  color: activity.color,
  category: activity.category,
  time: null,
  period: null,
  occurrence_key: 'qa-occurrence',
  status: 'pending',
};

function Harness({ currentActivity = activity }: { currentActivity?: ActivityRecord }) {
  const [open, setOpen] = useState(true);
  return (
    <ActivityDetailsSheet
      open={open}
      occurrence={{ ...occurrence, name: currentActivity.name }}
      activity={currentActivity}
      onClose={() => setOpen(false)}
      onConfirm={vi.fn()}
      onSave={vi.fn(async () => undefined)}
      onArchive={vi.fn()}
    />
  );
}

describe('ActivityDetailsSheet workspace', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, '', window.location.href);
  });

  it('keeps an edited draft when close is canceled and closes when confirmed', async () => {
    confirmation.confirmAction.mockReset().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const pushState = vi.spyOn(window.history, 'pushState');
    const view = render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    fireEvent.change(screen.getByPlaceholderText('Nome'), { target: { value: 'Leitura' } });
    view.rerender(<Harness currentActivity={{ ...activity, name: 'Leitura diária' }} />);
    expect(screen.getByDisplayValue('Leitura')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Fechar detalhes' }));
    expect(confirmation.confirmAction).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Descartar alterações?',
      variant: 'destructive',
    }));
    expect(screen.getByDisplayValue('Leitura')).toBeInTheDocument();
    await waitFor(() => expect(pushState).toHaveBeenCalledTimes(2));

    fireEvent.click(screen.getByRole('button', { name: 'Fechar detalhes' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('uses an accessible switch for the minimum activity version', () => {
    render(<Harness currentActivity={{ ...activity, minimum_value: 1, goal_value: 3 }} />);

    const minimumSwitch = screen.getByRole('switch', { name: 'Versão mínima' });
    expect(minimumSwitch).not.toBeChecked();
    fireEvent.click(minimumSwitch);
    expect(minimumSwitch).toBeChecked();
  });
});
