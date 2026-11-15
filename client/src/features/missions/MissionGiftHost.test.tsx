import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { missionGiftItems, openMissionGift } from '@/lib/mission-gift-ui';
import { MissionGiftHost } from './MissionGiftHost';

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { nome: 'Ana' }, applyUser: vi.fn() }) }));
vi.mock('@/lib/sounds', () => ({ playHarvestReveal: vi.fn(), playUnlock: vi.fn() }));
vi.mock('@/lib/platform/native-runtime', () => ({ successHaptic: vi.fn(async () => undefined) }));

describe('presente de missão', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('junta as Folhas e mostra as outras recompensas depois, uma por vez', () => {
    expect(missionGiftItems([{ type: 'leaves', leaves: 30 }, { type: 'leaves', leaves: 45 }])).toEqual([{ kind: 'leaves', amount: 75 }]);
    expect(
      missionGiftItems([
        { type: 'border', cosmetic_id: 'borda_folha', rarity: 'comum' },
        { type: 'leaves', leaves: 40 },
        { type: 'pet', cosmetic_id: 'pet_violinista', rarity: 'secreto' },
      ]).map((item) => item.kind),
    ).toEqual(['leaves', 'border', 'pet']);
  });

  it('o presente pula até tocar; depois de 2 s aparece "Toque para abrir"; abre e conta o que falta', async () => {
    render(<MissionGiftHost />);
    act(() =>
      openMissionGift({
        tier: 'epico',
        title: 'Treino do dia',
        preview: [
          { type: 'leaves', leaves: 50 },
          { type: 'border', cosmetic_id: 'borda_folha', rarity: 'comum' },
        ],
      }),
    );
    expect(screen.getByRole('heading', { name: 'Presente épico' })).toBeInTheDocument();
    expect(screen.queryByText('Toque para abrir')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText('Toque para abrir')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Abrir o presente' }));
      await vi.advanceTimersByTimeAsync(800);
    });
    expect(screen.getByText('Folhas')).toBeInTheDocument();
    expect(screen.getByLabelText('Faltam 1 recompensas')).toBeInTheDocument();

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Próxima recompensa' }));
    });
    expect(screen.getByText('Comum')).toBeInTheDocument();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    });
    expect(screen.getByRole('heading', { name: 'Você ganhou' })).toBeInTheDocument();
  });
});
