import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MyPlantTreeLab } from './MyPlantTreeLab';
import type { PlantBoostState } from '@shared/myplant';

const realBoost: PlantBoostState = {
  active: false,
  boost_until: null,
  multiplier: 1,
  free_used_today: false,
  rewarded_ads_used: 0,
  rewarded_ads_remaining: 0,
  rewarded_ads_available: false,
  butterfly_available: false,
  butterfly_next_check_at: '2026-10-02T00:00:00.000Z',
  golden_bonus_pp: 0,
};

describe('MyPlantTreeLab', () => {
  it('does not render for non-admin users', () => {
    render(<MyPlantTreeLab isAdmin={false} realGrowthDay={6} realBoost={realBoost} previewDay={null} onPreviewChange={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Prévia admin do MyPlant' })).not.toBeInTheDocument();
  });

  it('only updates the local preview value and exposes a reset to real state', () => {
    const onPreviewChange = vi.fn();
    render(<MyPlantTreeLab isAdmin realGrowthDay={6} realBoost={realBoost} previewDay={null} onPreviewChange={onPreviewChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Prévia admin do MyPlant' }));
    expect(screen.getAllByText('Real')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: '15' }));
    expect(onPreviewChange).toHaveBeenCalledWith(15);
    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao estado real' }));
    expect(onPreviewChange).toHaveBeenLastCalledWith(null);
  });

  it('reports when its modal opens and closes', () => {
    const onOpenChange = vi.fn();
    render(<MyPlantTreeLab
      isAdmin
      realGrowthDay={6}
      realBoost={realBoost}
      previewDay={null}
      onPreviewChange={vi.fn()}
      onOpenChange={onOpenChange}
    />);

    fireEvent.click(screen.getByRole('button', { name: 'Prévia admin do MyPlant' }));
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: /Fechar/ }));
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it('creates local-only leaves and gifts for visual QA', () => {
    const onPreviewPatch = vi.fn();
    const onPreviewGiftOpen = vi.fn();
    const onPreviewModeChange = vi.fn();
    render(<MyPlantTreeLab
      isAdmin
      realGrowthDay={6}
      realBoost={realBoost}
      previewDay={null}
      onPreviewChange={vi.fn()}
      onPreviewPatch={onPreviewPatch}
      onPreviewGiftOpen={onPreviewGiftOpen}
      onPreviewModeChange={onPreviewModeChange}
    />);

    fireEvent.click(screen.getByRole('button', { name: 'Prévia admin do MyPlant' }));
    fireEvent.click(screen.getByRole('button', { name: 'Encher chão · 100' }));
    const leafPatch = onPreviewPatch.mock.calls.at(-1)?.[0];
    expect(leafPatch.pendingLeaves).toHaveLength(100);
    expect(leafPatch.pendingLeaves.every((leaf: { id: string }) => leaf.id.startsWith('qa-preview-leaf-'))).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Ver recibo: Mega Plant' }));
    expect(onPreviewGiftOpen).toHaveBeenCalledWith('mega');
    expect(onPreviewModeChange).toHaveBeenCalledWith(true);
  });

  it('can preview the 30 day evolution cue and reset all local overrides', () => {
    const onPreviewChange = vi.fn();
    const onPreviewReset = vi.fn();
    const onPreviewModeChange = vi.fn();
    const onReplayGrowth = vi.fn();
    render(<MyPlantTreeLab
      isAdmin
      realGrowthDay={6}
      realBoost={realBoost}
      previewDay={null}
      onPreviewChange={onPreviewChange}
      onPreviewReset={onPreviewReset}
      onPreviewModeChange={onPreviewModeChange}
      onReplayGrowth={onReplayGrowth}
    />);
    fireEvent.click(screen.getByRole('button', { name: 'Prévia admin do MyPlant' }));
    fireEvent.click(screen.getByRole('button', { name: '30' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reproduzir prévia de evolução' }));
    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao estado real' }));

    expect(onPreviewChange).toHaveBeenCalledWith(30);
    expect(onReplayGrowth).toHaveBeenCalledOnce();
    expect(onPreviewReset).toHaveBeenCalledOnce();
    expect(onPreviewModeChange).toHaveBeenLastCalledWith(false);
  });

  it('uses a switch for pending evolution and styled scene controls', () => {
    const onPreviewPatch = vi.fn();
    render(<MyPlantTreeLab isAdmin realGrowthDay={6} realBoost={realBoost} previewDay={null} onPreviewChange={vi.fn()} onPreviewPatch={onPreviewPatch} />);
    fireEvent.click(screen.getByRole('button', { name: 'Prévia admin do MyPlant' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Marcar evolução pendente' }));
    expect(onPreviewPatch).toHaveBeenCalledWith({ pendingEvolution: true });
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Período do jardim')).toHaveClass('game-select');
  });

  it('offers local real, visible-preview, and hidden-preview butterfly states', () => {
    const onPreviewPatch = vi.fn();
    render(<MyPlantTreeLab isAdmin realGrowthDay={6} realBoost={realBoost} previewDay={null} onPreviewChange={vi.fn()} onPreviewPatch={onPreviewPatch} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pr\u00e9via admin do MyPlant' }));
    const characters = screen.getByRole('group', { name: 'Personagens' });

    fireEvent.click(within(characters).getByRole('button', { name: 'Mostrar borboleta de preview' }));
    expect(onPreviewPatch).toHaveBeenLastCalledWith({ butterflyAvailable: true, butterflyPreviewCollected: false });
    fireEvent.click(within(characters).getByRole('button', { name: 'Ocultar borboleta de preview' }));
    expect(onPreviewPatch).toHaveBeenLastCalledWith({ butterflyAvailable: false, butterflyPreviewCollected: false });
    fireEvent.click(within(characters).getByRole('button', { name: 'Usar disponibilidade real da borboleta' }));
    expect(onPreviewPatch).toHaveBeenLastCalledWith({ butterflyAvailable: null, butterflyPreviewCollected: false });
    expect(screen.getByText(/Pr\u00f3xima checagem:/)).toBeInTheDocument();
  });

  it('keeps the QA heading and uses compact status and preview labels', () => {
    render(<MyPlantTreeLab isAdmin realGrowthDay={6} realBoost={realBoost} previewDay={null} onPreviewChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Prévia admin do MyPlant' }));

    expect(screen.getByRole('heading', { name: 'MyPlant QA' })).toBeInTheDocument();
    expect(screen.getByText(/Dia 6\/30 · Fase \d+ · /)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /Folhas/ })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /Presentes/ })).toBeInTheDocument();
    expect(screen.queryByText(/Idade cronológica|Folhas reais: somente leitura|Presentes reais: somente leitura/)).not.toBeInTheDocument();
  });
});
