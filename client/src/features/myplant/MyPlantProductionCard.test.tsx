import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { PlantHomeSnapshot } from '@shared/myplant';
import { MyPlantProductionCard } from './MyPlantProductionCard';
import { formatPlantProductionRate } from './plant-production';

afterEach(cleanup);
function snapshot(rate = 100, count = 34): PlantHomeSnapshot {
  return {
    production: { species_name: 'Broto Evolyn', base_leaves_per_day: rate },
    passive: { accrued_total: count, cap: 100 },
    boost: { multiplier: 2 },
  } as PlantHomeSnapshot;
}
describe('tree production status', () => {
  it('shows catalog production and capacity without inventing a per-second income', () => {
    render(<MyPlantProductionCard snapshot={snapshot()} boostActive={false} />);
    expect(screen.getByText('Broto Evolyn')).toBeInTheDocument();
    expect(screen.getByText('4,17')).toBeInTheDocument();
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '34');
    expect(screen.getByText(/100 por dia/)).toBeInTheDocument();
  });
  it('applies confirmed Boost and returns to base when it expires', () => {
    const view = render(<MyPlantProductionCard snapshot={snapshot()} boostActive />);
    expect(screen.getByText('8,33')).toBeInTheDocument();
    expect(screen.getByText('2× Boost')).toBeInTheDocument();
    view.rerender(<MyPlantProductionCard snapshot={snapshot()} boostActive={false} />);
    expect(screen.getByText('4,17')).toBeInTheDocument();
    expect(screen.queryByText('2× Boost')).not.toBeInTheDocument();
  });
  it('pauses at capacity and resumes after collecting', () => {
    const view = render(<MyPlantProductionCard snapshot={snapshot(100, 100)} boostActive />);
    expect(screen.getByText('Cheio')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText(/Colha as folhas/)).toBeInTheDocument();
    view.rerender(<MyPlantProductionCard snapshot={snapshot(100, 0)} boostActive />);
    expect(screen.getByText('8,33')).toBeInTheDocument();
  });
  it('supports future species rates and hides absent cached metadata', () => {
    expect(formatPlantProductionRate(172800)).toEqual({ value: '2', unit: '/s' });
    expect(formatPlantProductionRate(2880)).toEqual({ value: '2', unit: '/min' });
    const old = snapshot();
    delete old.production;
    const { container } = render(<MyPlantProductionCard snapshot={old} boostActive={false} />);
    expect(container).toBeEmptyDOMElement();
  });
});
