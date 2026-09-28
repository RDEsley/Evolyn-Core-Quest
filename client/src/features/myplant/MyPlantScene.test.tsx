import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MyPlantScene } from './MyPlantScene';

describe('MyPlantScene tree integration', () => {
  it('renders the evolved tree and preserves deterministic watering/share state', () => {
    const { container } = render(
      <MyPlantScene stage="d7" growthDay={30} seed="qa-plant" reaction="idle" waterProgress={0.5} staticRender />,
    );

    expect(screen.getByRole('img', { name: 'MyPlant Evolyn, árvore evoluída' })).toBeInTheDocument();
    expect(screen.getByText('125 ml')).toBeInTheDocument();
    expect(container.querySelector('.myplant-scene')).toHaveClass('myplant-scene--static');
    expect(container.querySelector('.evolyn-plant-tree')).toHaveClass('is-static');
    expect(container.querySelector('.evolyn-plant-tree')).toHaveAttribute('data-growth-day', '30');
    expect(container.querySelector('.myplant-face')).not.toBeInTheDocument();
  });

  it('renders a clean seedling without legacy face artwork', () => {
    const { container } = render(<MyPlantScene stage="d0" growthDay={0} reaction="idle" />);

    expect(screen.getByRole('img', { name: 'MyPlant Evolyn, árvore broto' })).toBeInTheDocument();
    expect(container.querySelector('.evolyn-plant-tree')).toHaveAttribute('data-growth-phase', 'd0');
    expect(container.querySelector('.myplant-face')).not.toBeInTheDocument();
  });

  it('pauses the tree while the page is hidden', () => {
    const descriptor = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    try {
      const { container } = render(<MyPlantScene stage="d4" growthDay={16} reaction="idle" />);
      expect(container.querySelector('.myplant-scene')).toHaveClass('myplant-scene--paused');
      expect(container.querySelector('.evolyn-plant-tree')).toHaveClass('is-static');
    } finally {
      if (descriptor) Object.defineProperty(document, 'visibilityState', descriptor);
      else Reflect.deleteProperty(document, 'visibilityState');
    }
  });
});
