import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EvolynPlantTree } from './EvolynPlantTree';
import { plantTreeStageFromMyPlant } from './plant-tree-stage';

describe('EvolynPlantTree', () => {
  it('maps persisted MyPlant stages to scalable visual stages', () => {
    expect(plantTreeStageFromMyPlant('d0')).toBe('seedling');
    expect(plantTreeStageFromMyPlant('d3')).toBe('young');
    expect(plantTreeStageFromMyPlant('d5')).toBe('mature');
    expect(plantTreeStageFromMyPlant('d7')).toBe('evolved');
  });

  it('renders a labelled default tree at the selected growth stage', () => {
    const { container } = render(
      <EvolynPlantTree stage="evolved" growthDay={30} animated={false} />,
    );

    expect(screen.getByRole('img', { name: 'MyPlant Evolyn, árvore evoluída' })).toBeInTheDocument();
    expect(container.querySelector('.evolyn-plant-tree')).toHaveClass(
      'evolyn-plant-tree--default',
      'evolyn-plant-tree--evolved',
      'is-static',
    );
    expect(container.querySelector('.evolyn-plant-tree')).toHaveAttribute('data-growth-phase', 'd7');
    expect(container.querySelectorAll('.evolyn-plant-tree__cluster')).toHaveLength(10);
  });

  it('keeps early growth visually small and avoids decorative details at low quality', () => {
    const { container } = render(<EvolynPlantTree stage="seedling" growthDay={0} quality="low" />);

    expect(container.querySelectorAll('.evolyn-plant-tree__cluster')).toHaveLength(1);
    expect(container.querySelector('.evolyn-plant-tree__fireflies')).not.toBeInTheDocument();
  });
});
