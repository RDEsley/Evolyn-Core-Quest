import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GameTabs } from './GameTabs';

const soundMocks = vi.hoisted(() => ({ playTabSwitch: vi.fn() }));
vi.mock('@/lib/sounds', () => soundMocks);

describe('GameTabs', () => {
  beforeEach(() => vi.clearAllMocks());

  it('move seleção e foco por setas, Home e End', () => {
    function Harness() {
      const [tab, setTab] = useState('today');
      return (
        <>
          <GameTabs
            id="sample"
            label="Exemplo"
            value={tab}
            onChange={setTab}
            items={[
              { id: 'today', label: 'Hoje' },
              { id: 'reminders', label: 'Lembretes' },
              { id: 'missions', label: 'Missões' },
            ]}
          />
          <section id={`sample-panel-${tab}`} role="tabpanel" aria-labelledby={`sample-tab-${tab}`}>
            Conteúdo selecionado
          </section>
        </>
      );
    }

    render(<Harness />);
    const today = screen.getByRole('tab', { name: 'Hoje' });
    today.focus();
    fireEvent.keyDown(today, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Lembretes' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Lembretes' })).toHaveAttribute('aria-selected', 'true');
    expect(soundMocks.playTabSwitch).toHaveBeenCalledOnce();

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Lembretes' }), { key: 'End' });
    expect(screen.getByRole('tab', { name: 'Missões' })).toHaveFocus();
    expect(soundMocks.playTabSwitch).toHaveBeenCalledTimes(2);
  });

  it('plays once when a tab changes and stays silent when the selected tab is clicked', () => {
    function Harness() {
      const [tab, setTab] = useState('today');
      return <GameTabs id="sample" label="Exemplo" value={tab} onChange={setTab} items={[
        { id: 'today', label: 'Hoje' },
        { id: 'reminders', label: 'Lembretes' },
      ]} />;
    }

    render(<Harness />);
    fireEvent.click(screen.getByRole('tab', { name: 'Hoje' }));
    expect(soundMocks.playTabSwitch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab', { name: 'Lembretes' }));
    expect(soundMocks.playTabSwitch).toHaveBeenCalledOnce();
  });
});
