import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { GameTabs } from './GameTabs';

describe('GameTabs', () => {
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

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Lembretes' }), { key: 'End' });
    expect(screen.getByRole('tab', { name: 'Missões' })).toHaveFocus();
  });
});
