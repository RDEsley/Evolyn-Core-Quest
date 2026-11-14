import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TopNavbar, type TopNavbarProps } from './TopNavbar';

const props: TopNavbarProps = {
  level: 12,
  xpInLevel: 300,
  xpToNext: 600,
  streak: 8,
  leaves: 1240,
  golden: 7,
};

describe('TopNavbar', () => {
  it('mostra nível, sequência e carteira com rótulos acessíveis', () => {
    render(<TopNavbar {...props} />);
    expect(
      screen.getByRole('button', { name: 'Nível 12, 50% para o próximo. Ver progresso' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Sequência de 8 semanas' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /\d Folhas\. Abrir a loja$/ })).toHaveAttribute('data-leaf-target');
    expect(screen.getByRole('button', { name: /Folhas douradas\. Abrir a loja$/ })).toHaveAttribute('data-golden-leaf-target');
  });

  it('mantém o alvo das bolinhas de XP no anel de nível', () => {
    render(<TopNavbar {...props} />);
    expect(screen.getByRole('button', { name: /Nível 12/ })).toHaveAttribute('data-xp-bar-target');
  });

  it('abre o progresso ao tocar no nível', () => {
    const onLevelClick = vi.fn();
    render(<TopNavbar {...props} onLevelClick={onLevelClick} />);
    screen.getByRole('button', { name: /Nível 12/ }).click();
    expect(onLevelClick).toHaveBeenCalledTimes(1);
  });

  it('no nível máximo o anel fica cheio', () => {
    render(<TopNavbar {...props} isMaxLevel xpToNext={0} />);
    expect(screen.getByRole('button', { name: 'Nível 12, máximo' })).toBeInTheDocument();
  });
});
