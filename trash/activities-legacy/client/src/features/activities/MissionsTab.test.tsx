import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MissionsTab } from './MissionsTab';
import type { useActivitiesData } from './useActivitiesData';

const mocks = vi.hoisted(() => ({ cached: false }));

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'missions-user' } }) }));
vi.mock('@/components/quests/QuestCard', () => ({
  QuestCard: ({ onInitialLoadComplete }: { onInitialLoadComplete: () => void }) => (
    <button type="button" onClick={onInitialLoadComplete}>Missões recebidas</button>
  ),
}));
vi.mock('@/components/quests/quest-cache', () => ({ hasCachedQuests: () => mocks.cached }));
vi.mock('@/components/ui/PageLoader', () => ({ PageLoader: () => <div role="status">Carregando página</div> }));

const data = { activities: [], logs: [], insights: [] } as unknown as ReturnType<typeof useActivitiesData>;

describe('MissionsTab', () => {
  it('revela a aba inteira após a primeira carga e volta imediatamente com cache', () => {
    mocks.cached = false;
    const view = render(<MissionsTab data={data} />);
    expect(screen.getByRole('status', { name: '' })).toHaveTextContent('Carregando página');
    expect(screen.getByText('Missões recebidas').closest('.missions-tab__content')).toHaveClass('missions-tab__content--loading');

    fireEvent.click(screen.getByText('Missões recebidas'));
    expect(screen.queryByText('Carregando página')).not.toBeInTheDocument();
    expect(screen.getByText('Missões recebidas').closest('.missions-tab__content')).not.toHaveClass('missions-tab__content--loading');

    view.unmount();
    mocks.cached = true;
    render(<MissionsTab data={data} />);
    expect(screen.queryByText('Carregando página')).not.toBeInTheDocument();
  });
});
