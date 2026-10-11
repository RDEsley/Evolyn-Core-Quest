import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countVisit, inviteSeen, settleInvite } from '@/lib/donation-invite';
import { DonationInvite } from './DonationInvite';

vi.mock('@/hooks/useLottieAsset', () => ({ useLottieAsset: () => null }));

const setVisits = (count: number) => localStorage.setItem('evolyn:visits', String(count));
const wait = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('contagem de visitas', () => {
  it('conta uma visita por abertura do app', () => {
    expect(countVisit()).toBe(1);
    expect(countVisit()).toBe(1);
    sessionStorage.clear();
    expect(countVisit()).toBe(2);
  });
});

describe('DonationInvite', () => {
  it('não aparece nas primeiras visitas', () => {
    render(<DonationInvite showCard />);
    wait(5000);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ajudar com uma doação' })).toBeNull();
  });

  it('abre uma única vez na quinta visita, com os botões travados por dois segundos', () => {
    setVisits(4);
    const first = render(<DonationInvite showCard={false} />);
    wait(4000);
    expect(screen.getByText('Que bom ter você por aqui!')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agora não' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Quero ajudar' })).toBeDisabled();

    wait(2000);
    fireEvent.click(screen.getByRole('button', { name: 'Agora não' }));
    expect(screen.getByText('Tudo bem, obrigado mesmo assim!')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tudo bem' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    wait(2000);
    fireEvent.click(screen.getByRole('button', { name: 'Quero ajudar' }));
    expect(screen.getByRole('heading', { name: 'Apoiar o Evolyn' })).toBeInTheDocument();
    expect(inviteSeen()).toBe(true);

    first.unmount();
    sessionStorage.clear();
    render(<DonationInvite showCard={false} />);
    wait(5000);
    expect(screen.queryByText('Que bom ter você por aqui!')).toBeNull();
  });

  it('espera a próxima visita quando outra janela já está aberta', () => {
    setVisits(4);
    const other = document.createElement('div');
    other.setAttribute('role', 'dialog');
    document.body.append(other);
    render(<DonationInvite showCard />);
    wait(5000);
    other.remove();
    expect(screen.queryByText('Que bom ter você por aqui!')).toBeNull();
    expect(inviteSeen()).toBe(false);
  });

  it('abre a janela mais uma vez quando o cartão é dispensado', () => {
    setVisits(2);
    const first = render(<DonationInvite showCard />);
    wait(4000);
    expect(screen.queryByText('Que bom ter você por aqui!')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Dispensar o convite de apoio' }));
    expect(screen.getByText('Que bom ter você por aqui!')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ajudar com uma doação' })).toBeNull();

    first.unmount();
    render(<DonationInvite showCard />);
    wait(5000);
    expect(screen.queryByRole('button', { name: 'Ajudar com uma doação' })).toBeNull();
  });

  it('não convida quem já copiou o código Pix', () => {
    setVisits(7);
    settleInvite();
    render(<DonationInvite showCard />);
    wait(5000);
    expect(screen.queryByText('Que bom ter você por aqui!')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ajudar com uma doação' })).toBeNull();
  });
});
